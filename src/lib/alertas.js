import { adminFetch } from './adminAuth';
import { supabase } from './supabase';
import { setSonidoPropio } from './notifications';

// Configuración de las alertas de espera (la define el administrador en
// Configuración > Ajustes de Chat > Notificaciones).
export const ALERTAS_EVENT = 'botsito:alertas';
export const ALERTAS_DEFAULT = { intervaloMin: 5, respuestaMin: 5, sonidoNombre: null, sonidoVersion: null };

// Una consulta "En espera" (sin tomar) que ya superó el intervalo configurado.
export const esperaVencida = (conv, intervaloMin, ahora = Date.now()) =>
  intervaloMin > 0 &&
  conv.status === 'esperando' &&
  conv.sucursal_id == null &&
  ahora - new Date(conv.waiting_since || conv.created_at).getTime() >= intervaloMin * 60000;

// Una consulta tomada en la que la sucursal ya lleva demasiado sin contestar.
// "desde" sale de cargarSinRespuesta.
export const respuestaVencida = (desde, respuestaMin, ahora = Date.now()) =>
  respuestaMin > 0 && !!desde && ahora - new Date(desde).getTime() >= respuestaMin * 60000;

// Consultas tomadas en las que el cliente espera a la sucursal: id -> desde
// cuándo. Cuenta desde que la sucursal la tomó o, si ya había contestado, desde
// el primer mensaje del cliente que quedó sin respuesta (que el cliente insista
// no reinicia el reloj).
export const cargarSinRespuesta = async (ids) => {
  if (ids.length === 0) return {};

  const traerTodo = async (armar) => {
    const filas = [];
    for (let desde = 0; ; desde += 1000) {
      const { data, error } = await armar().range(desde, desde + 999);
      if (error) throw error;
      filas.push(...data);
      if (data.length < 1000) return filas;
    }
  };

  const [asignaciones, mensajes] = await Promise.all([
    traerTodo(() => supabase.from('conversation_sucursal_historial')
      .select('conversation_id, created_at')
      .in('conversation_id', ids)
      .order('created_at', { ascending: false })),
    traerTodo(() => supabase.from('messages')
      .select('conversation_id, sender_type, created_at')
      .in('conversation_id', ids)
      .in('sender_type', ['client', 'agent'])
      .not('is_auto_reminder', 'is', true)
      .order('created_at', { ascending: false }))
  ]);

  const pendientes = {};
  for (const id of ids) {
    const tomada = asignaciones.find(a => a.conversation_id === id)?.created_at;
    if (!tomada) continue;
    // Los mensajes vienen del más nuevo al más viejo: se recorre hasta la
    // última respuesta de quien la tiene ahora.
    let respondio = false;
    let primerPendiente = null;
    for (const m of mensajes) {
      if (m.conversation_id !== id) continue;
      if (new Date(m.created_at) <= new Date(tomada)) break;
      if (m.sender_type === 'agent') { respondio = true; break; }
      primerPendiente = m.created_at;
    }
    const desde = respondio ? primerPendiente : tomada;
    if (desde) pendientes[id] = desde;
  }
  return pendientes;
};

let versionCargada = null;

export const cargarAlertas = async () => {
  const res = await adminFetch('/api/alertas');
  if (!res.ok) throw new Error('No se pudo leer la configuración de alertas.');
  const config = await res.json();
  if (config.sonidoVersion !== versionCargada) {
    let audio = null;
    if (config.sonidoVersion) {
      const sonido = await adminFetch('/api/alertas/sonido');
      if (!sonido.ok) throw new Error('No se pudo descargar el sonido de alerta.');
      audio = await sonido.arrayBuffer();
    }
    await setSonidoPropio(audio);
    versionCargada = config.sonidoVersion;
  }
  return config;
};

// Convierte cualquier audio que el navegador sepa reproducir a un WAV mono de
// hasta 10 segundos y al volumen máximo, para que todas las PCs lo entiendan.
export const convertirAWav = async (file) => {
  const RATE = 32000;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  let original;
  try {
    original = await ctx.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error('El navegador no puede leer ese archivo de audio. Probá con MP3, WAV, OGG o M4A.');
  } finally {
    ctx.close().catch(() => {});
  }

  const muestras = Math.ceil(Math.min(original.duration, 10) * RATE);
  const offline = new OfflineAudioContext(1, muestras, RATE);
  const source = offline.createBufferSource();
  source.buffer = original;
  source.connect(offline.destination);
  source.start();
  const datos = (await offline.startRendering()).getChannelData(0);

  const pico = datos.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  if (!pico) throw new Error('Ese audio no tiene sonido.');

  const view = new DataView(new ArrayBuffer(44 + datos.length * 2));
  const texto = (pos, t) => [...t].forEach((c, i) => view.setUint8(pos + i, c.charCodeAt(0)));
  texto(0, 'RIFF');
  view.setUint32(4, 36 + datos.length * 2, true);
  texto(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  texto(36, 'data');
  view.setUint32(40, datos.length * 2, true);
  datos.forEach((v, i) => view.setInt16(44 + i * 2, Math.round((v / pico) * 32440), true));
  return new Blob([view], { type: 'audio/wav' });
};
