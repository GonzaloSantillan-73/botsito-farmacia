import React, { useState, useEffect, useRef } from 'react';
import { WifiOff } from 'lucide-react';
import { supabase, setSupabaseToken } from './lib/supabase';
import { notifyNewEvent } from './lib/notifications';
import { setAppBadgeCount } from './lib/appBadge';
import { withClientNames, withSucursalesHistorial } from './lib/clientUtils';

// Components
import Sidebar, { ESTADOS_HISTORIAL } from './components/Sidebar';
import ChatArea from './components/ChatArea';
import ValidationPanel from './components/ValidationPanel';
import ImageModal from './components/ImageModal';
import ClientDirectory from './components/ClientDirectory';
import LoginModal from './components/LoginModal';
import DialogHost from './components/DialogHost';
import { confirmDialog, alertDialog } from './lib/dialogService';
import { getAdminToken, clearAdminSession, isAdminRole, getStaffSucursalId, getStaffSucursalNombre, adminFetch, getTheme, applyTheme, SESSION_EXPIRED_EVENT, getTokenExpiration } from './lib/adminAuth';
import { recortarNombre } from './lib/recortarNombre';
import { useBandejaSalida, MAX_CAPTION_WHATSAPP } from './lib/useBandejaSalida';
import { MODO_PRUEBA_EVENT } from './components/ModoPruebaPanel';
import { ALERTAS_DEFAULT, ALERTAS_EVENT, cargarAlertas, esperaVencida, respuestaVencida, cargarSinRespuesta } from './lib/alertas';

function App() {
  const [adminToken, setAdminToken] = useState(() => getAdminToken());

  // Re-aplica la clase "dark" al recargar la página: applyTheme() sólo la
  // prende en el login/toggle, y esa clase en <html> no sobrevive un F5 por
  // sí sola (localStorage sí). Sin esto, la cuenta arrancaría siempre en
  // claro hasta volver a tocar el toggle.
  useEffect(() => {
    applyTheme(getTheme());
  }, []);

  // Sesión vencida/token inválido (ver adminFetch en lib/adminAuth.js: ya
  // limpió el localStorage al detectar el 401, esto sólo saca el estado en
  // memoria para que la app vuelva a mostrar el login sin necesidad de F5).
  useEffect(() => {
    const onSessionExpired = () => { setAdminToken(null); };
    window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
  }, []);

  // Pase de Supabase de esta sesión (ver src/lib/supabase.js). Se pide de
  // nuevo cada vez que hay sesión (login o F5) y recién con eso se muestra el
  // panel y se abre el Realtime: con las tablas cerradas a usuarios anónimos,
  // consultar antes de tenerlo devolvería todo vacío. Si el pedido falla por
  // algo que no sea sesión vencida, se sigue con el pase guardado (si hay).
  const [supabaseListo, setSupabaseListo] = useState(false);
  useEffect(() => {
    if (!adminToken) {
      setSupabaseListo(false);
      return;
    }
    let cancelado = false;
    adminFetch('/api/admin/supabase-token')
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!cancelado && data) setSupabaseToken(data.supabaseToken ?? null);
      })
      .catch(err => console.error('❌ [DEBUG-COMPONENT-App] Error obteniendo el pase de Supabase:', err))
      .finally(() => {
        if (!cancelado) setSupabaseListo(true);
      });
    return () => { cancelado = true; };
  }, [adminToken]);

  // El pase de Supabase vence junto con la sesión del panel. Al vencer, el
  // Realtime se corta sin avisar, así que se cierra la sesión en ese momento
  // (antes se cerraba recién en el próximo pedido al backend). Se relee el
  // token en cada chequeo porque cambiar las credenciales lo reemite con un
  // vencimiento nuevo sin pasar por este estado.
  useEffect(() => {
    if (!adminToken) return;
    let timer;
    const revisarVencimiento = () => {
      const exp = getTokenExpiration(getAdminToken());
      if (!exp) return;
      const restanteMs = exp * 1000 - Date.now();
      if (restanteMs <= 0) {
        clearAdminSession();
        window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
        return;
      }
      timer = setTimeout(revisarVencimiento, Math.min(restanteMs, 60 * 60 * 1000));
    };
    revisarVencimiento();
    return () => clearTimeout(timer);
  }, [adminToken]);

  // Estado de red: cuando se pierde la conexión, se corta la suscripción de
  // Realtime (ver más abajo) para que el navegador no quede reintentando
  // reconectar el WebSocket en bucle contra una red caída, y se pausan los
  // re-fetch manuales de mensajes/receta/conversaciones (ver fetchMessages,
  // fetchPrescription y fetchConversations). Al volver "online" se resuscribe
  // y se dispara UNA sola resincronización, no un polling continuo.
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  useEffect(() => {
    const handleOnline = () => { setIsOnline(true); };
    const handleOffline = () => { setIsOnline(false); };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Un empleado solo ve conversaciones de su propia sucursal, más las que
  // todavía no tienen sucursal asignada (para poder "tomarlas"). El admin ve
  // todo sin restricción. Se recalcula en cada render (lectura de
  // localStorage, no hooks) para reflejar el login recién hecho.
  const soyStaff = !isAdminRole();
  const miSucursalId = getStaffSucursalId();

  // El canal de Realtime se suscribe una sola vez (deps [] más abajo), así
  // que su callback capturaría soyStaff/miSucursalId del momento del primer
  // render (antes del login, donde localStorage todavía no tenía sesión).
  // Leemos siempre desde este ref -sincronizado cada vez que el login cambia-
  // para evitar ese closure obsoleto.
  const ambitoRef = useRef({ soyStaff, miSucursalId });
  useEffect(() => {
    ambitoRef.current = { soyStaff, miSucursalId };
  }, [adminToken]);

  const perteneceAMiAmbito = (conv) => {
    const { soyStaff: soy, miSucursalId: mi } = ambitoRef.current;
    const resultado = !soy || !conv.sucursal_id || conv.sucursal_id === mi;
    return resultado;
  };

  const [activeTab, setActiveTab] = useState('atendiendo');

  const [conversations, setConversations] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  // Directorio de clientes: independiente de activeTab, para que Entrantes/
  // Atendiendo/Derivados se sigan viendo mientras se muestra el directorio.
  const [showClientDirectory, setShowClientDirectory] = useState(false);
  // Cómo estaba el Directorio cuando el operador abrió un chat desde ahí
  // (pestaña Historial o ficha de un cliente, fechas, filtros y posición de la
  // lista). Si vuelve atrás desde ese chat, el Directorio se reabre igual.
  // null = el chat no se abrió desde el Directorio.
  const [retornoDirectorio, setRetornoDirectorio] = useState(null);
  // Copia "al día" para leerla desde el canal de Realtime (ver salirDeConversacionEliminada).
  const retornoDirectorioRef = useRef(null);
  useEffect(() => { retornoDirectorioRef.current = retornoDirectorio; }, [retornoDirectorio]);

  // Cuando se elimina la conversación que está abierta: si se había abierto
  // desde el Directorio, se vuelve ahí (que se recarga solo, ya sin la
  // consulta eliminada) en vez de quedar en la pantalla vacía de
  // "Seleccioná una conversación".
  const salirDeConversacionEliminada = () => {
    setActiveConversation(null);
    if (retornoDirectorioRef.current) setShowClientDirectory(true);
  };
  
  const [messages, setMessages] = useState([]);
  const [messageInput, setMessageInput] = useState('');

  // Borrador por chat (como WhatsApp): al salir de un chat (Esc, otro chat,
  // Directorio) lo escrito y no enviado queda guardado en ese chat y se
  // restaura al volver; no se pasa al chat siguiente. Vive en memoria: se
  // pierde al recargar la página.
  const [borradores, setBorradores] = useState({});
  const borradoresRef = useRef({});
  borradoresRef.current = borradores;
  const convIdPrevRef = useRef(null);
  const messageInputRef = useRef('');
  messageInputRef.current = messageInput;
  useEffect(() => {
    const previo = convIdPrevRef.current;
    const nuevo = activeConversation?.id ?? null;
    if (previo === nuevo) return;
    if (previo) {
      const texto = messageInputRef.current;
      setBorradores(prev => {
        const sig = { ...prev };
        if (texto.trim()) sig[previo] = texto; else delete sig[previo];
        return sig;
      });
    }
    setMessageInput(nuevo ? (borradoresRef.current[nuevo] || '') : '');
    convIdPrevRef.current = nuevo;
  }, [activeConversation?.id]);

  // Esc cierra la conversación abierta (no la finaliza): vuelve a la pantalla
  // "Seleccioná una conversación", o al Directorio si el chat se abrió desde ahí.
  // Si hay un visor de imagen u otro panel que ya usa Esc, éste tiene prioridad.
  const [modalImage, setModalImage] = useState(null);
  useEffect(() => {
    if (!activeConversation) return;
    const alTeclear = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (modalImage || document.querySelector('[role="dialog"], [aria-modal="true"]')) return;
      salirDeConversacionEliminada();
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [activeConversation, modalImage]);
  
  const [activePrescription, setActivePrescription] = useState(null);
  const [prescriptionNotes, setPrescriptionNotes] = useState('');
  const [prescriptionObraSocial, setPrescriptionObraSocial] = useState('');
  
  // UI States
  const [loading, setLoading] = useState(true);
  // En móvil, la ficha/cotizador (ValidationPanel) no entra en pantalla junto
  // al chat: se abre como overlay a demanda y se cierra sola al cambiar de
  // conversación (en desktop es siempre visible y esto no tiene efecto).
  const [showValidationMobile, setShowValidationMobile] = useState(false);

  // Límite de expiración de sesiones y umbral del aviso preventivo
  // ("¿Seguís ahí?"), configurables desde el panel de ajustes.
  const [sessionTimeoutMs, setSessionTimeoutMs] = useState(null);
  // Cierre automático si la farmacia no le responde al cliente (ver
  // getEsperaRespuestaMs en server/services/appConfig.js).
  const [esperaRespuestaMs, setEsperaRespuestaMs] = useState(null);
  const [sessionPrewarningMs, setSessionPrewarningMs] = useState(null);

  const messagesEndRef = useRef(null);

  useEffect(() => {
    const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
    fetch(`${API_URL}/api/session-config`)
      .then(res => res.json())
      .then(data => {
        setSessionTimeoutMs(data.sessionTimeoutMs);
        setEsperaRespuestaMs(data.esperaRespuestaMs ?? null);
        setSessionPrewarningMs(data.sessionPrewarningMs ?? 0);
      })
      .catch(err => console.error('❌ [DEBUG-COMPONENT-App] Error obteniendo config de sesión:', err));
  }, []);

  // Número de prueba con tiempos de cierre propios (ver ModoPruebaPanel.jsx):
  // el reloj del chat los usa cuando la consulta abierta es de ese número.
  // Requiere sesión, así que se pide al loguearse, y se actualiza solo cuando
  // el admin lo cambia desde Configuración.
  const [modoPrueba, setModoPrueba] = useState(null);
  useEffect(() => {
    if (!adminToken) return;
    adminFetch('/api/modo-prueba')
      .then(res => (res.ok ? res.json() : null))
      .then(data => { setModoPrueba(data); })
      .catch(err => console.error('❌ [DEBUG-COMPONENT-App] Error obteniendo el número de prueba:', err));
  }, [adminToken]);
  useEffect(() => {
    const alActualizar = (e) => { setModoPrueba(e.detail); };
    window.addEventListener(MODO_PRUEBA_EVENT, alActualizar);
    return () => { window.removeEventListener(MODO_PRUEBA_EVENT, alActualizar); };
  }, []);

  // Ref con la conversación activa "al día", para poder leerla desde dentro del
  // canal de Realtime sin tener que recrear la suscripción cada vez que cambia.
  const activeConversationRef = useRef(null);
  useEffect(() => {
    activeConversationRef.current = activeConversation;
  }, [activeConversation]);

  // Ref con la lista de conversaciones "al día", para poder comparar el status
  // anterior de una fila cuando llega un UPDATE por Realtime (el payload de
  // Supabase solo trae el id en payload.old, no el resto de columnas viejas).
  const conversationsRef = useRef([]);
  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  // Alertas de espera: la configuración se vuelve a pedir cada minuto para
  // que las PCs ya abiertas tomen los cambios del administrador.
  const [alertas, setAlertas] = useState(ALERTAS_DEFAULT);
  useEffect(() => {
    if (!adminToken) return;
    const cargar = () => cargarAlertas()
      .then(setAlertas)
      .catch(err => console.error('❌ [DEBUG-COMPONENT-App] Error obteniendo las alertas:', err));
    cargar();
    const intervalo = setInterval(cargar, 60000);
    window.addEventListener(ALERTAS_EVENT, cargar);
    return () => {
      clearInterval(intervalo);
      window.removeEventListener(ALERTAS_EVENT, cargar);
    };
  }, [adminToken]);

  // Repite el aviso mientras quede alguna consulta en espera sin tomar. Es un
  // solo sonido por vuelta, aunque haya varias.
  const ultimoAvisoEsperaRef = useRef(0);
  useEffect(() => {
    if (!adminToken || !alertas.intervaloMin) return;
    const revisar = () => {
      const ahora = Date.now();
      const vencidas = conversationsRef.current.filter(c => esperaVencida(c, alertas.intervaloMin, ahora));
      if (vencidas.length === 0) {
        ultimoAvisoEsperaRef.current = 0;
        return;
      }
      if (ahora - ultimoAvisoEsperaRef.current < alertas.intervaloMin * 60000) return;
      ultimoAvisoEsperaRef.current = ahora;
      notifyNewEvent({
        title: 'Clientes esperando',
        body: vencidas.length === 1
          ? 'Hay 1 consulta en espera sin atender.'
          : `Hay ${vencidas.length} consultas en espera sin atender.`
      });
    };
    const intervalo = setInterval(revisar, 5000);
    return () => clearInterval(intervalo);
  }, [adminToken, alertas.intervaloMin]);

  // Consultas tomadas sin respuesta de la sucursal (ver cargarSinRespuesta).
  // Se recalcula apenas cambia alguna de ellas (mensaje nuevo, toma, derivación)
  // y además cada 15 segundos.
  const [sinRespuesta, setSinRespuesta] = useState({});
  const tomadas = conversations.filter(c => c.status === 'esperando' && c.sucursal_id != null);
  const claveTomadas = tomadas.map(c => `${c.id}|${c.sucursal_id}|${c.last_message}|${c.updated_at}`).join();
  useEffect(() => {
    // Se calcula aunque el aviso esté desactivado: el contador de la tarjeta lo usa igual.
    if (!adminToken || !supabaseListo) {
      setSinRespuesta({});
      return;
    }
    let cancelado = false;
    const revisar = () => cargarSinRespuesta(tomadas.map(c => c.id))
      .then(pendientes => { if (!cancelado) setSinRespuesta(pendientes); })
      .catch(err => console.error('❌ [DEBUG-COMPONENT-App] Error revisando consultas sin respuesta:', err));
    revisar();
    const intervalo = setInterval(revisar, 15000);
    return () => {
      cancelado = true;
      clearInterval(intervalo);
    };
  }, [adminToken, supabaseListo, claveTomadas]);

  // Suena al vencer cada consulta y se repite mientras siga sin respuesta. Un
  // solo sonido por vuelta, aunque haya varias.
  const avisosRespuestaRef = useRef(new Map());
  useEffect(() => {
    if (!adminToken || !alertas.respuestaMin) return;
    const revisar = () => {
      const ahora = Date.now();
      const avisos = avisosRespuestaRef.current;
      const vencidas = Object.keys(sinRespuesta)
        .filter(id => respuestaVencida(sinRespuesta[id], alertas.respuestaMin, ahora));
      for (const id of avisos.keys()) {
        if (!vencidas.includes(id)) avisos.delete(id);
      }
      if (!vencidas.some(id => ahora - (avisos.get(id) || 0) >= alertas.respuestaMin * 60000)) return;
      vencidas.forEach(id => avisos.set(id, ahora));
      notifyNewEvent({
        title: 'Clientes sin respuesta',
        body: vencidas.length === 1
          ? 'Hay 1 consulta tomada sin responder.'
          : `Hay ${vencidas.length} consultas tomadas sin responder.`
      });
    };
    revisar();
    const intervalo = setInterval(revisar, 5000);
    return () => clearInterval(intervalo);
  }, [adminToken, alertas.respuestaMin, sinRespuesta]);

  // 1. Fetch Initial Data. Depende de adminToken para volver a traer (ya con
  // el filtro de sucursal correcto) apenas el login termina: en el primer
  // render (antes de loguearse) todavía no hay sesión en localStorage, así
  // que un fetch hecho en ese momento ignoraría el filtro por completo.
  useEffect(() => {
    if (adminToken && supabaseListo) fetchConversations();
  }, [adminToken, supabaseListo]);

  // 2. Fetch Messages and Prescription when conversation changes
  useEffect(() => {
    if (activeConversation) {
      fetchMessages(activeConversation.id);
      fetchPrescription(activeConversation.id);
    } else {
      setMessages([]);
      setActivePrescription(null);
    }
    setShowValidationMobile(false);
  }, [activeConversation]);

  // Al recuperar la conexión, la suscripción de Realtime (efecto de abajo) se
  // reabre sola porque depende de isOnline, pero lo que haya cambiado
  // MIENTRAS estuvo offline no llega retroactivamente por ahí: se dispara acá
  // una única resincronización puntual (no un polling) para traer lo que se
  // haya perdido. wasOnlineRef evita que esto se dispare también en el primer
  // render (ya cubierto por los efectos 1 y 2 de arriba).
  const wasOnlineRef = useRef(isOnline);
  useEffect(() => {
    if (isOnline && !wasOnlineRef.current) {
      console.log('🔍 [DEBUG-COMPONENT-App] Conexión recuperada — resincronizando (fetchConversations + conversación activa).');
      if (adminToken) fetchConversations();
      const activa = activeConversationRef.current;
      if (activa) {
        fetchMessages(activa.id);
        fetchPrescription(activa.id);
      }
    }
    wasOnlineRef.current = isOnline;
  }, [isOnline]);

  // 3. Realtime Subscriptions. Se suscribe UNA sola vez por cada vez que hay
  // conexión (nunca en base a activeConversation: recrear el canal en cada
  // cambio de conversación activa abría una ventana de desuscripción/
  // resuscripción donde se podían perder o duplicar eventos, dejando filas
  // fantasma en el sidebar). Si isOnline es false, ni se intenta abrir: sin
  // esto, el cliente de Supabase Realtime queda reintentando reconectar el
  // WebSocket en bucle contra una red caída, ensuciando la pestaña Network.
  // Tampoco se abre sin el pase de Supabase (supabaseListo): sin él, el canal
  // se uniría como anónimo y no recibiría ningún cambio.
  useEffect(() => {
    if (!isOnline || !supabaseListo) return;

    const channel = supabase.channel('schema-db-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        (payload) => {
          // Si el cliente escribe mientras hay una respuesta esperando en la
          // bandeja de salida de ese chat, se envía ya: si no, el cliente la
          // recibiría tarde y fuera de orden respecto de lo que acaba de decir.
          if (
            payload.eventType === 'INSERT' &&
            payload.new?.sender_type === 'client' &&
            bandejaRef.current?.pendienteRef.current?.conv.id === payload.new.conversation_id
          ) {
            bandejaRef.current.enviarPendiente();
          }
          const active = activeConversationRef.current;
          if (active && payload.new?.conversation_id === active.id) {
            if (payload.eventType === 'INSERT') {
              setMessages(prev => {
                // Prevent duplicate if we just sent it
                if (prev.find(m => m.id === payload.new.id)) return prev;
                return [...prev, payload.new];
              });
              scrollToBottom();
              // Ya la está viendo: un mensaje entrante acá no debe sumar al
              // contador de no leídos (por eso este branch no lo toca), pero
              // sí suena la alerta igual que en cualquier otra bandeja.
              if (payload.new?.sender_type === 'client') {
                notifyNewEvent({
                  conversationId: active.id,
                  esMensaje: true,
                  title: 'Nuevo mensaje',
                  body: `${recortarNombre(active.real_name || active.client_name) || active.client_phone} te escribió.`
                });
              }
            } else if (payload.eventType === 'UPDATE') {
              // Actualiza el estado del mensaje (enviado/entregado/leído/error) que
              // llega vía el webhook de "statuses" de Meta, para que los checks del
              // chat cambien en vivo sin recargar la página.
              setMessages(prev => prev.map(m => (m.id === payload.new.id ? payload.new : m)));
            }
          } else if (payload.eventType === 'INSERT' && payload.new?.sender_type === 'client') {
            // Mensaje entrante de una conversación que el operador no tiene
            // abierta ahora mismo: recontamos desde la base (no sumamos "+1"
            // a mano) para no arriesgarnos a duplicar el conteo si esta
            // conversación se acaba de crear y su evento de alta todavía no
            // se procesó.
            const conv = conversationsRef.current.find(c => c.id === payload.new.conversation_id);
            recontarNoLeidos(payload.new.conversation_id, conv?.last_read_at);
            // Sólo suena si la conversación está en el ámbito visible del
            // operador (conversationsRef ya viene filtrado por
            // perteneceAMiAmbito): si "conv" no aparece acá, ni siquiera está
            // en su bandeja, así que tampoco debe sonar.
            if (conv) {
              notifyNewEvent({
                conversationId: conv.id,
                esMensaje: true,
                title: 'Nuevo mensaje',
                body: `${recortarNombre(conv.real_name || conv.client_name) || conv.client_phone || 'Un cliente'} te escribió.`
              });
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversations' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            setConversations(prev => prev.filter(c => c.id !== payload.old?.id));
            if (activeConversationRef.current?.id === payload.old?.id) {
              salirDeConversacionEliminada();
            }
            return;
          }

          // Guarda contra un payload malformado (sin id no hay nada que hacer con él).
          if (!payload.new?.id) return;

          // Un empleado no debe ver conversaciones de otra sucursal: si un UPDATE
          // le asigna una sucursal ajena a una fila que sí tenía en su lista, la
          // saca; si es de otra sucursal desde el vamos (INSERT o UPDATE), la ignora.
          if (!perteneceAMiAmbito(payload.new)) {
            if (payload.eventType === 'UPDATE') {
              setConversations(prev => prev.filter(c => c.id !== payload.new.id));
              if (activeConversationRef.current?.id === payload.new.id) {
                setActiveConversation(null);
              }
            }
            return;
          }

          if (payload.eventType === 'UPDATE') {
            // Se calcula ANTES de actualizar el estado, comparando contra lo que
            // ya teníamos, para detectar la transición "recién pasó a esperando".
            const previous = conversationsRef.current.find(c => c.id === payload.new.id);
            const empezoAEsperar = payload.new.status === 'esperando' && previous?.status !== 'esperando';

            // payload.new es la fila cruda de la base: no trae `sucursales_historial`
            // (es un campo calculado del lado del cliente, no una columna), su
            // `sucursales_recomendadas` puede venir sin filtrar contra ese historial
            // (ver withSucursalesHistorial en clientUtils.js), y tampoco trae
            // `real_name` (sale de un join aparte con `clientes`). Reusar el
            // `real_name` que ya teníamos en memoria (en vez de resolverlo de
            // nuevo acá) podía quedar pisando un nombre resuelto más tarde si
            // varios UPDATE de la misma conversación se superponían (ej.
            // derivarla varias veces seguida): por eso se re-resuelve siempre
            // fresco con withClientNames, igual que en la carga inicial.
            (async () => {
              // unreadCount es un campo calculado en el cliente (no existe en la
              // fila real): si no lo preservamos acá, cada UPDATE de la conversación
              // (cambia last_message, sucursal_id, lo que sea) lo pisaría con
              // "undefined" al reemplazar la fila entera por payload.new.
              const merged = { ...payload.new, unreadCount: previous?.unreadCount };
              const [conNombre] = await withClientNames([merged]);
              const [saneada] = await withSucursalesHistorial([conNombre]);

              setConversations(prev => {
                const exists = prev.some(c => c.id === saneada.id);
                const next = exists
                  ? prev.map(c => c.id === saneada.id ? { ...saneada, unreadCount: c.unreadCount } : c)
                  : [saneada, ...prev];
                return next.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
              });

              if (activeConversationRef.current?.id === saneada.id) {
                setActiveConversation(saneada);
              }
            })();

            // El nombre para la notificación sale de una consulta aparte (no del
            // real_name ya resuelto arriba) porque esa resolución es asincrónica:
            // en el peor caso, esta notificación saldría antes de que termine.
            if (empezoAEsperar) {
              supabase.from('clientes').select('nombre_completo').eq('client_phone', payload.new.client_phone).maybeSingle()
                .then(({ data, error }) => {
                  if (error) console.error('❌ [DEBUG-COMPONENT-App] error consultando nombre_completo (UPDATE):', error);
                  const nombre = data?.nombre_completo || payload.new.client_name || payload.new.client_phone || 'Un cliente';
                  notifyNewEvent({
                    conversationId: payload.new.id,
                    title: 'Cliente esperando un asesor',
                    body: `${recortarNombre(nombre)} quiere hablar con un humano.`
                  });
                });
            }
          } else if (payload.eventType === 'INSERT') {
            setConversations(prev => {
              // Evita duplicar si ese id ya está en la lista (ej. un evento repetido).
              if (prev.some(c => c.id === payload.new.id)) return prev;
              return [{ ...payload.new, unreadCount: 0 }, ...prev].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
            });
            // Cuenta real (normalmente 1: el mensaje que arrancó esta consulta nueva).
            recontarNoLeidos(payload.new.id, payload.new.last_read_at);

            // Fetch real_name asynchronously and update both conversations list and notifications
            supabase.from('clientes').select('nombre_completo').eq('client_phone', payload.new.client_phone).maybeSingle()
              .then(({ data, error }) => {
                if (error) console.error('❌ [DEBUG-COMPONENT-App] error consultando nombre_completo (INSERT):', error);
                const nombre = data?.nombre_completo || payload.new.client_name || payload.new.client_phone || 'Un cliente';
                if (data?.nombre_completo) {
                  setConversations(current => current.map(c =>
                    c.id === payload.new.id ? { ...c, real_name: data.nombre_completo } : c
                  ));
                  if (activeConversationRef.current?.id === payload.new.id) {
                    setActiveConversation(prev => ({ ...prev, real_name: data.nombre_completo }));
                  }
                }
                notifyNewEvent({
                  conversationId: payload.new.id,
                  title: 'Nuevo chat entrante',
                  body: `${recortarNombre(nombre)} inició una conversación.`
                });
              });
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'prescriptions' },
        (payload) => {
          const active = activeConversationRef.current;
          if (active && payload.new?.conversation_id === active.id) {
             setActivePrescription(payload.new);
             setPrescriptionNotes(payload.new.notes || '');
             setPrescriptionObraSocial(payload.new.obra_social || '');
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'clientes' },
        (payload) => {
          // Alta o edición del nombre de un cliente (ya sea porque el bot lo
          // registra por primera vez, o porque un operador lo corrige desde
          // la ficha en ValidationPanel.jsx): antes esto sólo se reflejaba
          // en el sidebar/header cuando el real_name TODAVÍA no se conocía
          // (ver el bloque de INSERT/UPDATE de conversations más arriba); si
          // el cliente ya tenía nombre y lo cambiaban, quedaba pisado hasta
          // recargar la página. Escuchando directamente esta tabla, un
          // cambio de nombre se propaga siempre, sin importar de dónde vino.
          if (payload.eventType === 'DELETE') return;
          const phone = payload.new?.client_phone;
          if (!phone) return;
          const nombre = payload.new?.nombre_completo || null;
          setConversations(prev => prev.map(c => c.client_phone === phone ? { ...c, real_name: nombre } : c));
          if (activeConversationRef.current?.client_phone === phone) {
            setActiveConversation(prev => (prev ? { ...prev, real_name: nombre } : prev));
          }
        }
      )
      .subscribe();


    return () => {
      supabase.removeChannel(channel);
    };
  }, [isOnline, supabaseListo]);

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  // Seleccionar una conversación (desde el sidebar o desde el directorio de
  // clientes) siempre saca al directorio de en medio, para que el panel
  // central muestre el chat.
  const handleSelectConversation = (conv) => {
    setShowClientDirectory(false);
    setRetornoDirectorio(null);
    setActiveConversation(conv);
    marcarComoLeida(conv);
  };

  // Igual que handleSelectConversation, pero recordando cómo estaba el
  // Directorio (para que el botón de retroceso del chat vuelva justo ahí).
  const handleSelectConversationFromHistory = (conv, estadoDirectorio = null) => {
    setRetornoDirectorio(estadoDirectorio || { vista: 'lista', selectedPhone: conv.client_phone });
    setShowClientDirectory(false);
    setActiveConversation(conv);
    marcarComoLeida(conv);
  };

  // Volver desde el chat al Directorio tal como estaba (en vez de sacar al
  // operador de esa sección por completo).
  const handleBackToHistory = () => {
    setActiveConversation(null);
    setShowClientDirectory(true);
  };

  // Abrir el directorio de clientes: deja de mostrar cualquier chat abierto,
  // pero NO toca activeTab, así Entrantes/Atendiendo/Derivados se siguen viendo.
  const handleShowClientDirectory = () => {
    setActiveConversation(null);
    setRetornoDirectorio(null);
    setShowClientDirectory(true);
  };

  const fetchConversations = async () => {
    // Sin conexión no tiene sentido intentarlo (fallaría seguro) ni queremos
    // que ensucie la consola con el error de red: se omite en silencio y
    // queda a cargo del efecto de "reconexión" volver a llamarla al toque de
    // que vuelva el online.
    if (!navigator.onLine) {
      console.log('🔍 [DEBUG-COMPONENT-App] fetchConversations() — sin conexión, se omite.');
      return;
    }
    setLoading(true);
    // Este estado sólo alimenta las bandejas de Sidebar (Entrantes/Atendiendo/
    // Derivados), que ya descartan del lado del cliente cualquier conversación
    // en ESTADOS_HISTORIAL (ver esBotAutomatico/necesitaHumano/esDerivado en
    // Sidebar.jsx): sin este filtro, cada login traía TODO el historial de
    // consultas cerradas de la farmacia entera (crece para siempre) sólo para
    // tirarlo a la basura en el primer render. El Directorio de Clientes tiene
    // su propia consulta aparte para ver ese historial.
    let query = supabase.from('conversations').select('*').not('status', 'in', `(${ESTADOS_HISTORIAL.join(',')})`);
    // Un empleado solo trae las conversaciones de su sucursal + las que
    // todavía no tienen sucursal asignada.
    if (soyStaff) {
      query = query.or(`sucursal_id.eq.${miSucursalId},sucursal_id.is.null`);
    }
    const { data, error } = await query.order('updated_at', { ascending: false });

    if (!error && data) {
      const enhanced = await withClientNames(data);
      const conHistorial = await withSucursalesHistorial(enhanced);
      const conUnread = await withUnreadCounts(conHistorial);
      setConversations(conUnread);
    } else if (error) {
      console.error('❌ [DEBUG-COMPONENT-App] error en fetchConversations:', error);
    }
    setLoading(false);
  };

  // Cuenta, para cada conversación todavía activa (las cerradas no se
  // muestran en ninguna bandeja, así que no vale la pena consultarlas acá),
  // cuántos mensajes del cliente llegaron después de last_read_at. Se hace
  // en un solo query bulk (no uno por conversación) para no golpear Supabase
  // con N+1 consultas.
  const withUnreadCounts = async (convs) => {
    const activas = convs.filter(c => !ESTADOS_HISTORIAL.includes(c.status));
    if (activas.length === 0) return convs.map(c => ({ ...c, unreadCount: 0 }));

    const { data: clientMsgs, error: errorClientMsgs } = await supabase
      .from('messages')
      .select('conversation_id, created_at')
      .eq('sender_type', 'client')
      .in('conversation_id', activas.map(c => c.id));

    const lastReadMap = {};
    activas.forEach(c => { lastReadMap[c.id] = c.last_read_at ? new Date(c.last_read_at).getTime() : 0; });

    const unreadMap = {};
    (clientMsgs || []).forEach(m => {
      if (new Date(m.created_at).getTime() > (lastReadMap[m.conversation_id] || 0)) {
        unreadMap[m.conversation_id] = (unreadMap[m.conversation_id] || 0) + 1;
      }
    });

    return convs.map(c => ({ ...c, unreadCount: unreadMap[c.id] || 0 }));
  };

  // Cuenta real (no una suma manual) de mensajes de cliente sin leer para UNA
  // conversación puntual: la usan los eventos de Realtime de abajo para no
  // arriesgarse a duplicar el conteo si el alta de la conversación y su
  // primer mensaje llegan casi al mismo tiempo.
  const recontarNoLeidos = async (conversationId, lastReadAt) => {
    const { count, error } = await supabase
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('conversation_id', conversationId)
      .eq('sender_type', 'client')
      .gt('created_at', lastReadAt || '1970-01-01T00:00:00.000Z');
    if (error) console.error('❌ [DEBUG-COMPONENT-App] error en recontarNoLeidos:', error);

    setConversations(prev => prev.map(c => c.id === conversationId ? { ...c, unreadCount: count || 0 } : c));
  };

  // Marca una conversación como leída: la limpia al toque en pantalla (sin
  // esperar la vuelta de Supabase) y persiste el momento en la base para que
  // sobreviva a un refresh de página.
  const marcarComoLeida = (conv) => {
    if (!conv?.id || !conv.unreadCount) return;
    const ahora = new Date().toISOString();
    setConversations(prev => prev.map(c => c.id === conv.id ? { ...c, unreadCount: 0, last_read_at: ahora } : c));
    supabase.from('conversations').update({ last_read_at: ahora }).eq('id', conv.id)
      .then(({ error }) => {
        if (error) console.error('❌ [DEBUG-COMPONENT-App] Error marcando la consulta como leída:', error);
      });
  };

  const fetchMessages = async (convId) => {
    if (!navigator.onLine) {
      console.log('🔍 [DEBUG-COMPONENT-App] fetchMessages() — sin conexión, se omite.');
      return;
    }
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', convId)
      .order('created_at', { ascending: true });
    if (!error && data) {
      setMessages(data);
      scrollToBottom();
    } else if (error) {
      console.error('❌ [DEBUG-COMPONENT-App] error en fetchMessages:', error);
    }
  };

  const fetchPrescription = async (convId) => {
    if (!navigator.onLine) {
      console.log('🔍 [DEBUG-COMPONENT-App] fetchPrescription() — sin conexión, se omite.');
      return;
    }
    const { data, error } = await supabase
      .from('prescriptions')
      .select('*')
      .eq('conversation_id', convId)
      .limit(1)
      .maybeSingle();
    if (!error && data) {
      setActivePrescription(data);
      setPrescriptionNotes(data.notes || '');
      setPrescriptionObraSocial(data.obra_social || '');
    } else {
      if (error) console.error('❌ [DEBUG-COMPONENT-App] error en fetchPrescription:', error);
      setActivePrescription(null);
    }
  };

  // Envío real a Meta (vía backend) de UN mensaje a la conversación `conv`.
  // Recibe la conversación explícita en vez de usar activeConversation porque
  // la bandeja de salida puede vaciarse justo cuando el operador cambia de
  // chat. `replyToWamid`: wamid del mensaje citado (respuesta a un mensaje
  // puntual), o null. Devuelve true si salió bien.
  const enviarMensajeAgente = async (conv, texto, mediaUrl = null, mediaType = 'text', replyToWamid = null) => {
    const inputToSave = (texto || '').trim();
    if ((!inputToSave && !mediaUrl) || !conv) return false;

    const messageId = crypto.randomUUID();
    const esChatAbierto = activeConversationRef.current?.id === conv.id;

    // Optimistic UI update (sólo si el operador sigue mirando ese chat; si no,
    // el mensaje aparece solo al volver a abrirlo, desde la base).
    const tempMessage = {
      id: messageId,
      conversation_id: conv.id,
      sender_type: 'agent',
      message_text: inputToSave,
      media_type: mediaUrl ? (mediaType || 'image') : 'text',
      media_url: mediaUrl,
      reply_to_wamid: replyToWamid,
      created_at: new Date().toISOString()
    };

    if (esChatAbierto) {
      setMessages(prev => [...prev, tempMessage]);
      scrollToBottom();
    }

    try {
      // El backend es quien inserta la fila real en 'messages' (necesita hacerlo para
      // guardar el wamid/estado de la entrega). Le pasamos el mismo id del mensaje
      // optimista para que, cuando llegue por Realtime, el dedup por id lo reconozca
      // como la misma fila en vez de duplicarla. keepalive: si la bandeja se vacía
      // al cerrar la pestaña, el navegador completa igual el pedido.
      const res = await adminFetch('/api/messages/send', {
        method: 'POST',
        keepalive: true,
        body: JSON.stringify({
          id: messageId,
          conversation_id: conv.id,
          message_text: inputToSave,
          media_url: mediaUrl,
          media_type: mediaType,
          reply_to_wamid: replyToWamid
        })
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'El servidor no pudo enviar el mensaje');
      }

      // Update conversation timestamp & last_message
      const previewText = mediaUrl ? `📎 Archivo enviado${inputToSave ? ' - ' + inputToSave : ''}` : inputToSave;

      const updates = {
        updated_at: new Date().toISOString(),
        last_message: previewText,
        // Responder implica haber visto todo lo anterior: sin esto, si la
        // conversación queda abierta un buen rato, un refresh de página
        // contaría como "no leídos" mensajes que el operador ya vio y contestó.
        last_read_at: new Date().toISOString()
      };
      // La asignación a una sucursal ya no es implícita al primer mensaje: el
      // empleado tiene que tocar "Tomar" (Sidebar/ChatArea, ver src/lib/tomarConsulta.js)
      // antes de poder responder una consulta de la cola general.

      const { error: errorUpdateConv } = await supabase
        .from('conversations')
        .update(updates)
        .eq('id', conv.id);
      return true;
    } catch (err) {
      console.error('❌ [DEBUG-COMPONENT-App] Error contactando backend:', err);
      // El envío falló de verdad: sacamos el mensaje optimista para no mostrar algo que nunca se mandó.
      setMessages(prev => prev.filter(m => m.id !== messageId));
      alertDialog(`No se pudo enviar el mensaje.\n\n${err.message || 'Intentá de nuevo.'}`, { danger: true });
      return false;
    }
  };

  // Bandeja de salida (ver src/lib/useBandejaSalida.js): lo que el operador
  // escribe espera unos segundos por si manda algo más, y sale todo junto en
  // un solo mensaje cobrado. Si el envío falla, el texto vuelve al cuadro de
  // texto (si sigue en ese chat) para no perderlo.
  const bandeja = useBandejaSalida((conv, texto, replyTo) => enviarMensajeAgente(conv, texto, null, 'text', replyTo), (conv, texto) => {
    if (activeConversationRef.current?.id === conv.id) {
      setMessageInput(prev => (prev.trim() ? `${texto}\n${prev}` : texto));
    }
  });
  const bandejaRef = useRef(bandeja);
  bandejaRef.current = bandeja;

  // Contador del icono en la barra de tareas: suma de mensajes sin leer de
  // todos los chats de la bandeja. Sube al llegar un mensaje y baja solo al
  // abrir un chat (marcarComoLeida deja su unreadCount en 0).
  const totalNoLeidos = conversations.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
  useEffect(() => {
    setAppBadgeCount(totalNoLeidos);
  }, [totalNoLeidos]);
  useEffect(() => () => setAppBadgeCount(0), []);

  // Cambiar de chat (o cerrarlo) envía en el momento lo que haya pendiente
  // del chat anterior, en vez de dejarlo esperando sin que nadie lo vea.
  useEffect(() => {
    const pend = bandejaRef.current.pendienteRef.current;
    if (pend && pend.conv.id !== activeConversation?.id) {
      bandejaRef.current.enviarPendiente();
    }
  }, [activeConversation?.id]);

  // "Editar": devuelve lo pendiente al cuadro de texto sin enviarlo. Devuelve
  // el wamid citado (si lo había) para que ChatArea vuelva a mostrar la cita.
  const handleEditarPendiente = () => {
    const actual = bandeja.tomar();
    if (!actual) return null;
    const texto = actual.partes.join('\n');
    setMessageInput(prev => (prev.trim() ? `${texto}\n${prev}` : texto));
    return actual.replyTo || null;
  };

  // Punto de entrada de todos los envíos del panel:
  // - Sin customText ni adjunto (cuadro de texto): va a la bandeja de salida.
  // - Con adjunto: si hay texto pendiente, viaja como caption del adjunto (un
  //   solo mensaje) cuando el tipo lo admite y entra en el límite; si no, se
  //   envía antes lo pendiente.
  // - Con customText (estado del pedido, cotización, etc.): primero se envía lo
  //   pendiente, para respetar el orden, y después ese texto.
  // `replyToWamid`: si el operador eligió "Responder" un mensaje puntual.
  const handleSendMessage = async (customText = null, mediaUrl = null, mediaType = 'text', replyToWamid = null) => {
    const conv = activeConversation;
    if (!conv) return;
    const desdeCuadroDeTexto = typeof customText !== 'string';
    const textToSend = desdeCuadroDeTexto ? messageInput : customText;
    if (!textToSend.trim() && !mediaUrl) return;

    // Sólo limpiamos el input cuando el mensaje sale del cuadro de texto (customText no provisto
    // explícitamente); las respuestas rápidas/cotizaciones pasan su propio texto y no lo tocan.
    if (desdeCuadroDeTexto) {
      setMessageInput('');
    }

    if (desdeCuadroDeTexto && !mediaUrl) {
      await bandeja.encolar(conv, textToSend.trim(), replyToWamid);
      scrollToBottom();
      return;
    }

    if (mediaUrl) {
      const pend = bandeja.pendienteRef.current;
      const admiteCaption = ['image', 'video', 'document'].includes(mediaType);
      if (pend && pend.conv.id === conv.id && admiteCaption) {
        const caption = [...pend.partes, textToSend.trim()].filter(Boolean).join('\n');
        if (caption.length <= MAX_CAPTION_WHATSAPP) {
          bandeja.tomar();
          const ok = await enviarMensajeAgente(conv, caption, mediaUrl, mediaType, replyToWamid || pend.replyTo);
          if (!ok) setMessageInput(prev => (prev.trim() ? `${caption}\n${prev}` : caption));
          return;
        }
      }
    }

    await bandeja.enviarPendiente();
    await enviarMensajeAgente(conv, textToSend, mediaUrl, mediaType, replyToWamid);
  };

  // Sólo el admin puede eliminar una conversación (al revés que el resto de
  // las acciones del chat, que son exclusivas de sucursal): pasa por el
  // backend (DELETE /api/conversations/:id, requireAdminRole) en vez de
  // escribir directo contra Supabase, para que un request directo sin ser
  // admin quede bloqueado del lado del servidor y no sólo oculto en la UI
  // (ver el ícono de basurero condicionado a isAdminRole() en ChatArea.jsx).
  const handleDeleteConversation = async (conversationId) => {
    if (!conversationId) return;
    const confirmado = await confirmDialog('¿Seguro que querés eliminar esta conversación? Esta acción no se puede deshacer.', { danger: true, confirmText: 'Eliminar' });
    if (!confirmado) return;

    try {
      const res = await adminFetch(`/api/conversations/${conversationId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo eliminar la conversación.');

      setConversations(prev => prev.filter(c => c.id !== conversationId));
      if (activeConversation?.id === conversationId) {
        salirDeConversacionEliminada();
      }
    } catch (err) {
      console.error('❌ [DEBUG-COMPONENT-App] Error eliminando la conversación:', err);
      alertDialog(err.message || 'No se pudo eliminar la conversación.', { danger: true });
    }
  };

  const handleUpdatePrescription = async (newStatus, rejectReason = '') => {
    if (!activePrescription) return;

    const { error } = await supabase
      .from('prescriptions')
      .update({
        status: newStatus,
        obra_social: prescriptionObraSocial,
        notes: prescriptionNotes
      })
      .eq('id', activePrescription.id);

    if (!error) {
       // Update conversation status based on prescription result
       const convStatus = newStatus === 'approved' ? 'open' : 'rejected';
       const { error: errorConvUpdate } = await supabase
         .from('conversations')
         .update({ status: convStatus, updated_at: new Date().toISOString() })
         .eq('id', activeConversation.id);

       // Send an automatic message about the resolution
       let botMessage = '';
       if (newStatus === 'approved') {
         botMessage = '✅ Tu receta médica ha sido validada y aprobada correctamente.';
       } else {
         botMessage = `❌ Receta no aprobada: ${rejectReason}. Por favor envíanos una nueva foto clara.`;
       }

       // El backend inserta la fila real en 'messages' (así el wamid/estado se guarda ahí también,
       // sin duplicar la fila que antes insertábamos acá).
       adminFetch('/api/messages/send', {
         method: 'POST',
         body: JSON.stringify({
           conversation_id: activeConversation.id,
           message_text: botMessage,
           sender_type: 'bot'
         })
       })
         .catch(err => console.error("❌ [DEBUG-COMPONENT-App] Error contactando backend:", err));
    } else {
      console.error('❌ [DEBUG-COMPONENT-App] error actualizando prescription:', error);
    }
  };

  if (!adminToken) {
    return <LoginModal onLoginSuccess={(token) => {
      setAdminToken(token);
    }} />;
  }

  if (!supabaseListo) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-50 dark:bg-gray-950 text-sm text-gray-500 dark:text-gray-400">
        Cargando…
      </div>
    );
  }

  const handleLogout = async () => {
    // Antes de borrar el token: lo pendiente en la bandeja se envía con él.
    await bandeja.enviarPendiente();
    clearAdminSession();
    setAdminToken(null);
  };


  return (
    <div className="flex h-screen bg-gray-50 dark:bg-gray-950 font-sans text-gray-800 dark:text-gray-100 overflow-hidden">

      {!isOnline && (
        <div className="fixed top-0 inset-x-0 z-[60] flex items-center justify-center gap-2 py-1.5 text-xs font-semibold text-white bg-rose-600">
          <WifiOff size={14} />
          Sin conexión — los mensajes y la receta no se están actualizando. Se van a resincronizar solos apenas vuelva internet.
        </div>
      )}

      <Sidebar
        borradores={borradores}
        intervaloAlertaMin={alertas.intervaloMin}
        respuestaAlertaMin={alertas.respuestaMin}
        sinRespuesta={sinRespuesta}
        conversations={conversations}
        loading={loading}
        activeConversation={activeConversation}
        setActiveConversation={handleSelectConversation}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        sessionTimeoutMs={sessionTimeoutMs}
        onSessionTimeoutChange={setSessionTimeoutMs}
        sessionPrewarningMs={sessionPrewarningMs}
        onSessionPrewarningChange={setSessionPrewarningMs}
        esperaRespuestaMs={esperaRespuestaMs}
        onEsperaRespuestaChange={setEsperaRespuestaMs}
        showClientDirectory={showClientDirectory}
        onShowClientDirectory={handleShowClientDirectory}
        onLogout={handleLogout}
        isAdmin={!soyStaff}
        staffSucursalNombre={getStaffSucursalNombre()}
      />

      {showClientDirectory && !activeConversation ? (
        <ClientDirectory onOpenConversation={handleSelectConversationFromHistory} estadoGuardado={retornoDirectorio} />
      ) : (
        <ChatArea
          activeConversation={activeConversation}
          messages={messages}
          messagesEndRef={messagesEndRef}
          messageInput={messageInput}
          setMessageInput={setMessageInput}
          handleSendMessage={handleSendMessage}
          mensajePendiente={bandeja.pendiente}
          onEnviarPendiente={bandeja.enviarPendiente}
          onEditarPendiente={handleEditarPendiente}
          handleDeleteConversation={handleDeleteConversation}
          setModalImage={setModalImage}
          sessionTimeoutMs={sessionTimeoutMs}
          esperaRespuestaMs={esperaRespuestaMs}
          modoPrueba={modoPrueba}
          onBackToHistory={retornoDirectorio ? handleBackToHistory : null}
          onOpenValidationMobile={() => { setShowValidationMobile(true); }}
        />
      )}

      {activeConversation && (
        <ValidationPanel
          onEnviarPendiente={bandeja.enviarPendiente}
          activeConversation={activeConversation}
          activePrescription={activePrescription}
          prescriptionObraSocial={prescriptionObraSocial}
          setPrescriptionObraSocial={setPrescriptionObraSocial}
          prescriptionNotes={prescriptionNotes}
          setPrescriptionNotes={setPrescriptionNotes}
          handleUpdatePrescription={handleUpdatePrescription}
          setModalImage={setModalImage}
          handleSendMessage={handleSendMessage}
          isAdmin={!soyStaff}
          showMobile={showValidationMobile}
          onCloseMobile={() => { setShowValidationMobile(false); }}
          mostrarDatosConsulta={!!retornoDirectorio}
        />
      )}

      {/* Fullscreen Image Modal */}
      {modalImage && (
        <ImageModal
          imageUrl={modalImage}
          onClose={() => {
            setModalImage(null);
          }}
        />
      )}

      <DialogHost />

    </div>
  );
}

export default App;
