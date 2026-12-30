import { supabase } from '../supabase.js';
import { TERMINAL_STATUSES } from './sessionManager.js';
import { getDevolucionAuto } from './appConfig.js';
import { minutosDesdeCierre, minutosHastaCierre } from './sucursales.js';
import { getNowInTimezone } from './scheduleConfig.js';
import { devolverConversacionAEspera } from './devolucionCola.js';

// Desde cuándo está el cliente esperando a la sucursal que tiene la consulta, o
// null si no la está esperando. Mismo criterio que la alerta del panel (ver
// cargarSinRespuesta en src/lib/alertas.js): desde que la tomó o, si ya había
// contestado, desde el primer mensaje del cliente sin respuesta (que insista no
// reinicia el reloj). `mensajes` viene del más nuevo al más viejo.
export const esperandoDesde = (tomada, mensajes) => {
  let primerPendiente = null;
  for (const m of mensajes) {
    if (new Date(m.created_at) <= new Date(tomada)) break;
    if (m.sender_type === 'agent') return primerPendiente;
    primerPendiente = m.created_at;
  }
  return tomada;
};

// Por qué hay que devolverla por el cierre, o null. `cerradaHaceMin` es null si
// la sucursal está abierta y `faltaParaCierreMin` si está cerrada o no cierra.
// Sólo alcanza a lo tomado antes del cierre ('despues') o antes de la hora de
// devolución ('antes'): lo que alguien toma más tarde lo atiende a propósito.
const motivoCierre = ({ config, tomada, cerradaHaceMin, faltaParaCierreMin, ahora }) => {
  if (!config.cierreActivo) return null;
  const margen = config.cierreMargenMin;
  const tomadaHace = (ahora - new Date(tomada).getTime()) / 60000;
  if (config.cierreMomento === 'antes') {
    if (faltaParaCierreMin != null) {
      return faltaParaCierreMin <= margen && tomadaHace > margen - faltaParaCierreMin ? 'está por cerrar' : null;
    }
    return cerradaHaceMin != null && tomadaHace > cerradaHaceMin + margen ? 'cerró' : null;
  }
  return cerradaHaceMin != null && cerradaHaceMin >= margen && tomadaHace > cerradaHaceMin ? 'cerró' : null;
};

export const motivoDevolucion = ({ config, tomada, mensajes, cerradaHaceMin = null, faltaParaCierreMin = null, ahora = Date.now() }) => {
  const porCierre = motivoCierre({ config, tomada, cerradaHaceMin, faltaParaCierreMin, ahora });
  if (porCierre) return porCierre;
  const desde = esperandoDesde(tomada, mensajes);
  if (config.demoraMin > 0 && desde && ahora - new Date(desde).getTime() >= config.demoraMin * 60000) {
    return `no respondió en ${config.demoraMin} min`;
  }
  return null;
};

const revisarConsulta = async (conv, config, cierre) => {
  const { data: asignacion, error: histError } = await supabase
    .from('conversation_sucursal_historial')
    .select('created_at')
    .eq('conversation_id', conv.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (histError) throw histError;
  if (!asignacion) return;

  const { data: mensajes, error: mensajesError } = await supabase
    .from('messages')
    .select('sender_type, created_at')
    .eq('conversation_id', conv.id)
    .in('sender_type', ['client', 'agent'])
    .not('is_auto_reminder', 'is', true)
    .order('created_at', { ascending: false });
  if (mensajesError) throw mensajesError;

  const motivo = motivoDevolucion({ config, tomada: asignacion.created_at, mensajes, ...cierre });
  if (!motivo) return;

  const devuelta = await devolverConversacionAEspera(conv.id, motivo, { automatica: true, sucursalEsperada: conv.sucursal_id });
  if (devuelta) console.log(`[DEVOLUCION AUTOMATICA] Consulta ${conv.id} devuelta a la cola: la sucursal ${motivo}.`);
};

let corriendo = false;

export const devolverConsultasAutomaticamente = async () => {
  if (corriendo) return;
  corriendo = true;
  try {
    const config = await getDevolucionAuto();
    if (!config.cierreActivo && !config.demoraMin) return;

    const { data: convs, error } = await supabase
      .from('conversations')
      .select('id, sucursal_id, payment_status, sale_status')
      .not('status', 'in', `(${TERMINAL_STATUSES.join(',')})`)
      .not('sucursal_id', 'is', null);
    if (error) throw error;

    // Un pedido pagado o una venta concretada siguen con quien los tiene.
    const candidatas = (convs || []).filter(c => c.payment_status !== 'confirmado' && c.sale_status !== 'concretada');
    if (candidatas.length === 0) return;

    const { data: sucursales, error: sucursalesError } = await supabase
      .from('sucursales')
      .select('id, abierta_24hs, horarios_dias');
    if (sucursalesError) throw sucursalesError;

    const ahora = getNowInTimezone();
    const cierres = new Map((sucursales || []).map(s => [s.id, {
      cerradaHaceMin: minutosDesdeCierre(s, ahora),
      faltaParaCierreMin: config.cierreMomento === 'antes' ? minutosHastaCierre(s, ahora) : null
    }]));

    for (const conv of candidatas) {
      try {
        await revisarConsulta(conv, config, cierres.get(conv.sucursal_id));
      } catch (err) {
        console.error(`[DEVOLUCION AUTOMATICA] Error con la consulta ${conv.id}:`, err.message || err);
      }
    }
  } finally {
    corriendo = false;
  }
};
