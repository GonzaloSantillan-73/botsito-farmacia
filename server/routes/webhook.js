import express from 'express';
import { supabase } from '../supabase.js';
import { downloadWhatsAppMedia, normalizarTelefono } from '../services/whatsapp.js';
import { procesarMensajeBot } from '../services/bot.js';
import { findOrCreateSession, TERMINAL_STATUSES } from '../services/sessionManager.js';
import { getConversationAwaitingRating, isValidRatingReply, normalizarRespuestaRating, guardarCalificacionAtencion, guardarCalificacionProducto, descartarEncuestaPendiente, getConversacionRecienDespedida } from '../services/ratingSurvey.js';
import { analizarPdf, esDocumentoPdf } from '../services/pdfSecurity.js';
import { coordenadasDeMensajeEntrante, guardarUltimaUbicacion } from '../services/ubicacionCliente.js';
import { anuncioDeMensaje, guardarAnuncio } from '../services/anuncios.js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '../../.env') });

const router = express.Router();
const VERIFY_TOKEN = process.env.META_VERIFY_TOKEN;

// Revisa el mensaje del bot cuyos botones (o lista) tocó el cliente
// (wamidBotonera = context.id del toque) y lo "reserva" en el mismo paso:
// - 'vigente': no se había usado; queda marcado como usado y se procesa.
// - 'usado': ya se había respondido (o un toque simultáneo lo reservó antes):
//   el bot no responde.
// - 'desconocido': no se encontró el mensaje, falta la columna
//   (supabase/messages_botones.sql) o el mensaje se mandó antes de que
//   existiera: se procesa como siempre.
// La reserva marca de una vez TODAS las botoneras sin usar de esa consulta
// (ej. el saludo y el recordatorio, que tienen los mismos botones): si el
// cliente toca un botón de cada una casi al mismo tiempo, sólo el primer
// toque las reserva y el segundo queda como 'usado' (sin esto, los dos se
// procesaban y el bot respondía dos veces).
// Devuelve también el tipo ('botones' = menú, 'lista' = encuesta) y si esa
// consulta ya está cerrada.
const revisarBotonPresionado = async (wamidBotonera) => {
  const { data, error } = await supabase
    .from('messages')
    .select('id, conversation_id, botones, botones_usado')
    .eq('wamid', wamidBotonera)
    .eq('sender_type', 'bot')
    .maybeSingle();
  if (error || !data || !data.botones) {
    if (error) console.warn('⚠️ [DEBUG-WEBHOOK] revisarBotonPresionado() — no se pudo revisar (¿falta supabase/messages_botones.sql?):', error.message);
    return { estado: 'desconocido' };
  }

  const { data: conv } = await supabase
    .from('conversations')
    .select('status')
    .eq('id', data.conversation_id)
    .maybeSingle();
  const info = {
    conversationId: data.conversation_id,
    tipo: data.botones.tipo,
    consultaCerrada: TERMINAL_STATUSES.includes(conv?.status)
  };
  if (data.botones_usado) return { estado: 'usado', ...info };

  const { data: reservadas, error: errorReserva } = await supabase
    .from('messages')
    .update({ botones_usado: true })
    .eq('conversation_id', data.conversation_id)
    .eq('sender_type', 'bot')
    .eq('botones_usado', false)
    .not('botones', 'is', null)
    .select('id');
  if (errorReserva) return { estado: 'desconocido' };
  if (!reservadas?.some(r => r.id === data.id)) return { estado: 'usado', ...info };
  return { estado: 'vigente', ...info };
};

// 1. Verificación del Webhook (GET) - Requerido por Meta
router.get('/', (req, res) => {
  console.log(`\n======================================================`);
  console.log(`[WEBHOOK - GET /] ==> INICIO VERIFICACIÓN META`);
  console.log(`[WEBHOOK - GET /] ==> Query params:`, JSON.stringify(req.query));
  
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  console.log(`🔍 [DEBUG-WEBHOOK] Verificación GET - mode: ${mode}, token presente: ${!!token}, token coincide con VERIFY_TOKEN: ${token === VERIFY_TOKEN}, challenge presente: ${!!challenge}`);

  if (mode && token) {
    console.log(`[WEBHOOK - GET /] -> Condición: Mode y token presentes. Mode: ${mode}`);
    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      console.log(`[WEBHOOK - GET /] ==> ✅ WEBHOOK VERIFICADO CORRECTAMENTE`);
      console.log(`======================================================\n`);
      console.log(`🔍 [DEBUG-WEBHOOK] 🔚 Respondiendo a Meta con status code: 200 (challenge devuelto)`);
      res.status(200).send(challenge);
    } else {
      console.warn(`[WEBHOOK - GET /] ==> ❌ FALLO DE VERIFICACIÓN: Token no coincide o mode inválido`);
      console.log(`======================================================\n`);
      console.log(`🔍 [DEBUG-WEBHOOK] 🔚 Respondiendo a Meta con status code: 403`);
      res.sendStatus(403);
    }
  } else {
    console.warn(`[WEBHOOK - GET /] ==> ❌ FALTAN PARÁMETROS: mode o token no enviados`);
    console.log(`======================================================\n`);
    console.log(`🔍 [DEBUG-WEBHOOK] 🔚 Respondiendo a Meta con status code: 400`);
    res.sendStatus(400);
  }
});

// 2. Recepción de eventos de Meta (POST)
router.post('/', async (req, res) => {
  const body = req.body;
  
  console.log(`\n======================================================`);
  console.log(`[WEBHOOK - POST /] ==> INICIO RECEPCIÓN DE EVENTO META`);
  console.log(`[WEBHOOK - POST /] ==> Payload crudo completo:`);
  console.dir(body, { depth: null, colors: true });

  // Responder INMEDIATAMENTE a Meta para confirmar recepción y evitar reintentos
  console.log(`[WEBHOOK - POST /] -> Enviando status 200 INMEDIATO a Meta`);
  res.sendStatus(200);

  if (body.object) {
    console.log(`[WEBHOOK - POST /] -> Condición: body.object existe (${body.object})`);
    
    const changes = body.entry?.[0]?.changes?.[0];
    if (changes?.value?.statuses && changes.value.statuses[0]) {
      console.log(`[WEBHOOK - POST /] -> Condición: Se recibió una actualización de ESTADO (status)`);
      const statusObj = changes.value.statuses[0];
      const wamid = statusObj.id;
      const metaStatus = statusObj.status; // 'sent', 'delivered', 'read', 'failed'
      
      let estadoDB = 'enviado';
      if (metaStatus === 'delivered') estadoDB = 'entregado';
      else if (metaStatus === 'read') estadoDB = 'leido';
      else if (metaStatus === 'failed') estadoDB = 'error';
      else if (metaStatus === 'sent') estadoDB = 'enviado';

      console.log(`[WEBHOOK - POST /] -> Actualizando mensaje con wamid: ${wamid} al estado: ${estadoDB}`);
      console.log(`🔍 [DEBUG-WEBHOOK] 📡 Consulta Supabase - tabla: messages, operación: update, filtros: { wamid: "${wamid}" }, payload: { estado: "${estadoDB}" }`);
      try {
        const { data: statusUpdateData, error: statusUpdateError } = await supabase.from('messages').update({ estado: estadoDB }).eq('wamid', wamid);
        console.log(`🔍 [DEBUG-WEBHOOK] 📡 Resultado consulta Supabase (update estado) - data:`, statusUpdateData, '| error:', statusUpdateError);
        console.log(`[WEBHOOK - POST /] ==> ✅ ESTADO ACTUALIZADO CON ÉXITO`);
      } catch (error) {
        console.error(`[WEBHOOK - POST /] ❌ ERROR ACTUALIZANDO ESTADO:`, error);
        console.error(`🔍 [DEBUG-WEBHOOK] ❌ Error completo - message: ${error.message}, stack:`, error.stack);
      }
      
    } else if (
      changes?.value?.messages &&
      changes.value.messages[0]
    ) {
      console.log(`[WEBHOOK - POST /] -> Condición: Estructura de mensaje de Meta VÁLIDA`);
      
      const waMessage = changes.value.messages[0];
      const contactInfo = changes.value.contacts?.[0];
      
      const rawPhone = waMessage.from;
      const clientPhone = normalizarTelefono(rawPhone);
      // El pushName (nombre de perfil de WhatsApp) NO se usa como nombre del
      // cliente: lo pone el propio usuario en su teléfono como quiera (apodo,
      // emoji, nombre de otra persona) y no está validado. El nombre "de
      // verdad" sale únicamente del flujo de identificación por DNI (ver
      // clientes.nombre_completo en bot.js/clientes.js) — hasta que el
      // cliente pase por ahí, la conversación queda sin nombre y el CRM cae
      // al teléfono formateado como fallback (ver Sidebar.jsx: conv.real_name
      // || conv.client_name || formatPhone(...)).
      const clientName = null;
      let messageType = waMessage.type;
      // Tipos nuevos de Meta (ej. stickers animados con audio): si el tipo no
      // es uno conocido pero el mensaje trae un objeto con media id + mime,
      // se trata como el tipo de media que corresponda en vez de descartarlo.
      const TIPOS_CONOCIDOS = ['text', 'interactive', 'location', 'image', 'document', 'audio', 'video', 'sticker', 'contacts', 'button', 'reaction', 'system', 'order'];
      if (!TIPOS_CONOCIDOS.includes(messageType)) {
        const clave = Object.keys(waMessage).find(k => waMessage[k] && typeof waMessage[k] === 'object' && waMessage[k].id && waMessage[k].mime_type);
        if (clave) {
          const mime = String(waMessage[clave].mime_type);
          const tipo = mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : mime.startsWith('image/') ? 'image' : 'document';
          console.log(`[WEBHOOK] -> Tipo desconocido "${messageType}" con media (${mime}); se procesa como "${tipo}". Crudo:`, JSON.stringify(waMessage));
          waMessage[tipo] = waMessage[clave];
          messageType = tipo;
        }
      }
      const messageId = waMessage.id;

      console.log(`[WEBHOOK - POST /] ==> DATOS EXTRAÍDOS:`);
      console.log(`   - Teléfono: ${clientPhone}`);
      console.log(`   - Nombre de perfil de WhatsApp (pushName, ignorado a propósito, no se guarda): ${contactInfo?.profile?.name || '(sin nombre de perfil)'}`);
      console.log(`   - Tipo de mensaje: ${messageType}`);
      console.log(`   - ID Mensaje: ${messageId}`);
      console.log(`🔍 [DEBUG-WEBHOOK] Rama de filtrado tomada: MENSAJE (changes.value.messages[0] presente) | tipo detectado: ${messageType}`);

      if (messageType === 'reaction') {
        // Una reacción no crea/usa una sesión ni pasa por el bot: solo
        // refleja el emoji sobre el mensaje original (localizado por wamid).
        // Meta manda emoji: "" cuando el cliente QUITA la reacción.
        const reactedWamid = waMessage.reaction?.message_id;
        const reactionEmoji = waMessage.reaction?.emoji || null;

        console.log(`[WEBHOOK] -> Evento de tipo REACTION: emoji="${reactionEmoji}" sobre wamid="${reactedWamid}" (de ${clientPhone})`);
        console.log(`🔍 [DEBUG-WEBHOOK] 📡 Consulta Supabase - tabla: messages, operación: update, filtros: { wamid: "${reactedWamid}" }, payload: { reaction_emoji: ${JSON.stringify(reactionEmoji)} }`);

        try {
          const { data: reactionUpdateData, error: reactionUpdateError } = await supabase
            .from('messages')
            .update({ reaction_emoji: reactionEmoji })
            .eq('wamid', reactedWamid)
            .select();

          if (reactionUpdateError) {
            console.error('[WEBHOOK] ❌ ERROR ACTUALIZANDO REACCIÓN EN SUPABASE:', reactionUpdateError);
          } else {
            console.log(`[WEBHOOK] ✅ Reacción guardada correctamente:`, reactionUpdateData);
          }
        } catch (error) {
          console.error('[WEBHOOK] ❌ ERROR FATAL PROCESANDO REACCIÓN:', error);
        }

        console.log(`[WEBHOOK - POST /] ==> ✅ FIN PROCESAMIENTO DE REACCIÓN`);
        console.log(`======================================================\n`);
        return;
      }

      try {
        console.log(`\n------------------------------------------------------`);
        console.log(`[WEBHOOK] ==> A. RESOLUCIÓN DE SESIÓN/CONSULTA (activa, expirada o nueva)`);

        let conversationId, isNewSession;
        let isRatingReply = false;
        let ignorarPostEncuesta = false;
        let ignorarBotonUsado = false;

        // Botón o fila de lista presionados: Meta manda en context.id el
        // mensaje del bot que tenía esos botones. Si ya se usó, el toque se
        // guarda en el chat pero el bot no responde (así no se pagan mensajes
        // por tocar el mismo botón una y otra vez).
        const wamidBotonera = messageType === 'interactive' ? waMessage.context?.id : null;
        const botonera = wamidBotonera ? await revisarBotonPresionado(wamidBotonera) : { estado: 'desconocido' };

        // Para la encuesta cuenta el número escrito o la fila tocada de la
        // lista de la encuesta (su id es el número). Los botones del menú NO
        // cuentan como calificación aunque sus ids sean 1, 2 y 3: tocar
        // "Hablar con un asesor" con una encuesta pendiente no puede guardarse
        // como un 1 ("Muy insatisfecho").
        const esToqueDeLista = messageType === 'interactive' && !!waMessage.interactive?.list_reply;
        const rawTextForRating = messageType === 'text'
          ? waMessage.text.body
          : (esToqueDeLista ? waMessage.interactive.list_reply.id : null);
        // Datos del anuncio de Meta si el cliente escribió desde uno (o null).
        const anuncio = anuncioDeMensaje(waMessage);
        const pendingRatingConv = botonera.estado === 'usado' ? null : await getConversationAwaitingRating(clientPhone);
        // La lista de una encuesta sólo califica esa misma consulta: tocar la
        // lista de una encuesta vieja (que el cliente dejó sin responder) no
        // puede calificar otra consulta más nueva.
        const listaDeEstaEncuesta = !esToqueDeLista || !botonera.conversationId
          || (pendingRatingConv && botonera.conversationId === pendingRatingConv.id);
        const esCalificacion = pendingRatingConv && rawTextForRating && isValidRatingReply(rawTextForRating) && listaDeEstaEncuesta;
        // Sin encuesta pendiente: si hace menos de 3 min se le mandó la
        // despedida de la encuesta, el mensaje (ej. "gracias igualmente") se
        // guarda en esa consulta cerrada y el bot no responde ni abre otra.
        // Si viene de un anuncio no es un saludo: es una consulta nueva.
        const convRecienDespedida = (pendingRatingConv || botonera.estado === 'usado' || anuncio) ? null : await getConversacionRecienDespedida(clientPhone);

        if (botonera.estado === 'usado') {
          conversationId = botonera.conversationId;
          isNewSession = false;
          ignorarBotonUsado = true;
        } else if (esToqueDeLista && botonera.conversationId && !esCalificacion) {
          // Lista de una encuesta que ya no está pendiente (se descartó, o es
          // de otra consulta): sus filas no son opciones del menú, así que el
          // toque se guarda en esa consulta y el bot no responde.
          console.log(`[WEBHOOK] -> Toque de una lista de encuesta que ya no corresponde (consulta ${botonera.conversationId}); se ignora.`);
          conversationId = botonera.conversationId;
          isNewSession = false;
          ignorarBotonUsado = true;
        } else if (!esCalificacion && botonera.estado === 'vigente' && botonera.consultaCerrada) {
          // Botón del menú de una consulta que ya se cerró: no se ejecuta esa
          // opción sobre otra consulta. Si el cliente ya tiene otra abierta, el
          // toque se ignora; si no, se abre una nueva con el saludo y el menú
          // (como si hubiera escrito), sin ejecutar la opción vieja.
          if (pendingRatingConv) await descartarEncuestaPendiente(clientPhone);
          const { conversation, isNewSession: isNew } = await findOrCreateSession(clientPhone, clientName);
          conversationId = conversation.id;
          isNewSession = isNew;
          if (!isNew) {
            console.log(`[WEBHOOK] -> Botón de la consulta cerrada ${botonera.conversationId} con otra consulta abierta (${conversationId}); se ignora.`);
            ignorarBotonUsado = true;
          }
        } else if (esCalificacion) {
          console.log(`[WEBHOOK] -> Respuesta a la encuesta de satisfacción detectada para la consulta ${pendingRatingConv.id}.`);
          conversationId = pendingRatingConv.id;
          isNewSession = false;
          isRatingReply = true;
        } else if (convRecienDespedida) {
          console.log(`[WEBHOOK] -> Mensaje dentro de la ventana post-encuesta: se guarda en ${convRecienDespedida} y el bot no responde.`);
          conversationId = convRecienDespedida;
          isNewSession = false;
          ignorarPostEncuesta = true;
        } else {
          if (pendingRatingConv) {
            console.log(`[WEBHOOK] -> Había una encuesta pendiente en ${pendingRatingConv.id} pero no se respondió con un número válido (1-5); se descartan todas las encuestas pendientes de ${clientPhone}.`);
            await descartarEncuestaPendiente(clientPhone);
          }
          const { conversation, isNewSession: isNew } = await findOrCreateSession(clientPhone, clientName);
          conversationId = conversation.id;
          isNewSession = isNew;
        }

        console.log(`[WEBHOOK] -> Consulta resuelta ID: ${conversationId} | ¿Es sesión nueva?: ${isNewSession} | ¿Es respuesta de calificación?: ${isRatingReply}`);

        console.log(`\n------------------------------------------------------`);
        console.log(`[WEBHOOK] ==> B. EXTRACCIÓN DE CONTENIDO (${messageType})`);
        
        let messageText = '';
        let mediaUrl = null;
        let mediaTypeDB = null;
        let previewText = '';
        // Texto que se le pasa a la lógica del bot: normalmente es igual a messageText,
        // salvo en respuestas interactivas, donde el bot necesita el ID de la opción
        // presionada (ej. "1", "carrito") y no el título visible del botón/fila.
        let botInputText = '';

        if (messageType === 'text') {
          console.log(`[WEBHOOK] -> Entró al bloque de texto`);
          messageText = waMessage.text.body;
          previewText = messageText;
          botInputText = messageText;
          mediaTypeDB = 'text';
          console.log(`[WEBHOOK] -> Texto extraído: "${messageText}"`);
        } else if (messageType === 'interactive') {
          console.log(`[WEBHOOK] -> Entró al bloque interactivo (botón o lista)`);
          const buttonReply = waMessage.interactive?.button_reply;
          const listReply = waMessage.interactive?.list_reply;
          const reply = buttonReply || listReply;

          if (reply) {
            // Se guarda el título legible en el historial del CRM, pero se procesa
            // como si el cliente hubiera escrito el ID de la opción (ej. "1", "carrito").
            messageText = reply.title || reply.id;
            previewText = messageText;
            botInputText = reply.id;
            mediaTypeDB = 'text';
            console.log(`[WEBHOOK] -> Opción interactiva seleccionada: id="${reply.id}", title="${reply.title}"`);
          } else {
            console.warn('[WEBHOOK] ⚠️ Mensaje interactivo sin button_reply ni list_reply reconocible.');
          }
        } else if (messageType === 'location') {
          console.log(`[WEBHOOK] -> Entró al bloque de ubicación`);
          const loc = waMessage.location || {};
          mediaTypeDB = 'location';
          messageText = JSON.stringify({
            lat: loc.latitude,
            lng: loc.longitude,
            name: loc.name || null,
            address: loc.address || null
          });
          previewText = '📍 Ubicación compartida';
          botInputText = messageText; // el bot lo parsea como JSON cuando está esperando ubicación
          console.log(`[WEBHOOK] -> Coordenadas extraídas: lat=${loc.latitude}, lng=${loc.longitude}`);
        } else if (messageType === 'image' || messageType === 'document' || messageType === 'audio' || messageType === 'video' || messageType === 'sticker') {
          console.log(`[WEBHOOK] -> Entró al bloque de multimedia/documento`);
          const mediaId = waMessage[messageType].id;
          const nombreOriginal = messageType === 'document' ? (waMessage.document.filename || '') : '';
          // Los stickers (fijos o animados, siempre .webp) se guardan como
          // media_type 'image' para no tocar el CHECK de messages.media_type
          // ni la galería/moderación, que ya manejan imágenes. Se distinguen
          // por el prefijo "sticker_" del archivo en Storage (MessageBubble
          // los dibuja chicos y sin fondo, ver esSticker).
          const esSticker = messageType === 'sticker';
          // GIFs: WhatsApp los manda como video .mp4 sin sonido. Meta no
          // documenta un campo que lo indique en el mensaje entrante; si viene
          // alguna marca (gif/animated), se guarda con prefijo "gif_" para que
          // el CRM lo reproduzca solo y en loop, como en WhatsApp.
          const esGif = messageType === 'video' && (waMessage.video?.gif === true || waMessage.video?.animated === true || waMessage.video?.mime_type === 'image/gif');
          if (messageType === 'video') console.log(`[WEBHOOK] -> Objeto video crudo (para detectar GIFs):`, JSON.stringify(waMessage.video));
          mediaTypeDB = (messageType === 'image' || esSticker) ? 'image' : (messageType === 'document' ? 'document' : (messageType === 'video' ? 'video' : (messageType === 'audio' ? 'audio' : 'text')));
          console.log(`[WEBHOOK] -> Media ID: ${mediaId}, DB Type: ${mediaTypeDB}`);

          console.log(`[WEBHOOK] -> Solicitando descarga de media a whatsapp.js...`);
          const mediaData = await downloadWhatsAppMedia(mediaId);

          let bloqueadoPorSeguridad = false;
          let motivoBloqueo = '';

          if (mediaData && mediaData.arrayBuffer) {
              console.log(`[WEBHOOK] -> Media descargada exitosamente. Mime: ${mediaData.mimeType}`);
              const buffer = Buffer.from(mediaData.arrayBuffer);
              const esPdf = messageType === 'document' && esDocumentoPdf(mediaData.mimeType, nombreOriginal);

              if (esPdf) {
                console.log(`[WEBHOOK] -> Documento detectado como PDF. Corriendo análisis de seguridad previo...`);
                const { seguro, motivos } = analizarPdf(buffer);
                if (!seguro) {
                  bloqueadoPorSeguridad = true;
                  motivoBloqueo = motivos.join('; ');
                  console.warn(`[WEBHOOK] 🚫 PDF BLOQUEADO por seguridad (no se sube a Storage). Motivo: ${motivoBloqueo}`);
                } else {
                  mediaTypeDB = 'pdf';
                  console.log(`[WEBHOOK] ✅ El PDF pasó el análisis de seguridad.`);
                }
              }

              if (!bloqueadoPorSeguridad) {
                // Si ya confirmamos por la firma binaria que es un PDF, forzamos
                // extensión/content-type limpios ("application/pdf") en vez de
                // confiar en lo que haya devuelto Meta (a veces manda un mime
                // genérico como application/octet-stream para documentos, lo que
                // hacía que el navegador no supiera renderizarlo ni nombrarlo bien).
                const extension = mediaTypeDB === 'pdf' ? 'pdf' : mediaData.extension;
                const contentType = mediaTypeDB === 'pdf' ? 'application/pdf' : mediaData.mimeType;
                const prefijo = esSticker ? 'sticker_' : (esGif ? 'gif_' : '');
                const fileName = `${prefijo}${conversationId}_${Date.now()}.${extension}`;
                console.log(`[WEBHOOK] -> Subiendo a Supabase Storage bucket 'media' como: ${fileName} (content-type: ${contentType})`);

                const { data: uploadData, error: uploadError } = await supabase.storage
                    .from('media')
                    .upload(fileName, mediaData.arrayBuffer, {
                        contentType,
                        upsert: false
                    });

                if (!uploadError) {
                    console.log(`[WEBHOOK] ✅ Subida exitosa a Storage:`, uploadData);
                    const { data: publicUrlData } = supabase.storage.from('media').getPublicUrl(fileName);
                    mediaUrl = publicUrlData.publicUrl;
                    console.log(`[WEBHOOK] -> URL Pública obtenida: ${mediaUrl}`);
                } else {
                    console.error('[WEBHOOK] ❌ Error subiendo archivo a Supabase Storage:', uploadError);
                }
              }
          } else {
              console.warn(`[WEBHOOK] ⚠️ Falló la descarga de media o arrayBuffer está vacío.`);
          }

          if (bloqueadoPorSeguridad) {
              mediaTypeDB = 'blocked_pdf';
              mediaUrl = null;
              messageText = `⚠️ Se bloqueó un archivo PDF por motivos de seguridad: ${motivoBloqueo}.`;
              previewText = '🚫 Archivo PDF bloqueado por seguridad';
          } else {
              const caption = waMessage[messageType].caption || '';
              // Las notas de voz de WhatsApp no llevan caption ni nombre de
              // archivo: dejamos message_text vacío para no mostrar un
              // placeholder tipo "[Archivo recibido: audio]" debajo del
              // reproductor en MessageBubble.
              const etiquetaPreview = esSticker ? '🏷️ Sticker' : esGif ? '🎞️ GIF' : messageType === 'image' ? '📷 Imagen' : messageType === 'video' ? '🎥 Video' : messageType === 'audio' ? '🎤 Nota de voz' : (mediaTypeDB === 'pdf' ? '📄 PDF' : '📎 Archivo');
              if (!mediaUrl) {
                // Falló la descarga o la subida: sin esto, una nota de voz o un
                // sticker quedaban como burbuja vacía (sólo la hora).
                messageText = `⚠️ ${etiquetaPreview} (no se pudo descargar el archivo de WhatsApp)` + (caption ? `\n${caption}` : '');
              } else {
                messageText = caption || ((messageType === 'audio' || esSticker || esGif) ? '' : (nombreOriginal || `[Archivo recibido: ${messageType}]`));
              }
              previewText = etiquetaPreview + (caption ? ` - ${caption}` : '');
          }
          console.log(`[WEBHOOK] -> Caption/Text final: "${messageText}"`);
        } else if (messageType === 'contacts') {
          // Contacto compartido (vCard): se muestra nombre y teléfono(s).
          const lineas = (waMessage.contacts || []).map(c => {
            const nombre = c.name?.formatted_name || [c.name?.first_name, c.name?.last_name].filter(Boolean).join(' ') || 'Sin nombre';
            const tels = (c.phones || []).map(t => t.phone || t.wa_id).filter(Boolean).join(', ');
            return `• ${nombre}${tels ? ` — ${tels}` : ''}`;
          });
          messageText = `👤 Contacto compartido:\n${lineas.join('\n') || '(sin datos)'}`;
          previewText = '👤 Contacto compartido';
          mediaTypeDB = 'text';
        } else if (messageType === 'button') {
          // Respuesta rápida de una plantilla.
          messageText = waMessage.button?.text || waMessage.button?.payload || '[Botón de plantilla]';
          previewText = messageText;
          mediaTypeDB = 'text';
        } else {
            // Acá caen "unsupported" (encuestas, "ver una vez", mensajes
            // editados, etc.), "order", "system" y cualquier tipo nuevo de
            // Meta. Antes se guardaba vacío y el chat mostraba una burbuja con
            // sólo la hora.
            console.log(`[WEBHOOK] -> Tipo de mensaje no soportado/procesado explícitamente: ${messageType}`, JSON.stringify(waMessage));
            mediaTypeDB = 'text';
            if (messageType === 'system') {
              messageText = `ℹ️ Aviso de WhatsApp: ${waMessage.system?.body || 'el cliente cambió algo en su cuenta (por ejemplo, de número).'}`;
            } else if (messageType === 'order') {
              messageText = '🛒 El cliente envió un pedido desde el catálogo de WhatsApp (no se puede ver acá).';
            } else {
              messageText = '⚠️ El cliente envió un mensaje que WhatsApp no permite ver en el CRM. Probablemente sea un sticker con audio (novedad de WhatsApp), una encuesta, un archivo de "ver una vez" o un mensaje editado. Pedile que lo reenvíe como texto o foto.';
            }
            previewText = '⚠️ Mensaje no visible en el CRM';
        }

        console.log(`\n------------------------------------------------------`);
        console.log(`[WEBHOOK] ==> C. INSERCIÓN DEL MENSAJE EN DB`);
        const messagePayload = {
          conversation_id: conversationId,
          sender_type: 'client',
          message_text: messageText,
          media_type: mediaTypeDB,
          media_url: mediaUrl,
          wamid: messageId,
          estado: 'recibido',
          // Si el cliente respondió citando un mensaje puntual, Meta manda el
          // wamid de ese mensaje en context.id (ver supabase/messages_reply_to.sql).
          // Sólo se agrega la clave cuando hay cita, para que los mensajes
          // comunes no dependan de que la columna ya exista.
          ...(waMessage.context?.id ? { reply_to_wamid: waMessage.context.id } : {}),
          // Un toque de botón ignorado (ya usado, o de una consulta/encuesta
          // vieja) queda en el chat pero no cuenta como actividad del cliente:
          // si contara, el cierre por inactividad lo tomaría como "el cliente
          // escribió último" y la consulta no se cerraría nunca (mismo
          // criterio que el aviso "¿Seguís ahí?", ver sessionExpiryChecker.js).
          ...(ignorarBotonUsado ? { is_auto_reminder: true } : {})
        };
        console.log(`[WEBHOOK] -> Payload insert 'messages':`, messagePayload);
        console.log(`🔍 [DEBUG-WEBHOOK] 📡 Consulta Supabase - tabla: messages, operación: insert, filtros: N/A (insert simple)`);

        const { data: insertData, error: insertError } = await supabase.from('messages').insert([messagePayload]).select();

        if (insertError) {
           console.error('[WEBHOOK] ❌ ERROR FATAL INSERTANDO MENSAJE EN SUPABASE:', insertError);
        } else {
           console.log(`[WEBHOOK] ✅ Mensaje insertado correctamente:`, insertData);
           // La última ubicación que manda el cliente queda en su ficha (sin
           // esperar: resolver un link corto de Maps puede demorar).
           if (insertData?.[0]?.id && (mediaTypeDB === 'location' || mediaTypeDB === 'text')) {
             const idMensaje = insertData[0].id;
             coordenadasDeMensajeEntrante({ mediaType: mediaTypeDB, texto: messageText })
               .then(ubicacion => ubicacion && guardarUltimaUbicacion({ clientPhone, messageId: idMensaje, ubicacion }))
               .catch(err => console.error('[WEBHOOK] ⚠️ No se pudo guardar la ubicación en la ficha:', err?.message || err));
           }
        }

        console.log(`\n------------------------------------------------------`);
        console.log(`[WEBHOOK] ==> D. ACTUALIZACIÓN DE ÚLTIMO MENSAJE EN CONVERSACIÓN`);
        console.log(`[WEBHOOK] -> Payload update 'conversations': { last_message: "${previewText}", prewarning_sent_at: null } para ID: ${conversationId}`);
        console.log(`🔍 [DEBUG-WEBHOOK] 📡 Consulta Supabase - tabla: conversations, operación: update, filtros: { id: "${conversationId}" }`);

        // prewarning_sent_at se limpia acá: el cliente escribió, así que si más
        // adelante vuelve a quedar inactivo tiene que poder recibir el aviso
        // preventivo de nuevo (ver server/services/sessionExpiryChecker.js).
        // Un toque ignorado no es actividad: no toca la consulta (si limpiara
        // prewarning_sent_at, habilitaría otro "¿Seguís ahí?", que se cobra).
        if (!ignorarBotonUsado) {
          const { data: updateData, error: updateError } = await supabase.from('conversations')
            .update({ last_message: previewText, prewarning_sent_at: null })
            .eq('id', conversationId)
            .select();

          if (updateError) {
             console.error('[WEBHOOK] ❌ ERROR ACTUALIZANDO LAST_MESSAGE EN SUPABASE:', updateError);
          } else {
             console.log(`[WEBHOOK] ✅ last_message actualizado correctamente:`, updateData);
          }
        }

        // Sin esperar: la respuesta del bot no depende de esta marca.
        if (anuncio && !isRatingReply && !ignorarBotonUsado) guardarAnuncio(conversationId, anuncio);
        
        console.log(`[WEBHOOK - POST /] ==> ✅ FIN PROCESAMIENTO EXITOSO DEL EVENTO`);
        console.log(`======================================================\n`);
        
        if (isRatingReply) {
           // Acepta "3", "3️⃣" o la fila de la lista tocada (ver normalizarRespuestaRating).
           const valor = Number(normalizarRespuestaRating(rawTextForRating));
           if (pendingRatingConv.bot_state === 'awaiting_rating') {
             console.log(`[WEBHOOK] -> Guardando calificación de atención: ${valor}`);
             await guardarCalificacionAtencion(conversationId, clientPhone, valor);
           } else {
             console.log(`[WEBHOOK] -> Guardando calificación de producto: ${valor}`);
             await guardarCalificacionProducto(conversationId, clientPhone, valor);
           }
        } else if (ignorarPostEncuesta) {
           // Nada que responder: el mensaje ya quedó guardado en la consulta cerrada.
        } else if (ignorarBotonUsado) {
           // Botón de un mensaje ya respondido: queda guardado en el chat, sin respuesta.
        } else if (isNewSession || messageType === 'text' || messageType === 'interactive' || messageType === 'location') {
           // Si es sesión nueva, se manda la bienvenida sin importar el tipo de mensaje;
           // si la sesión ya estaba activa, se procesan mensajes de texto (menú 1/2),
           // respuestas interactivas (botón/lista presionado, usando su ID como comando)
           // y ubicaciones (solo tienen efecto si el bot está esperando una, ver bot.js).
           console.log(`[WEBHOOK] -> Derivando mensaje a la lógica del bot (input: "${botInputText}")...`);
           await procesarMensajeBot(botInputText, conversationId, clientPhone, isNewSession);
        }

      } catch (error) {
        console.error(`\n!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!`);
        console.error(`[WEBHOOK] ❌ ERROR FATAL CAPTURADO EN EL CATCH PRINCIPAL:`);
        console.error(error.stack || error);
        console.error(`🔍 [DEBUG-WEBHOOK] ❌ Error completo - message: ${error?.message}, name: ${error?.name}, stack:`, error?.stack);
        console.error(`!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!\n`);
      }
    } else {
      console.log(`[WEBHOOK - POST /] -> Estructura del evento no contiene mensajes válidos de WhatsApp (puede ser status, u otro tipo).`);
      console.log(`======================================================\n`);
    }
  } else {
    console.log(`[WEBHOOK - POST /] -> Evento recibido no tiene propiedad 'object'.`);
    console.log(`======================================================\n`);
  }
});

export default router;
