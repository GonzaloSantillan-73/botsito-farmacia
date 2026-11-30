import { supabase } from '../supabase.js';
import { getSessionTimeoutMs, getModoPrueba, tiemposDeCierrePara } from './appConfig.js';
import { finalizarConversacion } from './ratingSurvey.js';

// Estados que representan una consulta ya cerrada (por inactividad, por el agente, o rechazada)
export const TERMINAL_STATUSES = ['finalizada', 'resolved', 'rejected'];

export const getLastActivityTime = async (conversation) => {
  console.log('🔍 [DEBUG-SERVICE-SESSIONMANAGER] getLastActivityTime() — conversation:', conversation);
  try {
    console.log('📡 [DEBUG-SERVICE-SESSIONMANAGER] getLastActivityTime() — SELECT messages, filtros: { conversation_id:', conversation.id, ', is_auto_reminder: false }, order created_at desc, limit 1');
    // is_auto_reminder=false: mismo criterio que sessionExpiryChecker.js — el
    // aviso preventivo "¿Seguís ahí?" no cuenta como actividad real.
    const { data, error } = await supabase
      .from('messages')
      .select('created_at')
      .eq('conversation_id', conversation.id)
      .eq('is_auto_reminder', false)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    console.log('📡 [DEBUG-SERVICE-SESSIONMANAGER] getLastActivityTime() — resultado SELECT messages — data:', data, 'error:', error);

    const resultado = data?.created_at || conversation.created_at;
    console.log('✅ [DEBUG-SERVICE-SESSIONMANAGER] getLastActivityTime() — resultado a devolver:', resultado);
    return resultado;
  } catch (err) {
    console.error('❌ [DEBUG-SERVICE-SESSIONMANAGER] getLastActivityTime() — error:', err?.message, err?.stack);
    throw err;
  }
};

// ¿Alguna sucursal llegó a tomar (o recibir por derivación) esta consulta?
// Decide si un cierre automático lleva encuesta: si sólo habló con el bot, o
// quedó en espera sin que nadie la tomara, se cierra en silencio. Ante un
// error de lectura se asume que sí, para no perder la encuesta.
export const fueTomadaPorSucursal = async (conversationId) => {
  const { data, error } = await supabase
    .from('conversation_sucursal_historial')
    .select('id')
    .eq('conversation_id', conversationId)
    .limit(1);
  if (error) {
    console.error('❌ [DEBUG-SERVICE-SESSIONMANAGER] fueTomadaPorSucursal() — error, se asume que sí:', error);
    return true;
  }
  return (data || []).length > 0;
};

export const isSessionExpired = async (conversation) => {
  console.log('🔍 [DEBUG-SERVICE-SESSIONMANAGER] isSessionExpired() — conversation:', conversation);
  try {
    const [lastActivity, sessionTimeoutGeneralMs, modoPrueba] = await Promise.all([
      getLastActivityTime(conversation),
      getSessionTimeoutMs(),
      getModoPrueba()
    ]);
    // El número de prueba usa su propio tiempo de inactividad (ver appConfig.js).
    const { sessionTimeoutMs } = tiemposDeCierrePara(conversation.client_phone, { sessionTimeoutMs: sessionTimeoutGeneralMs }, modoPrueba);
    console.log('🔍 [DEBUG-SERVICE-SESSIONMANAGER] isSessionExpired() — lastActivity:', lastActivity, 'sessionTimeoutMs:', sessionTimeoutMs);

    const resultado = (Date.now() - new Date(lastActivity).getTime()) > sessionTimeoutMs;
    console.log('✅ [DEBUG-SERVICE-SESSIONMANAGER] isSessionExpired() — resultado a devolver:', resultado);
    return resultado;
  } catch (err) {
    console.error('❌ [DEBUG-SERVICE-SESSIONMANAGER] isSessionExpired() — error:', err?.message, err?.stack);
    throw err;
  }
};

// Candado por teléfono: cuando el cliente manda varias cosas juntas (ej. un
// PDF, un audio y la ubicación en el mismo segundo), Meta entrega cada una en
// un webhook distinto y en paralelo. Sin esto, todos veían "no hay consulta
// abierta" al mismo tiempo y cada uno creaba la suya: el cliente quedaba con
// dos consultas simultáneas (cada una con su saludo, tomadas por sucursales
// distintas) y los archivos repartidos entre ambas — una sucursal no veía la
// receta que había quedado en la otra. Con el candado, el primero crea la
// consulta y los siguientes esperan y la reutilizan.
const candadosPorTelefono = new Map();

export const findOrCreateSession = (clientPhone, clientName) => {
  const clave = (clientPhone || '').replace(/\D/g, '').slice(-10) || clientPhone;
  const anterior = candadosPorTelefono.get(clave) || Promise.resolve();
  const actual = anterior.catch(() => {}).then(() => buscarOCrearSesion(clientPhone, clientName));
  const cola = actual.catch(() => {});
  candadosPorTelefono.set(clave, cola);
  cola.then(() => { if (candadosPorTelefono.get(clave) === cola) candadosPorTelefono.delete(clave); });
  return actual;
};

// Busca la última consulta del cliente. Si sigue activa, la reutiliza; si expiró o
// está cerrada, la marca como 'finalizada' (si corresponde) y arranca una consulta nueva.
const buscarOCrearSesion = async (clientPhone, clientName) => {
  console.log('🔍 [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — clientPhone:', clientPhone, 'clientName:', clientName);
  try {
    const last10 = clientPhone.slice(-10);
    console.log('🔍 [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — last10:', last10);

    console.log('📡 [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — SELECT conversations, filtros: ilike client_phone %', last10, '%, order created_at desc');
    const { data: candidates, error: searchError } = await supabase
      .from('conversations')
      .select('id, status, client_phone, created_at')
      .ilike('client_phone', `%${last10}%`)
      .order('created_at', { ascending: false });
    console.log('📡 [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — resultado SELECT conversations — data:', candidates, 'error:', searchError);

    if (searchError) {
      console.error('❌ [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — searchError:', searchError);
      throw searchError;
    }

    let latest = null;
    if (candidates && candidates.length > 0) {
      latest = candidates.find(c => {
        const clean = c.client_phone.replace(/[\s\+\-]/g, '');
        return clean.includes(last10) || clientPhone.includes(clean);
      }) || candidates[0];
    }
    console.log('🔍 [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — conversación candidata más reciente (latest):', latest);

    if (latest) {
      const isTerminal = TERMINAL_STATUSES.includes(latest.status);
      console.log('🔍 [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — latest.status:', latest.status, 'isTerminal:', isTerminal);

      if (!isTerminal) {
        // 'esperando' (derivada a un humano) es inmune al timeout automático,
        // mismo criterio que sessionExpiryChecker.js: se reutiliza siempre,
        // sin importar cuánto tiempo pasó desde el último mensaje, para no
        // cerrarla sola ni arrancar una consulta nueva mientras un asesor la
        // está atendiendo (o está en cola para que alguno la tome).
        if (latest.status === 'esperando') {
          console.log('🔍 [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — CAMBIO DE ESTADO — ninguno: conversación en "esperando" (derivada a humano), inmune al timeout, se reutiliza', latest.id);
          console.log(`[SESSION] Consulta activa reutilizada (derivada a humano, inmune a timeout): ${latest.id}`);
          const resultado = { conversation: latest, isNewSession: false };
          console.log('✅ [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — resultado a devolver:', resultado);
          return resultado;
        }
        const expired = await isSessionExpired(latest);
        console.log('🔍 [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — expired:', expired);
        if (!expired) {
          console.log('🔍 [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — CAMBIO DE ESTADO — ninguno: se reutiliza la conversación activa', latest.id);
          console.log(`[SESSION] Consulta activa reutilizada: ${latest.id}`);
          const resultado = { conversation: latest, isNewSession: false };
          console.log('✅ [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — resultado a devolver:', resultado);
          return resultado;
        }
        console.log(`⏱️ [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — CAMBIO DE ESTADO — conversación ${latest.id} expiró por inactividad, se marcará como 'finalizada'`);
        console.log(`[SESSION] La consulta ${latest.id} expiró por inactividad. Marcando como 'finalizada'.`);
        // Consulta sólo con el bot: se cierra en silencio (sin encuesta).
        const pedirCalificacion = await fueTomadaPorSucursal(latest.id);
        await finalizarConversacion(latest.id, latest.client_phone, 'por inactividad', { pedirCalificacion, motivoCierre: pedirCalificacion ? 'inactividad_cliente' : 'solo_bot' });
      }
    }

    console.log('🔍 [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — CAMBIO DE ESTADO — se creará una nueva conversación en estado "open" para', clientPhone);
    console.log(`[SESSION] Iniciando nueva consulta para ${clientPhone}.`);
    console.log('📡 [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — INSERT conversations, valores:', { client_phone: clientPhone, client_name: clientName, status: 'open' });
    const { data: newConv, error: convError } = await supabase
      .from('conversations')
      .insert([{ client_phone: clientPhone, client_name: clientName, status: 'open' }])
      .select()
      .single();
    console.log('📡 [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — resultado INSERT conversations — data:', newConv, 'error:', convError);

    if (convError) {
      console.error('❌ [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — convError:', convError);
      throw convError;
    }

    const resultado = { conversation: newConv, isNewSession: true };
    console.log('✅ [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — resultado a devolver:', resultado);
    return resultado;
  } catch (err) {
    console.error('❌ [DEBUG-SERVICE-SESSIONMANAGER] findOrCreateSession() — error:', err?.message, err?.stack);
    throw err;
  }
};
