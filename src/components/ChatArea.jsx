import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { useCapaEsc, abrirAyudaTeclado } from '../lib/teclado';
import { MessageSquare, Send, Zap, Check, CheckCheck, Clock, AlertCircle, FileText, X, Loader2, Paperclip, History, Trash2, Timer, CheckCircle, MessagesSquare, Images, ArrowLeft, ShoppingBag, Undo2, Hand, IdCard, ChevronDown, Bot, Store, Keyboard } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatPhone } from '../lib/formatPhone';
import { downloadFile, filenameFromUrl } from '../lib/downloadFile';
import { isAdminRole, getStaffSucursalId, adminFetch } from '../lib/adminAuth';
import { tomarConsulta } from '../lib/tomarConsulta';
import { tagMessage } from '../lib/tagMessage';
import HistoryPanel from './HistoryPanel';
import OrderHistoryPanel from './OrderHistoryPanel';
import { STATUS_BADGES } from './Sidebar';
import MarcaAnuncio from './MarcaAnuncio';
import CloseChatModal from './CloseChatModal';
import ReturnToQueueModal from './ReturnToQueueModal';
import MessageBubble, { CitaMensaje } from './MessageBubble';
import { useSucursalesDeMensajes } from '../lib/useSucursalesDeMensajes';
import NotaInterna from './NotaInterna';
import MediaGalleryModal from './MediaGalleryModal';
import AdminPasswordActionModal from './AdminPasswordActionModal';
import { alertDialog } from '../lib/dialogService';
import { recortarNombre } from '../lib/recortarNombre';
import { ESPERA_AGRUPAR_MS } from '../lib/useBandejaSalida';
import ArmadorMensaje, { formatearProductoParaMensaje } from './ArmadorMensaje';
import { esTemporadaFestiva, SaludoFestivo } from './Festivo';

// Estados en los que la conversación ya está cerrada y no aplica el conteo de expiración.
const ESTADOS_CERRADOS = ['finalizada', 'resolved', 'rejected'];

// Cuántos mensajes viejos se traen por tanda al hacer scroll hacia arriba
// en la vista de "Ver todo el chat".
const HISTORY_PAGE_SIZE = 30;

// mm:ss, o h:mm:ss a partir de una hora (el cierre por falta de respuesta de
// la farmacia es de varias horas).
const formatCountdown = (ms) => {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const mmss = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return h > 0 ? `${h}:${mmss}` : mmss;
};

const mismoDia = (a, b) => a.toDateString() === b.toDateString();

// "Hoy" / "Ayer" son mucho más legibles que la fecha completa para lo más
// reciente; para el resto sí conviene la fecha larga, sin ambigüedad de año.
const formatDateDivider = (iso) => {
  const fecha = new Date(iso);
  const hoy = new Date();
  const ayer = new Date();
  ayer.setDate(hoy.getDate() - 1);
  if (mismoDia(fecha, hoy)) return 'Hoy';
  if (mismoDia(fecha, ayer)) return 'Ayer';
  return fecha.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
};

// Mismo criterio que el backend (server/services/sessionExpiryChecker.js):
// el aviso automático "¿Seguís ahí?" no cuenta como actividad real, para que
// el contador en pantalla siga bajando exactamente igual que el que decide
// el cierre del lado del servidor. Las notas 'system' (devolución a la cola,
// derivación directa entre sucursales, ver devolucionCola.js/derivacionSucursal.js)
// tampoco cuentan: son texto interno de timeline, nunca se le mandan al
// cliente, así que no son ni "el bot/la sucursal respondió" ni "el cliente escribió".
const getLastRealMessage = (messages) => {
  const reales = (messages || []).filter(m => !m.is_auto_reminder && m.sender_type !== 'system');
  if (reales.length === 0) return null;
  return reales.reduce((latest, m) => (new Date(m.created_at) > new Date(latest.created_at) ? m : latest), reales[0]);
};

// Checks de estado (estilo WhatsApp) para mensajes salientes del operador o el bot.
const MessageStatusIcon = ({ estado }) => {
  switch (estado) {
    case 'leido':
      return <CheckCheck size={14} className="text-[#0C6FB0] dark:text-[#54B6D1]" title="Leído" />;
    case 'entregado':
      return <CheckCheck size={14} className="text-gray-500 dark:text-gray-300/80" title="Entregado" />;
    case 'enviado':
      return <Check size={14} className="text-gray-500 dark:text-gray-300/80" title="Enviado" />;
    case 'error':
      return <AlertCircle size={14} className="text-rose-600 dark:text-rose-300" title="No se pudo entregar" />;
    case 'pendiente':
    default:
      return <Clock size={12} className="text-gray-500/80 dark:text-gray-300/60" title="Enviando..." />;
  }
};

export default function ChatArea({
  activeConversation,
  messages,
  messagesEndRef,
  messageInput,
  setMessageInput,
  handleSendMessage,
  mensajePendiente,
  onEnviarPendiente,
  onEditarPendiente,
  handleDeleteConversation,
  setModalImage,
  sessionTimeoutMs,
  esperaRespuestaMs,
  modoPrueba,
  onBackToHistory,
  onOpenValidationMobile
}) {
  const [showQuickResponses, setShowQuickResponses] = useState(false);
  // Armador de mensajes (ver ArmadorMensaje.jsx): un producto por vez.
  const [showArmador, setShowArmador] = useState(false);
  const agregarProductoAlMensaje = (producto) => {
    const bloque = formatearProductoParaMensaje(producto);
    // Va donde quedó el cursor (el cuadro lo recuerda aunque el foco esté en
    // el armador), separado del resto por una línea en blanco.
    const el = textareaRef.current;
    const texto = messageInput;
    const punto = texto.trim() ? (el?.selectionEnd ?? texto.length) : 0;
    const antes = texto.trim() ? texto.slice(0, punto).trimEnd() : '';
    const despues = texto.trim() ? texto.slice(punto).replace(/^\s*\n/, '').trimStart() : '';
    const hastaProducto = antes ? `${antes}\n\n${bloque}` : bloque;
    setMessageInput(despues ? `${hastaProducto}\n\n${despues}` : hastaProducto);
    setShowArmador(false);
    // El cursor queda al final del producto, listo para agregar otro debajo.
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(hastaProducto.length, hastaProducto.length);
    });
  };
  const [quickResponses, setQuickResponses] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showOrderHistory, setShowOrderHistory] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [now, setNow] = useState(Date.now());
  // Desde cuándo la sucursal ACTUALMENTE asignada tiene este chat (fila más
  // reciente de conversation_sucursal_historial): sirve para no confundir un
  // mensaje saliente de una sucursal/atención ANTERIOR con una respuesta
  // vigente de quien lo tiene ahora, ver el cálculo de remainingMs más abajo.
  const [sucursalAssignedSince, setSucursalAssignedSince] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [taggingId, setTaggingId] = useState(null);
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  // Moderación de archivos adjuntos (sólo admin, ver server/routes/moderacion.js).
  const [purgeTarget, setPurgeTarget] = useState(null);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);

  // El cuadro de texto crece con cada línea (como WhatsApp) hasta
  // MAX_LINEAS_INPUT; a partir de ahí deja de crecer y aparece la barra de
  // desplazamiento. Se recalcula con cada cambio del texto (también cuando
  // entra de golpe: armador, respuesta rápida, "Editar" o al enviar).
  const MAX_LINEAS_INPUT = 12;
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    const estilo = window.getComputedStyle(el);
    const altoLinea = parseFloat(estilo.lineHeight) || 20;
    const relleno = parseFloat(estilo.paddingTop) + parseFloat(estilo.paddingBottom);
    const maximo = altoLinea * MAX_LINEAS_INPUT + relleno;
    el.style.height = 'auto';
    const necesario = el.scrollHeight;
    el.style.height = `${Math.min(necesario, maximo)}px`;
    el.style.overflowY = necesario > maximo ? 'auto' : 'hidden';
  }, [messageInput, activeConversation?.id]);

  // Mensaje al que el operador eligió "Responder" (respuesta citada, como en
  // WhatsApp). Se descarta al cambiar de chat.
  const [respondiendoA, setRespondiendoA] = useState(null);
  useEffect(() => {
    setRespondiendoA(null);
    // La ventanita del armador se cierra al cambiar de chat.
    setShowArmador(false);
  }, [activeConversation?.id]);
  const messagesContainerRef = useRef(null);

  // Fecha flotante (debajo del contador de mensajes): la del primer mensaje
  // que se ve arriba, así cambia a medida que se sube por el historial.
  const [fechaVisible, setFechaVisible] = useState(null);
  const actualizarFechaVisible = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    // 70 px: lo que tapan el contador y la propia fecha.
    const borde = el.getBoundingClientRect().top + 70;
    const primero = [...el.querySelectorAll('[data-fecha]')].find(m => m.getBoundingClientRect().bottom > borde);
    setFechaVisible(primero?.dataset.fecha || null);
  };
  // Sin dependencias: cambiar de chat, recibir o cargar mensajes también la mueve.
  useLayoutEffect(actualizarFechaVisible);

  // "Ver todo el chat": en vez de un modal aparte, antepone mensajes de
  // consultas anteriores del mismo cliente arriba de los de la conversación
  // activa, dentro del mismo contenedor de scroll.
  const [showFullHistory, setShowFullHistory] = useState(false);
  const [historyMessages, setHistoryMessages] = useState([]); // ascendente, más viejo primero
  const [historyConversationsById, setHistoryConversationsById] = useState({});
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [loadingMoreHistory, setLoadingMoreHistory] = useState(false);
  const [hasMoreHistory, setHasMoreHistory] = useState(true);
  // Botón flotante "volver abajo": aparece cuando el operador scrollea hacia
  // arriba más de este umbral, para no tener que arrastrar manualmente todo
  // el camino de vuelta al último mensaje.
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const SCROLL_TO_BOTTOM_THRESHOLD = 200;

  // El nombre "bonito" del archivo (ej. "receta.pdf") viaja en message_text
  // para documentos/PDF; para fotos y videos no hay nombre real, así que
  // caemos al nombre técnico derivado de la URL de Storage.
  const esNombreArchivoValido = (texto) => /\.[a-z0-9]{2,5}$/i.test((texto || '').trim());

  const handleDownloadMedia = async (msg) => {
    setDownloadingId(msg.id);
    const nombre = esNombreArchivoValido(msg.message_text) ? msg.message_text.trim() : filenameFromUrl(msg.media_url);
    const resultado = await downloadFile(msg.media_url, nombre);
    if (!resultado.ok) {
      alertDialog('No se pudo descargar el archivo directamente. Se abrió en una pestaña nueva: desde ahí podés guardarlo con Ctrl+S o clic derecho → "Guardar como".');
    }
    setDownloadingId(null);
  };

  // Marca/desmarca un mensaje como comprobante o receta oficial de la
  // conversación (ver server/routes/api.js PATCH /messages/:id/tag). No hace
  // falta actualizar el estado local a mano: la fila llega actualizada por la
  // suscripción Realtime de App.jsx (igual que el resto de los UPDATE de 'messages').
  const handleTagMessage = async (msg, tag) => {
    setTaggingId(msg.id);
    try {
      await tagMessage(msg.id, tag);
    } catch (err) {
      console.error('❌ [DEBUG-COMPONENT-ChatArea] Error marcando mensaje:', err);
      alertDialog(err.message || 'No se pudo marcar el archivo.', { danger: true });
    } finally {
      setTaggingId(null);
    }
  };

  const handlePurgeFile = async (msg, motivo, password) => {
    const res = await adminFetch('/api/admin/moderacion/purgar-archivo', {
      method: 'POST',
      body: JSON.stringify({ messageId: msg.id, motivo, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'No se pudo eliminar el archivo.');
    // No hace falta actualizar el mensaje local a mano: llega actualizado
    // por la suscripción de Realtime en App.jsx (mismo criterio que tagMessage).
  };

  // Corre el contador en vivo, segundo a segundo.
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(interval);
    };
  }, []);

  // Trae cuándo empezó la asignación vigente a la sucursal actual (si hay
  // una). Se vuelve a pedir cada vez que cambia el chat activo o a qué
  // sucursal está asignado (derivación directa, toma desde la cola,
  // devolución), para no arrastrar el timestamp del chat/asignación anterior.
  useEffect(() => {
    let cancelado = false;
    setSucursalAssignedSince(null);
    if (activeConversation?.id && activeConversation?.sucursal_id) {
      supabase
        .from('conversation_sucursal_historial')
        .select('created_at')
        .eq('conversation_id', activeConversation.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
        .then(({ data, error }) => {
          if (cancelado) return;
          if (error) {
            console.error('❌ [DEBUG-COMPONENT-ChatArea] Error trayendo conversation_sucursal_historial:', error);
            return;
          }
          setSucursalAssignedSince(data?.created_at || null);
        });
    }
    return () => { cancelado = true; };
  }, [activeConversation?.id, activeConversation?.sucursal_id]);

  // Trae las plantillas cada vez que se abre el menú, para reflejar cambios
  // hechos en Configuración sin necesidad de recargar la página.
  useEffect(() => {
    if (!showQuickResponses) return;
    adminFetch('/api/admin/quick-replies')
      .then(res => res.json())
      .then(data => {
        if (data.replies) {
          setQuickResponses(data.replies);
        } else {
          console.error('❌ [DEBUG-COMPONENT-ChatArea] error cargando quick_replies:', data.error);
        }
      });
  }, [showQuickResponses]);

  // Al cambiar de conversación activa, la vista de historial completo (y lo
  // ya cargado) deja de tener sentido: arranca de nuevo, cerrada.
  useEffect(() => {
    setShowFullHistory(false);
    setHistoryMessages([]);
    setHistoryConversationsById({});
    setHasMoreHistory(true);
    setShowScrollToBottom(false);
  }, [activeConversation?.id]);

  // Trae una tanda de mensajes más viejos que el más antiguo ya visible
  // (de cualquier consulta anterior del cliente, no la activa) y la antepone,
  // preservando la posición de scroll para que la vista no salte.
  const loadMoreHistory = async () => {
    if (!activeConversation || loadingHistory || loadingMoreHistory || !hasMoreHistory) return;

    const esPrimeraCarga = historyMessages.length === 0;
    if (esPrimeraCarga) {
      setLoadingHistory(true);
    } else {
      setLoadingMoreHistory(true);
    }

    let convMap = historyConversationsById;
    if (esPrimeraCarga) {
      const { data: convs } = await supabase
        .from('conversations')
        .select('*')
        .eq('client_phone', activeConversation.client_phone)
        .neq('id', activeConversation.id);

      // "Ver todo el chat" es justamente el acceso transversal explícito (a
      // diferencia del Directorio de Clientes, que sí aísla por sucursal):
      // trae el historial completo del cliente sin importar qué sucursal
      // atendió cada consulta anterior.
      convMap = Object.fromEntries((convs || []).map(c => [c.id, c]));
      setHistoryConversationsById(convMap);
    }

    const idsPermitidos = Object.keys(convMap);
    if (idsPermitidos.length === 0) {
      setHasMoreHistory(false);
      setLoadingHistory(false);
      setLoadingMoreHistory(false);
      return;
    }

    const cursor = esPrimeraCarga
      ? (messages[0]?.created_at || activeConversation.created_at)
      : historyMessages[0].created_at;

    const { data: pagina, error } = await supabase
      .from('messages')
      .select('*')
      .in('conversation_id', idsPermitidos)
      .lt('created_at', cursor)
      .order('created_at', { ascending: false })
      .limit(HISTORY_PAGE_SIZE);

    if (error || !pagina || pagina.length === 0) {
      if (error) console.error('❌ [DEBUG-COMPONENT-ChatArea] error cargando página de historial:', error);
      setHasMoreHistory(false);
    } else {
      const nuevosAsc = [...pagina].reverse();
      const contenedor = messagesContainerRef.current;
      const scrollHeightPrevio = contenedor?.scrollHeight ?? 0;
      const scrollTopPrevio = contenedor?.scrollTop ?? 0;

      setHistoryMessages(prev => [...nuevosAsc, ...prev]);
      if (pagina.length < HISTORY_PAGE_SIZE) {
        setHasMoreHistory(false);
      }

      // Esperamos a que React pinte los mensajes nuevos arriba y recién ahí
      // corregimos el scroll, para que el usuario no vea saltar la vista.
      requestAnimationFrame(() => {
        if (contenedor) {
          contenedor.scrollTop = contenedor.scrollHeight - scrollHeightPrevio + scrollTopPrevio;
        }
      });
    }

    setLoadingHistory(false);
    setLoadingMoreHistory(false);
  };

  // Dispara la primera tanda apenas se activa "Ver todo el chat".
  useEffect(() => {
    if (showFullHistory && historyMessages.length === 0 && hasMoreHistory && !loadingHistory) {
      loadMoreHistory();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showFullHistory]);

  const handleMessagesScroll = () => {
    actualizarFechaVisible();
    const el = messagesContainerRef.current;
    if (el) {
      const distanciaAlFondo = el.scrollHeight - el.scrollTop - el.clientHeight;
      setShowScrollToBottom(distanciaAlFondo > SCROLL_TO_BOTTOM_THRESHOLD);
    }

    if (!showFullHistory || loadingHistory || loadingMoreHistory || !hasMoreHistory) return;
    if (el && el.scrollTop < 80) {
      loadMoreHistory();
    }
  };

  const scrollMessagesToBottom = () => {
    const el = messagesContainerRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  const getConversacionDelMensaje = (msg) => {
    if (msg.conversation_id === activeConversation?.id) return activeConversation;
    return historyConversationsById[msg.conversation_id];
  };

  const soyAdmin = isAdminRole();
  // La encuesta de calificación (y la respuesta numérica del cliente) ya no
  // se le oculta a la sucursal: antes se cortaba el chat apenas aparecía
  // "Tu consulta ha finalizado", así que el operador nunca veía qué puntaje
  // había puesto el cliente ni el resto del intercambio de la encuesta.
  const displayedMessages = showFullHistory ? [...historyMessages, ...messages] : messages;

  // Mensajes salientes de esta consulta (no del historial completo): desde el
  // 1/10/2026 Meta cobra cada mensaje que sale del número, sea del bot o de la
  // sucursal. Los que fallaron (estado 'error') no llegaron a Meta y no se cobran.
  const sucursalesMsj = useSucursalesDeMensajes(activeConversation?.id, (messages || []).filter(m => m.sender_type === 'agent').length);
  const enviadosBot = (messages || []).filter(m => m.sender_type === 'bot' && m.estado !== 'error').length;
  const enviadosSucursal = (messages || []).filter(m => m.sender_type === 'agent' && m.estado !== 'error').length;

  // Mensaje esperando en la bandeja de salida (ver src/lib/useBandejaSalida.js):
  // se muestra como burbuja provisoria con su cuenta regresiva.
  const pendienteDeEsteChat = mensajePendiente && activeConversation && mensajePendiente.conv.id === activeConversation.id
    ? mensajePendiente
    : null;
  const [ahoraPendiente, setAhoraPendiente] = useState(() => Date.now());
  useEffect(() => {
    if (!pendienteDeEsteChat) return;
    setAhoraPendiente(Date.now());
    const intervalo = setInterval(() => { setAhoraPendiente(Date.now()); }, 250);
    return () => { clearInterval(intervalo); };
  }, [pendienteDeEsteChat]);
  const segundosPendiente = pendienteDeEsteChat
    ? Math.max(0, Math.ceil((pendienteDeEsteChat.venceEn - ahoraPendiente) / 1000))
    : 0;

  // Aviso para desalentar los mensajes sueltos de pocas palabras ("si",
  // "perfecto", "buenas noches"...): cada uno es un mensaje cobrado.
  const largoInput = messageInput.trim().length;
  const esMensajeCorto = largoInput > 0 && largoInput <= 15;

  // Respuestas citadas: índice wamid -> mensaje de todo lo cargado (esta
  // consulta y, si está abierto, el historial completo), para resolver la cita
  // de cada burbuja que responde a otro mensaje.
  const mensajesPorWamid = new Map();
  [...historyMessages, ...(messages || [])].forEach(m => { if (m.wamid) mensajesPorWamid.set(m.wamid, m); });
  const nombreClienteCita = recortarNombre(activeConversation?.real_name || activeConversation?.client_name) || 'Cliente';
  const autorDeCita = (m) => {
    if (!m) return 'Mensaje anterior';
    if (m.sender_type === 'client') return nombreClienteCita;
    return m.sender_type === 'bot' ? 'Bot' : 'Sucursal';
  };
  // Salta al mensaje citado y lo resalta un momento.
  const irAMensaje = (m) => {
    const el = document.getElementById(`msg-${m.id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('animate-pulse');
    setTimeout(() => { el.classList.remove('animate-pulse'); }, 1600);
  };
  const handleResponderA = (m) => {
    setRespondiendoA(m);
    textareaRef.current?.focus();
  };
  // "Editar" de la burbuja pendiente: si lo pendiente citaba un mensaje, la
  // cita vuelve a quedar arriba del cuadro de texto.
  const handleEditarPendienteConCita = () => {
    const wamidCitado = onEditarPendiente?.();
    if (wamidCitado) setRespondiendoA(mensajesPorWamid.get(wamidCitado) || null);
    textareaRef.current?.focus();
  };

  const isConversacionCerrada = activeConversation && ESTADOS_CERRADOS.includes(activeConversation.status);
  // Ojo: un chat tomado por una sucursal sigue teniendo status 'esperando'
  // (lo que cambia al tomarlo es sucursal_id, no el status, ver App.jsx). La
  // cola general sin asignar es específicamente 'esperando' + sin sucursal_id.
  const estaEnColaGeneral = activeConversation?.status === 'esperando' && !activeConversation?.sucursal_id;
  // El bot todavía está atendiendo esta conversación solo: el cliente no
  // pidió un humano (si lo hubiera pedido, status pasaría a 'esperando', ver
  // manejarUbicacionHumano en bot.js) y nadie la tomó (sucursal_id null).
  // Mismo criterio que esBotAutomatico() en Sidebar.jsx (pestaña "Bot").
  const esModoBot = activeConversation
    && !isConversacionCerrada
    && activeConversation.status !== 'esperando'
    && !activeConversation.sucursal_id;
  // El admin puede responder cualquier chat sin reclamarlo; un empleado de
  // sucursal tiene que tocar "Tomar" primero (acá o desde el Sidebar) antes
  // de poder escribirle a un cliente de la cola general.
  const miSucursalId = getStaffSucursalId();
  const requiereTomarParaResponder = estaEnColaGeneral && !soyAdmin;
  // El botón "Responder" de cada mensaje sólo aparece cuando el operador
  // puede escribir en este chat (mismas condiciones que el cuadro de texto).
  const puedeResponder = !!activeConversation && !isConversacionCerrada && !soyAdmin && !esModoBot && !requiereTomarParaResponder;
  // Matriz de timeout — mismo criterio que server/services/sessionExpiryChecker.js:
  // 1. En espera (pidió un asesor, en la cola o ya tomada) y el que espera es
  //    el cliente (el último mensaje real es suyo o del bot, o es de una
  //    sucursal anterior a la que la tiene ahora): se cierra a las
  //    esperaRespuestaMs de su último mensaje si la farmacia no responde
  //    ('espera_farmacia').
  // 2. Resto (modo bot, o la sucursal ya le respondió): corre la inactividad
  //    normal sólo si el último mensaje real es saliente — si es del cliente
  //    (modo bot), no hay inactividad que penalizarle todavía.
  let remainingMs = null;
  let timerPausedByClient = false;
  let timerPauseReason = null; // 'client' | 'espera_farmacia' | null
  // El número de prueba usa sus propios tiempos (ver ModoPruebaPanel.jsx);
  // mismo criterio que tiemposDeCierrePara en server/services/appConfig.js.
  const ultimos10 = (t) => String(t || '').replace(/D/g, '').slice(-10);
  const esNumeroDePrueba = !!modoPrueba?.activo
    && ultimos10(modoPrueba.telefono).length === 10
    && ultimos10(modoPrueba.telefono) === ultimos10(activeConversation?.client_phone);
  const timeoutInactividadMs = esNumeroDePrueba ? modoPrueba.sessionTimeoutMs : sessionTimeoutMs;
  const timeoutEsperaMs = esNumeroDePrueba ? modoPrueba.esperaRespuestaMs : esperaRespuestaMs;
  const showExpiryBadge = !!(activeConversation && !isConversacionCerrada && timeoutInactividadMs != null);
  if (showExpiryBadge) {
    const lastMessage = getLastRealMessage(messages);
    const enEspera = activeConversation.status === 'esperando';
    const respondioLaSucursal = lastMessage?.sender_type === 'agent'
      && !(activeConversation.sucursal_id && sucursalAssignedSince && new Date(lastMessage.created_at) <= new Date(sucursalAssignedSince));
    if (enEspera && !respondioLaSucursal) {
      timerPauseReason = 'espera_farmacia';
      const ultimoDelCliente = [...(messages || [])].reverse().find(m => m.sender_type === 'client' && !m.is_auto_reminder);
      const desde = ultimoDelCliente?.created_at || activeConversation.created_at;
      if (timeoutEsperaMs != null) {
        remainingMs = timeoutEsperaMs - (now - new Date(desde).getTime());
      } else {
        timerPausedByClient = true;
      }
    } else if (!lastMessage || lastMessage.sender_type === 'client') {
      timerPausedByClient = true;
      timerPauseReason = 'client';
    } else {
      remainingMs = timeoutInactividadMs - (now - new Date(lastMessage.created_at).getTime());
    }
  }

  // Esc: primero cierra las respuestas rápidas, después quita la cita o el adjunto.
  useCapaEsc(showQuickResponses, () => setShowQuickResponses(false), { modal: false });
  useCapaEsc(!!respondiendoA, () => setRespondiendoA(null), { modal: false, nivel: 1 });
  useCapaEsc(!!selectedFile, () => setSelectedFile(null), { modal: false, nivel: 1 });

  // Respuesta rápida marcada con las flechas.
  const [rapidaMarcada, setRapidaMarcada] = useState(0);
  useEffect(() => { setRapidaMarcada(0); }, [showQuickResponses]);
  const rapidasRef = useRef(null);
  useEffect(() => {
    rapidasRef.current?.children[rapidaMarcada]?.scrollIntoView({ block: 'nearest' });
  }, [rapidaMarcada]);

  const handleInputChange = (e) => {
    const value = e.target.value;
    setMessageInput(value);

    if (value.endsWith('/')) {
      setShowQuickResponses(true);
    } else if (showQuickResponses && value.trim() === '') {
      setShowQuickResponses(false);
    }
  };

  const insertQuickResponse = (text) => {
    let current = messageInput;
    if (current.endsWith('/')) {
      current = current.slice(0, -1);
    }
    const nuevoValor = current ? `${current} ${text}` : text;
    setMessageInput(nuevoValor);
    setShowQuickResponses(false);
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const [closingChat, setClosingChat] = useState(false);

  // pedirCalificacion: casilla del modal de cierre (false = finalizar sin
  // mandarle el mensaje de cierre ni la encuesta al cliente).
  const executeCloseChat = async ({ pedirCalificacion = true } = {}) => {
    if (!activeConversation) return;

    setClosingChat(true);
    try {
      // Lo que esté esperando en la bandeja de salida sale antes del cierre.
      await onEnviarPendiente?.();
      const res = await adminFetch(`/api/conversations/${activeConversation.id}/close`, {
        method: 'POST',
        body: JSON.stringify({ pedirCalificacion })
      });
      if (!res.ok) throw new Error('No se pudo finalizar la consulta.');
    } catch (err) {
      console.error('❌ [DEBUG-COMPONENT-ChatArea] Error finalizando la consulta:', err);
      alertDialog('No se pudo finalizar la consulta.', { danger: true });
    } finally {
      setClosingChat(false);
    }
  };

  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);

  const [tomandoConsulta, setTomandoConsulta] = useState(false);

  const handleTomarDesdeChat = async () => {
    if (!activeConversation || !miSucursalId) return;
    setTomandoConsulta(true);
    try {
      const tomada = await tomarConsulta(activeConversation.id, miSucursalId);
      // No hace falta actualizar el estado local a mano: la suscripción de
      // Realtime en App.jsx va a traer el sucursal_id nuevo apenas Postgres
      // confirme el UPDATE.
    } catch (err) {
      console.error('❌ [DEBUG-COMPONENT-ChatArea] error en tomarConsulta():', err);
      alertDialog(err.message || 'No se pudo tomar la consulta.', { danger: true });
    } finally {
      setTomandoConsulta(false);
    }
  };

  const executeReturnToQueue = async (razon) => {
    if (!activeConversation) return;

    await onEnviarPendiente?.();
    const res = await adminFetch(`/api/conversations/${activeConversation.id}/return-to-queue`, {
      method: 'POST',
      body: JSON.stringify({ razon })
    });
    const data = await res.json();
    if (!res.ok) {
      console.error('❌ [DEBUG-COMPONENT-ChatArea] error return-to-queue:', data.error);
      throw new Error(data.error || 'No se pudo devolver el chat a la cola de espera.');
    }
  };

  // Derivación directa a otra sucursal puntual (a diferencia de
  // executeReturnToQueue, que la manda a la cola general sin dueño): no hace
  // falta actualizar el estado local a mano, la suscripción de Realtime en
  // App.jsx trae el sucursal_id nuevo apenas Postgres confirme el UPDATE.
  const executeDerivarASucursal = async (sucursalId, razon) => {
    if (!activeConversation) return;

    await onEnviarPendiente?.();
    const res = await adminFetch(`/api/conversations/${activeConversation.id}/derivar`, {
      method: 'POST',
      body: JSON.stringify({ sucursalId, razon })
    });
    const data = await res.json();
    if (!res.ok) {
      console.error('❌ [DEBUG-COMPONENT-ChatArea] error derivar:', data.error);
      throw new Error(data.error || 'No se pudo derivar la consulta.');
    }
  };

  // A partir del MIME real del archivo, no de su nombre: antes esto sólo
  // distinguía "imagen" de "todo lo demás", así que un video o un audio
  // adjuntado por el operador se mandaba a Meta como si fuera un documento
  // (WhatsApp lo rechaza/lo muestra roto) en vez de video/audio.
  const mediaTypeFromMime = (mimeType) => {
    if (mimeType.startsWith('image/')) return 'image';
    if (mimeType.startsWith('video/')) return 'video';
    if (mimeType.startsWith('audio/')) return 'audio';
    return 'document';
  };

  // Sube un archivo adjunto del operador al mismo bucket de Storage que usa
  // el webhook para la media entrante, y dispara el mensaje saliente con la
  // URL pública resultante.
  const uploadAndSendMedia = async (fileOrBlob, extension, mediaType) => {
    setIsUploading(true);
    const fileName = `${activeConversation.id}_${Date.now()}.${extension}`;

    const { error } = await supabase.storage
      .from('media')
      .upload(fileName, fileOrBlob, fileOrBlob.type ? { contentType: fileOrBlob.type } : undefined);

    setIsUploading(false);

    if (error) {
      console.error('❌ [DEBUG-COMPONENT-ChatArea] Error subiendo el archivo:', error);
      alertDialog('No se pudo subir el archivo adjunto.', { danger: true });
      return;
    }

    const { data: publicUrlData } = supabase.storage.from('media').getPublicUrl(fileName);
    handleSendMessage(null, publicUrlData.publicUrl, mediaType, respondiendoA?.wamid || null);
    setRespondiendoA(null);
  };

  const handleSendClick = async () => {
    if (!messageInput.trim() && !selectedFile) return;

    if (selectedFile) {
      const fileExt = selectedFile.name.split('.').pop();
      const mediaType = mediaTypeFromMime(selectedFile.type || '');
      await uploadAndSendMedia(selectedFile, fileExt, mediaType);
      setSelectedFile(null);
    } else {
      handleSendMessage(null, null, 'text', respondiendoA?.wamid || null);
      setRespondiendoA(null);
    }
  };

  return (
    <div className={`${activeConversation ? 'flex' : 'hidden md:flex'} flex-1 min-w-0 flex-col bg-[#f0f2f5] dark:bg-gray-900 relative`}>
      {activeConversation ? (
        <>
          {/* Header */}
          <div className="px-6 py-3 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-y-2 shadow-sm z-10">
            <div className="flex items-center gap-3 min-w-0">
              {onBackToHistory && (
                <button
                  onClick={onBackToHistory}
                  title="Volver al historial del cliente"
                  className="p-1.5 -ml-1.5 text-gray-500 hover:bg-gray-100 rounded-full transition-colors shrink-0"
                >
                  <ArrowLeft size={20} />
                </button>
              )}
              <div className="min-w-0">
                <h2 className="font-bold text-gray-900 dark:text-gray-100 truncate" title={activeConversation.real_name || activeConversation.client_name || undefined}>{recortarNombre(activeConversation.real_name || activeConversation.client_name)}</h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{formatPhone(activeConversation.client_phone)}</p>
              </div>
              <MarcaAnuncio anuncio={activeConversation.anuncio} className="shrink-0" />
            </div>

            {showExpiryBadge && (
              <div
                title={
                  timerPauseReason === 'espera_farmacia'
                    ? 'El cliente está esperando respuesta de la farmacia: si nadie le responde, la consulta se cierra sola cuando llega a cero'
                    : timerPauseReason === 'client'
                      ? 'El cliente escribió el último mensaje: el contador arranca cuando se le responda'
                      : 'Tiempo restante antes de que la consulta se cierre por inactividad del cliente'
                }
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold tabular-nums transition-colors shrink-0 ${
                  timerPausedByClient || remainingMs <= 0
                    ? 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
                    : timerPauseReason === 'espera_farmacia' || remainingMs <= 30000
                      ? 'bg-rose-50 dark:bg-rose-950 text-rose-600 dark:text-rose-400'
                      : 'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-400'
                }`}
              >
                <Timer size={14} />
                {timerPausedByClient ? '--:--' : (remainingMs <= 0 ? 'Expirado' : formatCountdown(remainingMs))}
              </div>
            )}

            <div className="flex items-center gap-2 shrink-0">
               {onOpenValidationMobile && (
                 <button
                   onClick={onOpenValidationMobile}
                   title="Ver ficha del cliente / cotizador"
                   className="md:hidden p-2 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
                 >
                   <IdCard size={20} />
                 </button>
               )}
               <button
                 onClick={() => { setShowGallery(true); }}
                 title="Ver imágenes, videos, documentos y enlaces compartidos con el cliente (Alt+G)"
                 data-atajo="galeria"
                 className="p-2 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
               >
                 <Images size={20} />
               </button>
               <button
                 onClick={() => { setShowFullHistory(v => !v); }}
                 title={showFullHistory ? 'Volver a esta consulta (Alt+W)' : 'Ver todo el chat: cargar acá mismo los mensajes de consultas anteriores con este cliente (Alt+W)'}
                 data-atajo="ver-todo"
                 className={`p-2 rounded-full transition-colors ${showFullHistory ? 'bg-teal-50 dark:bg-teal-950 text-teal-600 dark:text-teal-400' : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'}`}
               >
                 <MessagesSquare size={20} />
               </button>
               {/* Finalizar: lo usan la sucursal y también el admin (incluso
                   en modo supervisión y en chats con el bot), ver
                   POST /conversations/:id/close. */}
               {!isConversacionCerrada && (!esModoBot || soyAdmin) && (
                 <button
                   onClick={() => { setIsCloseModalOpen(true); }}
                   disabled={closingChat}
                   title="Finalizar esta consulta (Alt+X)"
                   data-atajo="finalizar"
                   className="p-2 text-gray-500 hover:bg-emerald-50 hover:text-emerald-600 rounded-full transition-colors disabled:opacity-50"
                 >
                   {closingChat ? <Loader2 size={20} className="animate-spin" /> : <CheckCircle size={20} />}
                 </button>
               )}
               {!isConversacionCerrada && !estaEnColaGeneral && !soyAdmin && !esModoBot && (
                 <button
                   onClick={() => { setIsReturnModalOpen(true); }}
                   title="Derivar a otra sucursal o devolver este chat a la lista de espera general (Alt+U)"
                   data-atajo="derivar"
                   className="p-2 text-gray-500 hover:bg-amber-50 hover:text-amber-600 rounded-full transition-colors"
                 >
                   <Undo2 size={20} />
                 </button>
               )}
               <button
                 onClick={() => { setShowHistory(true); }}
                 title="Historial de consultas del cliente (Alt+L)"
                 data-atajo="historial"
                 className="p-2 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
               >
                 <History size={20} />
               </button>
               <button
                 onClick={() => { setShowOrderHistory(true); }}
                 title="Historial de pedidos del cliente (Alt+J)"
                 data-atajo="pedidos"
                 className="p-2 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
               >
                 <ShoppingBag size={20} />
               </button>
               {/* Eliminar conversación: exclusivo del admin. El backend
                   (DELETE /api/conversations/:id con requireAdminRole)
                   rechaza igual cualquier intento de una sucursal. */}
               {soyAdmin && handleDeleteConversation && (
                 <button
                   onClick={() => { handleDeleteConversation(activeConversation.id); }}
                   title="Eliminar esta conversación"
                   className="p-2 text-gray-500 dark:text-gray-400 hover:bg-rose-50 dark:hover:bg-rose-950 hover:text-rose-600 dark:hover:text-rose-400 rounded-full transition-colors"
                 >
                   <Trash2 size={20} />
                 </button>
               )}
            </div>
          </div>
          
          {/* Messages Area */}
          <div className="relative flex-1 overflow-hidden">
          {/* Contador de mensajes salientes: flota arriba al centro del chat,
              fuera del contenedor con scroll para que quede siempre visible. */}
          <div
            title={`Mensajes enviados al cliente en esta consulta (cada uno tiene costo en WhatsApp):\n• Bot: ${enviadosBot}\n• Sucursal: ${enviadosSucursal}\n\nConviene mandar un mensaje completo en vez de varios cortos.`}
            className="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-3 px-3 py-1 rounded-full bg-teal-600 dark:bg-teal-500 text-white dark:text-gray-950 text-xs font-bold tabular-nums shadow-md cursor-default"
          >
            <span className="flex items-center gap-1"><Bot size={14} />{enviadosBot}</span>
            <span className="flex items-center gap-1"><Store size={14} />{enviadosSucursal}</span>
          </div>
          {fechaVisible && (
            <div className="absolute top-11 left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-full bg-white/95 dark:bg-gray-800/95 text-gray-600 dark:text-gray-300 text-xs font-semibold shadow-md pointer-events-none whitespace-nowrap">
              {formatDateDivider(fechaVisible)}
            </div>
          )}
          <div
            ref={messagesContainerRef}
            onScroll={handleMessagesScroll}
            data-mensajes
            className="absolute inset-0 overflow-y-auto p-6 pt-20 space-y-4 bg-[#efeae2] dark:bg-[#0b141a] scrollbar-thin"
          >
            {showFullHistory && loadingHistory && (
              <div className="flex items-center justify-center gap-2 py-2 text-gray-400 text-xs">
                <Loader2 size={14} className="animate-spin" /> Cargando historial...
              </div>
            )}
            {showFullHistory && loadingMoreHistory && (
              <div className="flex items-center justify-center gap-2 py-2 text-gray-400 text-xs">
                <Loader2 size={14} className="animate-spin" /> Cargando mensajes anteriores...
              </div>
            )}
            {showFullHistory && !loadingHistory && !hasMoreHistory && historyMessages.length > 0 && (
              <div className="flex items-center justify-center py-2 text-gray-400 text-[11px]">
                — Inicio del historial con este cliente —
              </div>
            )}
            {displayedMessages.length === 0 ? (
               <div className="flex items-center justify-center h-full text-gray-400">
                  No hay mensajes aún.
               </div>
            ) : (displayedMessages.map((msg, i) => {
              const anterior = displayedMessages[i - 1];
              const cambioDeDia = showFullHistory && (!anterior || !mismoDia(new Date(anterior.created_at), new Date(msg.created_at)));
              const cambioDeSesion = showFullHistory && !cambioDeDia && anterior && msg.conversation_id !== anterior.conversation_id;
              const conv = showFullHistory ? getConversacionDelMensaje(msg) : null;

              return (
                <React.Fragment key={msg.id}>
                  {cambioDeDia && (
                    <div className="flex justify-center my-2">
                      <span className="bg-white/90 dark:bg-gray-800/90 text-gray-500 dark:text-gray-300 text-xs font-semibold px-3 py-1 rounded-full shadow-sm">
                        {formatDateDivider(msg.created_at)}
                      </span>
                    </div>
                  )}
                  {cambioDeSesion && (
                    <div className="flex items-center gap-2 my-3">
                      <div className="flex-1 h-px bg-gray-300/60 dark:bg-gray-600/60" />
                      <span className="text-[11px] text-gray-500 dark:text-gray-400 font-medium px-1 flex items-center gap-1.5 whitespace-nowrap">
                        Nueva consulta
                        {conv && STATUS_BADGES[conv.status] && (
                          <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${STATUS_BADGES[conv.status].className}`}>
                            {STATUS_BADGES[conv.status].label}
                          </span>
                        )}
                      </span>
                      <div className="flex-1 h-px bg-gray-300/60 dark:bg-gray-600/60" />
                    </div>
                  )}
                  <div data-fecha={msg.created_at}>
                  {msg.sender_type === 'system' ? (
                    <NotaInterna msg={msg} />
                  ) : (
                    <MessageBubble
                      msg={msg}
                      onImageClick={(m) => { setModalImage(m.media_url); }}
                      onDownload={handleDownloadMedia}
                      downloadingId={downloadingId}
                      onTag={handleTagMessage}
                      taggingId={taggingId}
                      statusIcon={msg.sender_type !== 'client' && <MessageStatusIcon estado={msg.estado} />}
                      canModerate={soyAdmin}
                      onPurgeFile={(m) => { setPurgeTarget(m); }}
                      purgingId={purgeTarget?.id}
                      quotedMsg={msg.reply_to_wamid ? (mensajesPorWamid.get(msg.reply_to_wamid) || null) : null}
                      quotedAuthor={msg.reply_to_wamid ? autorDeCita(mensajesPorWamid.get(msg.reply_to_wamid)) : null}
                      onQuoteClick={irAMensaje}
                      onReply={puedeResponder ? handleResponderA : null}
                      sucursalNombre={sucursalesMsj.porMensaje[msg.id]}
                    />
                  )}
                  </div>
                </React.Fragment>
              );
            }))}
            {pendienteDeEsteChat && (
              <div className="flex justify-end">
                <div className="max-w-[75%] rounded-xl rounded-tr-none border-2 border-dashed border-teal-500/70 bg-white/80 dark:bg-gray-800/80 px-3 py-2 shadow-sm">
                  {pendienteDeEsteChat.replyTo && (
                    <div className="mb-1.5">
                      <CitaMensaje
                        citado={mensajesPorWamid.get(pendienteDeEsteChat.replyTo) || null}
                        autor={autorDeCita(mensajesPorWamid.get(pendienteDeEsteChat.replyTo))}
                      />
                    </div>
                  )}
                  <p className="text-sm text-gray-700 dark:text-gray-200 whitespace-pre-wrap break-words">{pendienteDeEsteChat.partes.join('\n')}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-xs">
                    <span className="flex items-center gap-1 text-gray-500 dark:text-gray-400 tabular-nums">
                      <Clock size={12} />
                      Se envía en {segundosPendiente}s
                    </span>
                    <button
                      onClick={handleEditarPendienteConCita}
                      title="Volver a poner este texto en el cuadro de mensaje, sin enviarlo"
                      className="font-semibold text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-100 transition-colors"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => { onEnviarPendiente?.(); }}
                      className="px-2 py-0.5 rounded-md bg-teal-600 hover:bg-teal-700 text-white font-semibold transition-colors"
                    >
                      Enviar ya
                    </button>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {showScrollToBottom && (
            <button
              onClick={scrollMessagesToBottom}
              title="Ir al final de la conversación"
              className="absolute bottom-4 right-4 z-10 p-3 bg-white dark:bg-gray-800 text-teal-600 dark:text-teal-400 rounded-full shadow-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors animate-fade-in-up"
            >
              <ChevronDown size={20} />
            </button>
          )}
          </div>

          {/* Input Area (oculta en conversaciones cerradas/Historial: no se puede escribir ahí) */}
          {isConversacionCerrada ? (
            <div className="p-4 bg-gray-50 dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 text-center text-sm text-gray-500 dark:text-gray-400">
              Esta consulta está cerrada. No se pueden enviar mensajes desde el Historial.
            </div>
          ) : soyAdmin ? (
            <div className="p-4 bg-gray-50 dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 text-center text-sm text-gray-500 dark:text-gray-400">
              Modo supervisión: estás viendo este chat como espectador. El administrador no puede enviar mensajes, pero sí puede finalizar la consulta.
            </div>
          ) : esModoBot ? (
            <div className="p-4 bg-blue-50 dark:bg-blue-950 border-t border-blue-200 dark:border-blue-900 flex items-center justify-between gap-3">
              <span className="text-sm text-blue-800 dark:text-blue-400">
                El cliente está hablando con el bot. ¿Querés interferir y tomar la consulta?
              </span>
              <button
                onClick={handleTomarDesdeChat}
                data-atajo="tomar"
                disabled={tomandoConsulta || !miSucursalId}
                className="flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold rounded-lg transition-colors shadow-sm disabled:opacity-50 shrink-0"
              >
                {tomandoConsulta ? <Loader2 size={16} className="animate-spin" /> : <Hand size={16} />}
                {tomandoConsulta ? 'Tomando...' : 'Tomar consulta'}
              </button>
            </div>
          ) : requiereTomarParaResponder ? (
            <div className="p-4 bg-amber-50 dark:bg-amber-950 border-t border-amber-200 dark:border-amber-900 flex items-center justify-between gap-3">
              <span className="text-sm text-amber-800 dark:text-amber-400">
                Esta consulta todavía no fue tomada por ninguna sucursal. Tomala para poder responderle al cliente.
              </span>
              <button
                onClick={handleTomarDesdeChat}
                data-atajo="tomar"
                disabled={tomandoConsulta || !miSucursalId}
                className="flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold rounded-lg transition-colors shadow-sm disabled:opacity-50 shrink-0"
              >
                {tomandoConsulta ? <Loader2 size={16} className="animate-spin" /> : <Hand size={16} />}
                {tomandoConsulta ? 'Tomando...' : 'Tomar esta consulta'}
              </button>
            </div>
          ) : (
          <div className="p-4 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 relative flex flex-col gap-2">
            {showArmador && (
              <ArmadorMensaje
                onAgregarAlMensaje={agregarProductoAlMensaje}
                sucursalId={activeConversation?.sucursal_id || getStaffSucursalId()}
                onClose={() => { setShowArmador(false); }}
              />
            )}

            {showQuickResponses && (
              <div className="absolute bottom-[100%] mb-2 left-4 right-4 md:right-auto bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-xl rounded-xl w-auto md:w-[350px] overflow-hidden z-20">
                <div className="bg-gray-50 dark:bg-gray-900 px-3 py-2 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Zap size={16} className="text-amber-500" />
                    <span className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">Respuestas Rápidas</span>
                  </div>
                  <button onClick={() => { setShowQuickResponses(false); }} className="text-gray-400 hover:text-gray-600">
                    <Check size={16} className="opacity-0" />
                  </button>
                </div>
                <div ref={rapidasRef} className="max-h-60 overflow-y-auto scrollbar-thin">
                  {quickResponses.length === 0 ? (
                    <div className="p-3 text-xs text-gray-400 text-center">
                      No hay plantillas creadas. Agregalas desde Configuración.
                    </div>
                  ) : (
                    quickResponses.map((qr, i) => (
                      <button
                        key={qr.id}
                        onClick={() => insertQuickResponse(qr.message_text)}
                        className={`w-full text-left p-3 hover:bg-teal-50 dark:hover:bg-teal-950 border-b border-gray-100 dark:border-gray-700 last:border-0 transition-colors flex flex-col gap-1 ${i === rapidaMarcada ? 'bg-teal-50 dark:bg-teal-950' : ''}`}
                      >
                        <span className="text-sm font-semibold text-teal-800 dark:text-teal-400">{qr.shortcut}</span>
                        <span className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2">{qr.message_text}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Respondiendo a un mensaje puntual */}
            {respondiendoA && (
              <div className="flex items-center gap-2 px-1">
                <div className="flex-1 min-w-0">
                  <CitaMensaje citado={respondiendoA} autor={autorDeCita(respondiendoA)} onClick={() => { irAMensaje(respondiendoA); }} />
                </div>
                <button
                  onClick={() => { setRespondiendoA(null); }}
                  title="Cancelar respuesta"
                  className="p-1.5 text-gray-400 hover:text-rose-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors shrink-0"
                >
                  <X size={16} />
                </button>
              </div>
            )}

            {/* File Preview */}
            {selectedFile && (
              <div className="self-start px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg flex items-center justify-between gap-4 max-w-sm">
                 <div className="flex items-center gap-2 overflow-hidden">
                    {selectedFile.type.startsWith('image/') ? (
                       <img src={URL.createObjectURL(selectedFile)} alt="preview" className="h-10 w-10 object-cover rounded shadow-sm" />
                    ) : (
                       <div className="h-10 w-10 bg-gray-200 dark:bg-gray-700 flex items-center justify-center rounded shadow-sm"><FileText size={20} className="text-gray-500"/></div>
                    )}
                    <span className="text-xs font-medium text-gray-700 dark:text-gray-300 truncate">{selectedFile.name}</span>
                 </div>
                 <button onClick={() => { setSelectedFile(null); }} className="p-1 text-gray-400 hover:text-rose-500 bg-white dark:bg-gray-900 rounded-full shadow-sm"><X size={16}/></button>
              </div>
            )}

            <div className="flex items-end gap-2 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-xl p-2 focus-within:border-teal-500 focus-within:ring-1 focus-within:ring-teal-500 transition-shadow">
              <button
                onClick={() => { setShowArmador(false); setShowQuickResponses(!showQuickResponses); }}
                className={`h-10 px-2 flex items-center justify-center shrink-0 transition-colors rounded-lg ${showQuickResponses ? 'bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400' : 'text-gray-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950'}`}
                title="Respuestas Rápidas (/ o Alt+P)"
                data-atajo="respuestas"
              >
                <Zap size={20} />
              </button>

              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                onChange={handleFileChange}
                accept="image/*,video/*,.pdf,.doc,.docx"
              />
              <button
                onClick={() => { fileInputRef.current?.click(); }}
                className="h-10 px-2 flex items-center justify-center shrink-0 text-gray-400 hover:text-teal-600 transition-colors"
                title="Adjuntar archivo (Alt+A)"
                data-atajo="adjuntar"
              >
                <Paperclip size={20} />
              </button>
              <button
                onClick={() => { setShowQuickResponses(false); setShowArmador(v => !v); }}
                className={`h-10 px-2 flex items-center justify-center shrink-0 transition-colors rounded-lg ${showArmador ? 'bg-teal-100 dark:bg-teal-950 text-teal-600 dark:text-teal-400' : 'text-gray-400 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950'}`}
                title="Armador de mensaje: agregar un producto ordenado al mensaje (Alt+K)"
                data-atajo="armador"
              >
                <ShoppingBag size={20} />
              </button>

              <textarea
                ref={textareaRef}
                className="flex-1 bg-transparent min-h-[40px] resize-none outline-none py-2.5 px-2 text-sm leading-5 scrollbar-thin dark:text-gray-100"
                rows={1}
                placeholder="Escribí un mensaje... (Ctrl + Enter para enviar, '/' para plantillas)"
                value={messageInput}
                onChange={handleInputChange}
                data-atajo="mensaje"
                onKeyDown={(e) => {
                  if (showQuickResponses && quickResponses.length > 0 && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
                    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                      e.preventDefault();
                      const paso = e.key === 'ArrowDown' ? 1 : -1;
                      setRapidaMarcada(i => (i + paso + quickResponses.length) % quickResponses.length);
                      return;
                    }
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      insertQuickResponse(quickResponses[rapidaMarcada].message_text);
                      return;
                    }
                  }
                  // Enter solo agrega un salto de línea (comportamiento normal
                  // del textarea), para que sea natural escribir todo en un
                  // único mensaje en vez de mandar varios cortos: cada mensaje
                  // enviado tiene costo en WhatsApp.
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    handleSendClick();
                  }
                }}
              />
              <button
                onClick={handleSendClick}
                title="Enviar (Ctrl + Enter)"
                disabled={(!messageInput.trim() && !selectedFile) || isUploading}
                className="p-2 bg-teal-500 text-white rounded-lg hover:bg-teal-600 transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center w-10 h-10"
              >
                {isUploading ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}
              </button>
            </div>
            <p className={`px-1 text-[11px] leading-tight ${esMensajeCorto ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-gray-400 dark:text-gray-500'}`}>
              {esMensajeCorto
                ? 'Mensaje corto: cada mensaje enviado tiene costo. Si tenés algo más para decir, sumalo en este mismo mensaje (Enter = nueva línea).'
                : `Ctrl + Enter para enviar · Enter para nueva línea · Cada mensaje espera ${ESPERA_AGRUPAR_MS / 1000}s por si agregás algo más, y sale todo junto. · F2: atajos de teclado`}
            </p>
          </div>
          )}

          {showHistory && (
            <HistoryPanel
              clientPhone={activeConversation.client_phone}
              clientName={activeConversation.real_name || activeConversation.client_name}
              currentConversationId={activeConversation.id}
              onClose={() => { setShowHistory(false); }}
            />
          )}

          {showOrderHistory && (
            <OrderHistoryPanel
              clientPhone={activeConversation.client_phone}
              clientName={activeConversation.real_name || activeConversation.client_name}
              onClose={() => { setShowOrderHistory(false); }}
            />
          )}

          {showGallery && (
            <MediaGalleryModal
              clientPhone={activeConversation.client_phone}
              clientName={activeConversation.real_name || activeConversation.client_name}
              conversationId={activeConversation.id}
              showFullHistory={showFullHistory}
              setModalImage={setModalImage}
              onClose={() => { setShowGallery(false); }}
            />
          )}

          <CloseChatModal
            isOpen={isCloseModalOpen}
            onClose={() => { setIsCloseModalOpen(false); }}
            activeConversation={activeConversation}
            onConfirmClose={executeCloseChat}
          />

          <ReturnToQueueModal
            isOpen={isReturnModalOpen}
            onClose={() => { setIsReturnModalOpen(false); }}
            onReturnToQueue={executeReturnToQueue}
            onDerivar={executeDerivarASucursal}
            miSucursalId={miSucursalId}
          />

          <AdminPasswordActionModal
            isOpen={!!purgeTarget}
            onClose={() => { setPurgeTarget(null); }}
            title="Eliminar archivo"
            description="El archivo se borra del servidor y se reemplaza por un aviso con el motivo. Esta acción no se puede deshacer."
            motivoPlaceholder="Motivo de la eliminación..."
            confirmLabel="Eliminar archivo"
            onConfirm={(motivo, password) => handlePurgeFile(purgeTarget, motivo, password)}
          />
        </>
      ) : (
        <div className="relative flex-1 flex flex-col items-center justify-center text-gray-400 bg-white dark:bg-gray-900">
          <MessageSquare size={64} className="mb-4 text-gray-300 dark:text-gray-700" />
          <p className="text-lg font-medium text-gray-500 dark:text-gray-400">Selecciona una conversación</p>
          <button onClick={abrirAyudaTeclado} className="mt-3 flex items-center gap-1.5 text-xs text-gray-400 hover:text-teal-600 transition-colors">
            <Keyboard size={14} /> Presioná F2 para ver los atajos de teclado
          </button>
          {esTemporadaFestiva() && <SaludoFestivo />}
        </div>
      )}
    </div>
  );
}
