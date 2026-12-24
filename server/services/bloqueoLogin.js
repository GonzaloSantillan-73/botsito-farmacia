import { supabase } from '../supabase.js';

// Bloqueo por intentos fallidos de inicio de sesión (tabla login_bloqueos, ver
// supabase/login_bloqueos.sql). Cada 3 fallos seguidos se bloquea, y cada
// bloqueo dura el doble que el anterior; después del de 160 minutos el ciclo
// vuelve a empezar en 10. Todo vuelve a cero al entrar correctamente o tras 24
// horas sin fallos.
const INTENTOS_POR_TANDA = 3;
const MINUTOS_DE_BLOQUEO = [10, 20, 40, 80, 160];
const OLVIDO_MS = 24 * 60 * 60 * 1000;

// Copia en memoria: sólo se usa si la base no responde (o todavía no se corrió
// el SQL), para que el bloqueo funcione igual hasta el próximo reinicio.
const memoria = new Map();

// Se bloquea el par usuario + conexión: así nadie puede dejar afuera a otro
// errando su clave desde otra red, ni un error bloquea a toda una farmacia.
export const claveDeBloqueo = (username, ip) => `${String(username).trim().toLowerCase().slice(0, 100)}|${ip}`;

// IP real de quien se conecta. En Render (detrás de Cloudflare) la informa
// cf-connecting-ip; fuera de ahí ese encabezado lo podría inventar el cliente,
// así que se usa req.ip (ver 'trust proxy' en server/index.js).
export const ipDelCliente = (req) =>
  (process.env.RENDER && req.headers['cf-connecting-ip']) || req.ip || 'desconocida';

const leer = async (clave) => {
  const { data, error } = await supabase.from('login_bloqueos').select('*').eq('clave', clave).maybeSingle();
  if (error) {
    console.error('🚨 [LOGIN BLOQUEO] No se pudo leer login_bloqueos (¿falta correr supabase/login_bloqueos.sql?):', error.message);
    return memoria.get(clave) || null;
  }
  return data;
};

const guardar = async (registro) => {
  memoria.set(registro.clave, registro);
  const { error } = await supabase.from('login_bloqueos').upsert(registro);
  if (error) console.error('🚨 [LOGIN BLOQUEO] No se pudo guardar en login_bloqueos:', error.message);
};

const borrar = async (clave) => {
  memoria.delete(clave);
  const { error } = await supabase.from('login_bloqueos').delete().eq('clave', clave);
  if (error) console.error('🚨 [LOGIN BLOQUEO] No se pudo borrar de login_bloqueos:', error.message);
};

// Los intentos de una misma clave se atienden de a uno: sin esto, muchos
// pedidos simultáneos pasarían el control antes de que se anote el primer fallo.
const colas = new Map();
export const enOrden = (clave, tarea) => {
  const turno = (colas.get(clave) || Promise.resolve()).then(tarea);
  const fin = turno.catch(() => {}).then(() => {
    if (colas.get(clave) === fin) colas.delete(clave);
  });
  colas.set(clave, fin);
  return turno;
};

// Milisegundos que faltan para poder intentar de nuevo (0 = no está bloqueado).
export const tiempoRestante = async (clave) => {
  const registro = await leer(clave);
  if (!registro?.bloqueado_hasta) return 0;
  return Math.max(0, Date.parse(registro.bloqueado_hasta) - Date.now());
};

// Anota un intento fallido. Devuelve los milisegundos de bloqueo si este fallo
// completó una tanda, o 0 si todavía quedan intentos.
export const registrarFallo = async (clave) => {
  const ahora = Date.now();
  let registro = await leer(clave);
  if (!registro || ahora - Date.parse(registro.ultimo_fallo) >= OLVIDO_MS) {
    registro = { clave, fallos: 0, bloqueos: 0, bloqueado_hasta: null };
  }

  let fallos = registro.fallos + 1;
  let { bloqueos, bloqueado_hasta } = registro;
  let espera = 0;
  if (fallos >= INTENTOS_POR_TANDA) {
    espera = MINUTOS_DE_BLOQUEO[bloqueos % MINUTOS_DE_BLOQUEO.length] * 60 * 1000;
    bloqueado_hasta = new Date(ahora + espera).toISOString();
    bloqueos += 1;
    fallos = 0;
  }

  await guardar({ clave, fallos, bloqueos, bloqueado_hasta, ultimo_fallo: new Date(ahora).toISOString() });
  return espera;
};

// Login correcto: se olvida todo lo acumulado.
export const limpiarFallos = async (clave) => {
  if (await leer(clave)) await borrar(clave);
};
