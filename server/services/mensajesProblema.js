import { supabase } from '../supabase.js';
import { resolverNombresPorTelefono } from './clientes.js';
import { traerTodasLasPaginas, traerPorGruposDeIds } from './consultasEnGrupos.js';

// Lista de "Auditoría → Mensajes con problemas": mensajes que mandó el cliente
// y que el CRM no pudo guardar o mostrar como corresponde.
//  - pdf_bloqueado: PDF que el filtro de seguridad rechazó (media_type
//    'blocked_pdf', ver webhook.js y pdfSecurity.js).
//  - no_visible: mensaje que WhatsApp no deja leer desde la API (sticker con
//    audio, encuesta, "ver una vez", mensaje editado...). El webhook lo guarda
//    como texto con un aviso fijo (ver el último else de webhook.js), así que
//    se reconoce por el comienzo de ese texto y también encuentra los
//    anteriores a esta pantalla, sin migración.
//  - pedido_catalogo: pedido armado desde el catálogo de WhatsApp (tampoco se
//    puede ver en el CRM).
// Los avisos informativos de tipo "system" (cambio de número) no son un
// problema y no se listan. Sólo lectura.
export const PREFIJO_NO_VISIBLE = '⚠️ El cliente envió un mensaje que WhatsApp no permite ver en el CRM';
export const PREFIJO_PEDIDO_CATALOGO = '🛒 El cliente envió un pedido desde el catálogo de WhatsApp';

export const TIPOS_PROBLEMA = ['pdf_bloqueado', 'no_visible', 'pedido_catalogo'];

const tipoDeMensaje = (m) => {
  if (m.media_type === 'blocked_pdf') return 'pdf_bloqueado';
  if ((m.message_text || '').startsWith(PREFIJO_PEDIDO_CATALOGO)) return 'pedido_catalogo';
  return 'no_visible';
};

export const obtenerMensajesConProblemas = async ({ startDate, endDate, tipo } = {}) => {
  const tipos = TIPOS_PROBLEMA.includes(tipo) ? [tipo] : TIPOS_PROBLEMA;
  // En un .or() de PostgREST los textos con comas, paréntesis o comillas se
  // escapan entre comillas dobles; los avisos fijos no las traen.
  const condiciones = [];
  if (tipos.includes('pdf_bloqueado')) condiciones.push('media_type.eq.blocked_pdf');
  if (tipos.includes('no_visible')) condiciones.push(`message_text.like."${PREFIJO_NO_VISIBLE}%"`);
  if (tipos.includes('pedido_catalogo')) condiciones.push(`message_text.like."${PREFIJO_PEDIDO_CATALOGO}%"`);

  const { data: mensajes, error } = await traerTodasLasPaginas(() => {
    let q = supabase
      .from('messages')
      .select('id, conversation_id, created_at, media_type, message_text')
      .eq('sender_type', 'client')
      .or(condiciones.join(','))
      .order('created_at', { ascending: false })
      .order('id', { ascending: true });
    if (startDate) q = q.gte('created_at', `${startDate}T00:00:00.000-03:00`);
    if (endDate) q = q.lte('created_at', `${endDate}T23:59:59.999-03:00`);
    return q;
  });
  if (error) throw error;
  if (!mensajes.length) return [];

  const ids = [...new Set(mensajes.map(m => m.conversation_id))];
  const { data: conversaciones, error: convError } = await traerPorGruposDeIds(ids, grupo => supabase
    .from('conversations')
    .select('id, client_name, client_phone, status, sale_status, sucursales!sucursal_id(nombre)')
    .in('id', grupo)
    .order('id'));
  if (convError) throw convError;

  const porId = Object.fromEntries(conversaciones.map(c => [c.id, c]));
  const nombres = await resolverNombresPorTelefono([...new Set(conversaciones.map(c => c.client_phone).filter(Boolean))]);

  return mensajes.map(m => {
    const c = porId[m.conversation_id] || {};
    return {
      // id de la CONSULTA (no del mensaje): es lo que usa ChatTraceModal para
      // abrir el chat, igual que las demás tablas de Métricas.
      id: m.conversation_id,
      mensajeId: m.id,
      fecha: m.created_at,
      tipo: tipoDeMensaje(m),
      cliente: nombres[c.client_phone] || c.client_name || '',
      telefono: c.client_phone || '',
      sucursal: c.sucursales?.nombre || '',
      status: c.status || '',
      saleStatus: c.sale_status || ''
    };
  });
};
