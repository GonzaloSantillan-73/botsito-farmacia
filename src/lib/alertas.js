import { adminFetch } from './adminAuth';
import { setSonidoPropio } from './notifications';

// Configuración de las alertas de espera (la define el administrador en
// Configuración > Ajustes de Chat > Notificaciones).
export const ALERTAS_EVENT = 'botsito:alertas';
export const ALERTAS_DEFAULT = { intervaloMin: 5, sonidoNombre: null, sonidoVersion: null };

// Una consulta "En espera" (sin tomar) que ya superó el intervalo configurado.
export const esperaVencida = (conv, intervaloMin, ahora = Date.now()) =>
  intervaloMin > 0 &&
  conv.status === 'esperando' &&
  conv.sucursal_id == null &&
  ahora - new Date(conv.waiting_since || conv.created_at).getTime() >= intervaloMin * 60000;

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
