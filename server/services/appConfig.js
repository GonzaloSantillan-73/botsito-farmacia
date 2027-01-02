import { supabase } from '../supabase.js';

const SESSION_TIMEOUT_KEY = 'session_timeout_ms';
const DEFAULT_SESSION_TIMEOUT_MS = 60 * 60 * 1000; // 1 hora, fallback si no hay config guardada

export const MIN_SESSION_TIMEOUT_MS = 60 * 1000; // 1 minuto
export const MAX_SESSION_TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24 horas

export const getSessionTimeoutMs = async () => {
  console.log('🔍 [DEBUG-SERVICE-APPCONFIG] getSessionTimeoutMs() — sin parámetros');

  console.log('📡 [DEBUG-SERVICE-APPCONFIG] Query Supabase → tabla: app_settings, operación: select, filtro: key =', SESSION_TIMEOUT_KEY);
  const { data, error } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', SESSION_TIMEOUT_KEY)
    .maybeSingle();
  console.log('📡 [DEBUG-SERVICE-APPCONFIG] Resultado query app_settings (select session_timeout_ms) — data:', data, 'error:', error);

  if (error) {
    console.error('❌ [DEBUG-SERVICE-APPCONFIG] getSessionTimeoutMs() — error leyendo session_timeout_ms, se usa el default:', error);
    console.error('[APP CONFIG] Error leyendo session_timeout_ms, se usa el default:', error);
    console.log('✅ [DEBUG-SERVICE-APPCONFIG] getSessionTimeoutMs() — valor de retorno (default por error):', DEFAULT_SESSION_TIMEOUT_MS);
    return DEFAULT_SESSION_TIMEOUT_MS;
  }

  const ms = Number(data?.value);
  const resultado = Number.isFinite(ms) && ms > 0 ? ms : DEFAULT_SESSION_TIMEOUT_MS;
  console.log('✅ [DEBUG-SERVICE-APPCONFIG] getSessionTimeoutMs() — valor de retorno:', resultado);
  return resultado;
};

export const setSessionTimeoutMs = async (ms) => {
  console.log('🔍 [DEBUG-SERVICE-APPCONFIG] setSessionTimeoutMs() — parámetros recibidos:', { ms });

  if (!Number.isFinite(ms) || ms < MIN_SESSION_TIMEOUT_MS || ms > MAX_SESSION_TIMEOUT_MS) {
    console.error('❌ [DEBUG-SERVICE-APPCONFIG] setSessionTimeoutMs() — valor fuera de rango:', ms);
    throw new Error(`El tiempo de expiración debe estar entre ${MIN_SESSION_TIMEOUT_MS / 60000} y ${MAX_SESSION_TIMEOUT_MS / 60000} minutos.`);
  }

  console.log('📡 [DEBUG-SERVICE-APPCONFIG] Query Supabase → tabla: app_settings, operación: upsert, valores:', { key: SESSION_TIMEOUT_KEY, value: ms });
  const { error } = await supabase
    .from('app_settings')
    .upsert({ key: SESSION_TIMEOUT_KEY, value: ms, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  console.log('📡 [DEBUG-SERVICE-APPCONFIG] Resultado query app_settings (upsert session_timeout_ms) — error:', error);

  if (error) {
    console.error('❌ [DEBUG-SERVICE-APPCONFIG] setSessionTimeoutMs() — error guardando session_timeout_ms:', error);
    throw error;
  }
  console.log('✅ [DEBUG-SERVICE-APPCONFIG] setSessionTimeoutMs() — completado sin valor de retorno (undefined)');
};

const SESSION_PREWARNING_KEY = 'session_prewarning_ms';
const DEFAULT_SESSION_PREWARNING_MS = 0; // 0 = deshabilitado (no se manda ningún aviso previo)

// Cuánto tiempo antes del cierre por inactividad se manda el aviso
// preventivo "¿Seguís ahí?" (ver sessionExpiryChecker.js). 0 lo deshabilita.
export const getSessionPrewarningMs = async () => {
  console.log('🔍 [DEBUG-SERVICE-APPCONFIG] getSessionPrewarningMs() — sin parámetros');

  console.log('📡 [DEBUG-SERVICE-APPCONFIG] Query Supabase → tabla: app_settings, operación: select, filtro: key =', SESSION_PREWARNING_KEY);
  const { data, error } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', SESSION_PREWARNING_KEY)
    .maybeSingle();
  console.log('📡 [DEBUG-SERVICE-APPCONFIG] Resultado query app_settings (select session_prewarning_ms) — data:', data, 'error:', error);

  if (error) {
    console.error('❌ [DEBUG-SERVICE-APPCONFIG] getSessionPrewarningMs() — error leyendo session_prewarning_ms, se usa el default:', error);
    console.error('[APP CONFIG] Error leyendo session_prewarning_ms, se usa el default:', error);
    console.log('✅ [DEBUG-SERVICE-APPCONFIG] getSessionPrewarningMs() — valor de retorno (default por error):', DEFAULT_SESSION_PREWARNING_MS);
    return DEFAULT_SESSION_PREWARNING_MS;
  }

  const ms = Number(data?.value);
  const resultado = Number.isFinite(ms) && ms >= 0 ? ms : DEFAULT_SESSION_PREWARNING_MS;
  console.log('✅ [DEBUG-SERVICE-APPCONFIG] getSessionPrewarningMs() — valor de retorno:', resultado);
  return resultado;
};

export const setSessionPrewarningMs = async (ms) => {
  console.log('🔍 [DEBUG-SERVICE-APPCONFIG] setSessionPrewarningMs() — parámetros recibidos:', { ms });

  if (!Number.isFinite(ms) || ms < 0) {
    console.error('❌ [DEBUG-SERVICE-APPCONFIG] setSessionPrewarningMs() — valor inválido:', ms);
    throw new Error('El aviso previo debe ser 0 (deshabilitado) o un número de milisegundos mayor a 0.');
  }

  if (ms > 0) {
    const sessionTimeoutMs = await getSessionTimeoutMs();
    if (ms >= sessionTimeoutMs) {
      console.error('❌ [DEBUG-SERVICE-APPCONFIG] setSessionPrewarningMs() — el aviso previo debe ser menor al tiempo total:', { ms, sessionTimeoutMs });
      throw new Error('El aviso previo debe ser menor al tiempo total de inactividad configurado.');
    }
  }

  console.log('📡 [DEBUG-SERVICE-APPCONFIG] Query Supabase → tabla: app_settings, operación: upsert, valores:', { key: SESSION_PREWARNING_KEY, value: ms });
  const { error } = await supabase
    .from('app_settings')
    .upsert({ key: SESSION_PREWARNING_KEY, value: ms, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  console.log('📡 [DEBUG-SERVICE-APPCONFIG] Resultado query app_settings (upsert session_prewarning_ms) — error:', error);

  if (error) {
    console.error('❌ [DEBUG-SERVICE-APPCONFIG] setSessionPrewarningMs() — error guardando session_prewarning_ms:', error);
    throw error;
  }
  console.log('✅ [DEBUG-SERVICE-APPCONFIG] setSessionPrewarningMs() — completado sin valor de retorno (undefined)');
};

// Cierre automático cuando el que espera es el cliente (pidió un asesor y la
// farmacia no le respondió: en espera, tomada sin respuesta, o la sucursal
// dejó de contestar). Se cuenta desde el último mensaje del cliente, y el
// máximo es 23 h porque Meta sólo deja escribirle dentro de las 24 h
// siguientes a ese mensaje (la encuesta de cierre tiene que salir antes).
const ESPERA_RESPUESTA_KEY = 'espera_respuesta_ms';
const DEFAULT_ESPERA_RESPUESTA_MS = 12 * 60 * 60 * 1000;
export const MIN_ESPERA_RESPUESTA_MS = 60 * 1000; // 1 minuto (útil para probar)
export const MAX_ESPERA_RESPUESTA_MS = 23 * 60 * 60 * 1000; // 23 horas

export const getEsperaRespuestaMs = async () => {
  const { data, error } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', ESPERA_RESPUESTA_KEY)
    .maybeSingle();

  if (error) {
    console.error('❌ [DEBUG-SERVICE-APPCONFIG] getEsperaRespuestaMs() — error leyendo espera_respuesta_ms, se usa el default:', error);
    return DEFAULT_ESPERA_RESPUESTA_MS;
  }

  const ms = Number(data?.value);
  return Number.isFinite(ms) && ms >= MIN_ESPERA_RESPUESTA_MS && ms <= MAX_ESPERA_RESPUESTA_MS ? ms : DEFAULT_ESPERA_RESPUESTA_MS;
};

export const setEsperaRespuestaMs = async (ms) => {
  if (!Number.isFinite(ms) || ms < MIN_ESPERA_RESPUESTA_MS || ms > MAX_ESPERA_RESPUESTA_MS) {
    console.error('❌ [DEBUG-SERVICE-APPCONFIG] setEsperaRespuestaMs() — valor fuera de rango:', ms);
    throw new Error(`El cierre por falta de respuesta debe estar entre ${MIN_ESPERA_RESPUESTA_MS / 60000} minuto y ${MAX_ESPERA_RESPUESTA_MS / 3600000} horas.`);
  }

  const { error } = await supabase
    .from('app_settings')
    .upsert({ key: ESPERA_RESPUESTA_KEY, value: ms, updated_at: new Date().toISOString() }, { onConflict: 'key' });

  if (error) {
    console.error('❌ [DEBUG-SERVICE-APPCONFIG] setEsperaRespuestaMs() — error guardando espera_respuesta_ms:', error);
    throw error;
  }
};

// Número de prueba: un teléfono (el del administrador) que usa sus propios
// tiempos de cierre, más cortos, para poder probar el bot sin bajar los
// tiempos de todos los clientes reales. Se guarda como un solo objeto JSON:
// { activo, telefono, sessionTimeoutMs, sessionPrewarningMs, esperaRespuestaMs }.
const MODO_PRUEBA_KEY = 'modo_prueba';
const MODO_PRUEBA_DEFAULT = {
  activo: false,
  telefono: '',
  sessionTimeoutMs: 2 * 60 * 1000,
  sessionPrewarningMs: 60 * 1000,
  esperaRespuestaMs: 3 * 60 * 1000
};

// Últimos 10 dígitos: el mismo número llega como 549..., 54... o con
// espacios/guiones según de dónde venga (mismo criterio que findOrCreateSession).
const ultimos10Digitos = (telefono) => String(telefono || '').replace(/\D/g, '').slice(-10);

export const getModoPrueba = async () => {
  const { data, error } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', MODO_PRUEBA_KEY)
    .maybeSingle();
  if (error) {
    console.error('❌ [DEBUG-SERVICE-APPCONFIG] getModoPrueba() — error leyendo modo_prueba, queda desactivado:', error);
    return { ...MODO_PRUEBA_DEFAULT };
  }
  return { ...MODO_PRUEBA_DEFAULT, ...(data?.value && typeof data.value === 'object' ? data.value : {}) };
};

// Función que dice si un teléfono es el número de prueba. Las métricas lo dejan
// afuera aunque el modo prueba esté apagado: si hay un número cargado, es el
// del administrador.
export const filtroNumeroDePrueba = async () => {
  const telPrueba = ultimos10Digitos((await getModoPrueba())?.telefono);
  return (telefono) => telPrueba.length === 10 && ultimos10Digitos(telefono) === telPrueba;
};

export const setModoPrueba = async (cfg) => {
  const modo = {
    activo: !!cfg?.activo,
    telefono: String(cfg?.telefono || '').trim(),
    sessionTimeoutMs: Number(cfg?.sessionTimeoutMs),
    sessionPrewarningMs: Number(cfg?.sessionPrewarningMs) || 0,
    esperaRespuestaMs: Number(cfg?.esperaRespuestaMs)
  };
  if (modo.activo && ultimos10Digitos(modo.telefono).length < 10) {
    throw new Error('Ingresá el número de prueba completo, con código de área (por ejemplo: 3834123456).');
  }
  if (!Number.isFinite(modo.sessionTimeoutMs) || modo.sessionTimeoutMs < MIN_SESSION_TIMEOUT_MS || modo.sessionTimeoutMs > MAX_SESSION_TIMEOUT_MS) {
    throw new Error(`El tiempo de inactividad de prueba debe estar entre ${MIN_SESSION_TIMEOUT_MS / 60000} y ${MAX_SESSION_TIMEOUT_MS / 60000} minutos.`);
  }
  if (modo.sessionPrewarningMs < 0 || (modo.sessionPrewarningMs > 0 && modo.sessionPrewarningMs >= modo.sessionTimeoutMs)) {
    throw new Error('El aviso "¿Seguís ahí?" de prueba debe ser menor al tiempo de inactividad de prueba.');
  }
  if (!Number.isFinite(modo.esperaRespuestaMs) || modo.esperaRespuestaMs < MIN_ESPERA_RESPUESTA_MS || modo.esperaRespuestaMs > MAX_ESPERA_RESPUESTA_MS) {
    throw new Error('El cierre por falta de respuesta de prueba debe ser de 1 minuto a 23 horas.');
  }

  const { error } = await supabase
    .from('app_settings')
    .upsert({ key: MODO_PRUEBA_KEY, value: modo, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) {
    console.error('❌ [DEBUG-SERVICE-APPCONFIG] setModoPrueba() — error guardando modo_prueba:', error);
    throw error;
  }
  return modo;
};

// Tiempos de cierre que corresponden a un teléfono: los del número de prueba
// si está activo y coincide, o los generales.
export const tiemposDeCierrePara = (telefono, generales, modoPrueba) => {
  const esPrueba = !!modoPrueba?.activo
    && ultimos10Digitos(modoPrueba.telefono).length === 10
    && ultimos10Digitos(modoPrueba.telefono) === ultimos10Digitos(telefono);
  if (!esPrueba) return generales;
  return {
    sessionTimeoutMs: modoPrueba.sessionTimeoutMs,
    sessionPrewarningMs: modoPrueba.sessionPrewarningMs,
    esperaRespuestaMs: modoPrueba.esperaRespuestaMs
  };
};

// ---- Saludo del bot ----------------------------------------------------------
// Mensaje que manda el bot apenas un cliente arranca una consulta nueva (ver
// procesarMensajeBot en bot.js). Desde la consulta número `desdeConsulta` se
// usa el saludo de regreso: con {nombre} si el cliente ya tiene nombre
// registrado, o la versión sin nombre si todavía no lo dio (ej. una sucursal
// tomó el chat antes de que el bot se lo pidiera).
const SALUDO_KEY = 'saludo_bot';
export const SALUDO_DEFAULT = {
  activo: true,
  normal: '¡Buenas! 🙌 Gracias por comunicarte con *Mi Farma*.',
  regresoConNombre: '¡Qué bueno verte de nuevo, {nombre}! 👋',
  regresoSinNombre: '¡Qué bueno verte de nuevo por acá! 👋',
  desdeConsulta: 3
};

export const getSaludo = async () => {
  const { data, error } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', SALUDO_KEY)
    .maybeSingle();
  if (error) {
    console.error('❌ [DEBUG-SERVICE-APPCONFIG] getSaludo() — error leyendo saludo_bot, se usa el default:', error);
    return { ...SALUDO_DEFAULT };
  }
  return { ...SALUDO_DEFAULT, ...(data?.value && typeof data.value === 'object' ? data.value : {}) };
};

export const setSaludo = async (cfg) => {
  const saludo = {
    activo: !!cfg?.activo,
    normal: String(cfg?.normal || '').trim(),
    regresoConNombre: String(cfg?.regresoConNombre || '').trim(),
    regresoSinNombre: String(cfg?.regresoSinNombre || '').trim(),
    desdeConsulta: Math.round(Number(cfg?.desdeConsulta))
  };
  if (saludo.activo && (!saludo.normal || !saludo.regresoConNombre || !saludo.regresoSinNombre)) {
    throw new Error('Completá los tres saludos (o desactivá el saludo).');
  }
  if (!Number.isFinite(saludo.desdeConsulta) || saludo.desdeConsulta < 2 || saludo.desdeConsulta > 100) {
    throw new Error('El saludo de regreso tiene que empezar entre la consulta 2 y la 100.');
  }
  const { error } = await supabase
    .from('app_settings')
    .upsert({ key: SALUDO_KEY, value: saludo, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) {
    console.error('❌ [DEBUG-SERVICE-APPCONFIG] setSaludo() — error guardando saludo_bot:', error);
    throw error;
  }
  return saludo;
};

// ---- Alertas de espera -------------------------------------------------------
// Cada cuántos minutos se repite el sonido mientras haya una consulta "En
// espera" sin tomar; a partir de ese tiempo su tarjeta además se pone rojiza
// (ver src/lib/alertas.js). 0 desactiva las dos cosas. respuestaMin es lo mismo
// para las consultas ya tomadas en las que la sucursal no contesta. El sonido propio se
// guarda aparte, ya convertido a WAV por el panel, para no traerlo entero
// cada vez que se consulta la configuración.
const ALERTAS_KEY = 'alertas_espera';
const SONIDO_KEY = 'alertas_sonido';
const DEFAULT_INTERVALO_MIN = 5;
const DEFAULT_RESPUESTA_MIN = 5;
export const MAX_INTERVALO_MIN = 120;
export const MAX_SONIDO_BYTES = 1024 * 1024;

const guardarAjuste = async (key, value) => {
  const { error } = await supabase
    .from('app_settings')
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw error;
};

export const getAlertas = async () => {
  const [config, sonido] = await Promise.all([
    supabase.from('app_settings').select('value').eq('key', ALERTAS_KEY).maybeSingle(),
    supabase.from('app_settings').select('nombre:value->>nombre, version:value->>version').eq('key', SONIDO_KEY).maybeSingle()
  ]);
  if (config.error) throw config.error;
  if (sonido.error) throw sonido.error;
  const { intervaloMin, respuestaMin } = config.data?.value || {};
  return {
    intervaloMin: Number.isInteger(intervaloMin) ? intervaloMin : DEFAULT_INTERVALO_MIN,
    respuestaMin: Number.isInteger(respuestaMin) ? respuestaMin : DEFAULT_RESPUESTA_MIN,
    sonidoNombre: sonido.data?.nombre || null,
    sonidoVersion: sonido.data?.version || null
  };
};

// Cambia sólo los tiempos que vengan; el otro queda como estaba.
export const setTiemposAlertas = async ({ intervaloMin, respuestaMin }) => {
  const actual = await getAlertas();
  const tiempos = {
    intervaloMin: intervaloMin === undefined ? actual.intervaloMin : intervaloMin,
    respuestaMin: respuestaMin === undefined ? actual.respuestaMin : respuestaMin
  };
  if (Object.values(tiempos).some(min => !Number.isInteger(min) || min < 0 || min > MAX_INTERVALO_MIN)) {
    throw new Error(`El tiempo tiene que ser un número entero de 0 a ${MAX_INTERVALO_MIN} minutos.`);
  }
  await guardarAjuste(ALERTAS_KEY, tiempos);
};

// ---- Devolución automática a "En espera" --------------------------------------
// demoraMin: cuánto puede tardar la sucursal en contestarle al cliente antes de
// que la consulta vuelva a la cola (0 desactiva). cierreActivo: devolver lo que
// quedó tomado al cerrar la sucursal; cierreMargenMin minutos 'antes' o
// 'despues' del cierre según cierreMomento (ver devolucionAutomatica.js).
const DEVOLUCION_KEY = 'devolucion_auto';
const DEVOLUCION_DEFAULT = { demoraMin: 60, cierreActivo: true, cierreMargenMin: 15, cierreMomento: 'despues' };
export const MAX_DEMORA_MIN = 720;
export const MAX_MARGEN_CIERRE_MIN = 240;

export const getDevolucionAuto = async () => {
  const { data, error } = await supabase.from('app_settings').select('value').eq('key', DEVOLUCION_KEY).maybeSingle();
  if (error) throw error;
  return { ...DEVOLUCION_DEFAULT, ...data?.value };
};

export const setDevolucionAuto = async ({ demoraMin, cierreActivo, cierreMargenMin, cierreMomento = 'despues' }) => {
  const valido = (min, max) => Number.isInteger(min) && min >= 0 && min <= max;
  if (!valido(demoraMin, MAX_DEMORA_MIN)) {
    throw new Error(`La demora tiene que ser un número entero de 0 a ${MAX_DEMORA_MIN} minutos.`);
  }
  if (!valido(cierreMargenMin, MAX_MARGEN_CIERRE_MIN)) {
    throw new Error(`El tiempo respecto del cierre tiene que ser de 0 a ${MAX_MARGEN_CIERRE_MIN / 60} horas.`);
  }
  if (!['antes', 'despues'].includes(cierreMomento)) {
    throw new Error('Elegí si es antes o después del cierre.');
  }
  await guardarAjuste(DEVOLUCION_KEY, { demoraMin, cierreActivo: !!cierreActivo, cierreMargenMin, cierreMomento });
};

export const getSonidoAlerta = async () => {
  const { data, error } = await supabase.from('app_settings').select('value').eq('key', SONIDO_KEY).maybeSingle();
  if (error) throw error;
  return data?.value?.data ? Buffer.from(data.value.data, 'base64') : null;
};

export const setSonidoAlerta = async (wav, nombre) => {
  const esWav = Buffer.isBuffer(wav) && wav.length > 44
    && wav.toString('ascii', 0, 4) === 'RIFF' && wav.toString('ascii', 8, 12) === 'WAVE';
  if (!esWav || wav.length > MAX_SONIDO_BYTES) throw new Error('El sonido no es válido o es demasiado pesado.');
  await guardarAjuste(SONIDO_KEY, {
    nombre: String(nombre || 'Sonido propio').slice(0, 120),
    version: String(Date.now()),
    data: wav.toString('base64')
  });
};

export const borrarSonidoAlerta = async () => {
  const { error } = await supabase.from('app_settings').delete().eq('key', SONIDO_KEY);
  if (error) throw error;
};
