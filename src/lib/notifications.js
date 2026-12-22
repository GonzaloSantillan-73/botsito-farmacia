import { isAdminRole } from './adminAuth';

const STORAGE_KEY = 'botsito_notification_prefs';
const DEFAULT_PREFS = { sound: true, desktop: false };

export const getNotificationPrefs = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const result = { ...DEFAULT_PREFS };
      return result;
    }
    const result = { ...DEFAULT_PREFS, ...JSON.parse(raw) };
    return result;
  } catch (err) {
    console.error('❌ [DEBUG-LIB-NOTIFICATIONS] getNotificationPrefs() — error:', err);
    const result = { ...DEFAULT_PREFS };
    return result;
  }
};

export const setNotificationPrefs = (prefs) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch (err) {
    console.error('❌ [DEBUG-LIB-NOTIFICATIONS] No se pudieron guardar las preferencias de notificaciones:', err);
  }
};

// Pide permiso del navegador para notificaciones de escritorio. Debe llamarse
// desde un gesto del usuario (ej. tocar el interruptor), no automáticamente.
export const requestDesktopPermission = async () => {
  if (!('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  if (Notification.permission === 'denied') {
    return 'denied';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch (err) {
    console.error('❌ [DEBUG-LIB-NOTIFICATIONS] requestDesktopPermission() — error:', err);
    return 'denied';
  }
};

export const showDesktopNotification = (title, body, silent = false) => {
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return;
  }
  try {
    // Si suena la alerta del CRM, el aviso de Windows va sin su propio sonido
    // para que no se escuchen dos.
    new Notification(title, { body, icon: '/favicon.svg', silent });
  } catch (err) {
    console.error('❌ [DEBUG-LIB-NOTIFICATIONS] No se pudo mostrar la notificación de escritorio:', err);
  }
};

// Un solo AudioContext para toda la pestaña: el navegador lo deja mudo hasta
// que el usuario hace clic o toca una tecla, así que se activa con el primero.
let audioCtx = null;
const getAudioCtx = () => {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!audioCtx && AudioCtx) audioCtx = new AudioCtx();
  return audioCtx;
};
const activarAudio = () => {
  const ctx = getAudioCtx();
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
};
window.addEventListener('pointerdown', activarAudio, true);
window.addEventListener('keydown', activarAudio, true);

// Sonido propio cargado por el administrador (null = el de fábrica).
let sonidoPropio = null;
export const setSonidoPropio = async (arrayBuffer) => {
  const ctx = getAudioCtx();
  sonidoPropio = arrayBuffer && ctx ? await ctx.decodeAudioData(arrayBuffer) : null;
};

// Sonido de fábrica: ding de dos tonos, fuerte, repetido tres veces.
const tocarDing = (ctx) => {
  const playTone = (freq, start, duration) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + start;
    osc.type = 'square';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(1.0, t + 0.01);
    gain.gain.setValueAtTime(1.0, t + duration * 0.75);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  };
  [0, 0.5, 1].forEach((t) => {
    playTone(880, t, 0.15);
    playTone(1108, t + 0.16, 0.2);
  });
  return 1.4;
};

// Para no encimar el sonido consigo mismo si entran varios avisos juntos.
let sonandoHasta = 0;

export const playAlertSound = async () => {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    if (ctx.state !== 'running') {
      // Sin un clic previo resume() no resuelve: se descarta este aviso en vez
      // de dejarlo encolado para que suene después, a destiempo.
      await Promise.race([ctx.resume(), new Promise((ok) => setTimeout(ok, 300))]);
      if (ctx.state !== 'running') return;
    }
    if (ctx.currentTime < sonandoHasta) return;

    let duracion;
    if (sonidoPropio) {
      const source = ctx.createBufferSource();
      source.buffer = sonidoPropio;
      source.connect(ctx.destination);
      source.start();
      duracion = sonidoPropio.duration;
    } else {
      duracion = tocarDing(ctx);
    }
    sonandoHasta = ctx.currentTime + duracion;
  } catch (err) {
    console.error('❌ [DEBUG-LIB-NOTIFICATIONS] No se pudo reproducir el sonido de notificación:', err);
  }
};

// Punto de entrada único: lee las preferencias guardadas y dispara lo que
// corresponda. Se usa desde el listener de Realtime en App.jsx.
//
// Ninguna alerta operativa (sonido ni notificación de escritorio) se puede
// silenciar para una cuenta de sucursal: sólo el admin puede mutear las
// suyas desde NotificationsPanel.jsx. Es a propósito, porque las dos
// preferencias viven en un único localStorage por NAVEGADOR (no por cuenta,
// ver STORAGE_KEY arriba) — si un admin y una sucursal comparten equipo, un
// mute del admin no debe dejar sordo/mudo al staff en ese mismo browser. La
// notificación de escritorio igual depende del permiso del navegador
// (ver showDesktopNotification): si nunca se concedió, no hay forma de
// forzarla desde acá.
// Cada mensaje del cliente avisa siempre. Los avisos del chat en sí (chat
// nuevo, pase a "En espera") llegan junto con un mensaje, así que se omiten si
// ese chat ya avisó dentro de este lapso, para que no suene dos veces.
const PAUSA_POR_CHAT_MS = 15000;
const ultimoAvisoPorChat = new Map();

export const notifyNewEvent = ({ title, body, conversationId, esMensaje = false }) => {
  if (conversationId) {
    const ahora = Date.now();
    if (!esMensaje && ahora - (ultimoAvisoPorChat.get(conversationId) || 0) < PAUSA_POR_CHAT_MS) return;
    ultimoAvisoPorChat.set(conversationId, ahora);
  }
  const prefs = getNotificationPrefs();
  const esAdmin = isAdminRole();
  const suena = prefs.sound || !esAdmin;
  if (suena) playAlertSound();
  // Con el audio todavía bloqueado por el navegador, queda el sonido de Windows.
  if (prefs.desktop || !esAdmin) showDesktopNotification(title, body, suena && audioCtx?.state === 'running');
};
