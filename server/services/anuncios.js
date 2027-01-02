import { supabase } from '../supabase.js';
import { traerTodasLasPaginas } from './consultasEnGrupos.js';

// Consultas que llegan desde un anuncio de Meta con botón de WhatsApp. Cuando
// el cliente escribe desde el anuncio, Meta agrega `referral` a ese mensaje
// con los datos del anuncio; se guardan en conversations.anuncio (ver
// supabase/conversations_anuncio.sql).
//
// No se guarda el identificador del clic (ctwa_clid): sólo sirve para
// devolverle datos de los clientes a Meta, algo que la política de privacidad
// del CRM dice que no se hace.

const texto = (valor, maximo) => {
  const limpio = typeof valor === 'string' ? valor.trim() : '';
  return limpio ? limpio.slice(0, maximo) : null;
};
// El link se muestra en el panel: sólo se acepta si es una página web.
const link = (valor) => (/^https?:\/\//i.test(valor || '') ? String(valor).slice(0, 1000) : null);

// Datos del anuncio de un mensaje entrante, o null si no vino de un anuncio.
export const anuncioDeMensaje = (waMessage) => {
  const r = waMessage?.referral;
  if (!r || typeof r !== 'object') return null;
  return {
    id: texto(r.source_id == null ? null : String(r.source_id), 100),
    titulo: texto(r.headline, 300),
    texto: texto(r.body, 1000),
    url: link(r.source_url),
    tipo: texto(r.source_type, 30),
    fecha: new Date().toISOString()
  };
};

// Marca la consulta con su anuncio. Si ya tenía uno (el cliente tocó otro
// anuncio con la consulta todavía abierta) queda el primero, que es el que la
// trajo. Nunca lanza error: sin esta marca el chat tiene que seguir igual.
export const guardarAnuncio = async (conversationId, anuncio) => {
  try {
    const { error } = await supabase
      .from('conversations')
      .update({ anuncio })
      .eq('id', conversationId)
      .is('anuncio', null);
    if (error) console.error('❌ [DEBUG-SERVICE-ANUNCIOS] No se pudo guardar el anuncio de la consulta (¿falta supabase/conversations_anuncio.sql?):', error.message);
    else console.log(`✅ [DEBUG-SERVICE-ANUNCIOS] Consulta ${conversationId} marcada con el anuncio ${anuncio.id || '(sin id)'}`);
  } catch (err) {
    console.error('❌ [DEBUG-SERVICE-ANUNCIOS] Error guardando el anuncio de la consulta:', err?.message || err);
  }
};

// Identifica a un anuncio para agrupar sus consultas: el ID de Meta y, si no
// vino, el link o el título.
export const claveAnuncio = (a) => a?.id || a?.url || a?.titulo || 'sin_datos';

export const nombreAnuncio = (a) => a?.titulo
  || (a?.texto ? `${a.texto.slice(0, 60)}${a.texto.length > 60 ? '…' : ''}` : '')
  || (a?.id ? `Anuncio ${a.id}` : 'Anuncio sin nombre');

// Todas las consultas que llegaron por un anuncio: { idConsulta: anuncio }.
// Se piden todas y no sólo las del rango, porque una venta puede caer en el
// rango aunque su consulta haya empezado antes. `disponible` es false si
// todavía no se corrió supabase/conversations_anuncio.sql.
export const traerConsultasDeAnuncios = async () => {
  const { data, error } = await traerTodasLasPaginas(() => supabase
    .from('conversations').select('id, anuncio').not('anuncio', 'is', null).order('id'));
  if (error?.code === '42703') return { disponible: false, porConsulta: {} };
  if (error) throw error;
  return { disponible: true, porConsulta: Object.fromEntries((data || []).map(c => [c.id, c.anuncio])) };
};
