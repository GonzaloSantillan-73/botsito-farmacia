import React, { useState, useEffect } from 'react';
import { useCapaEsc } from '../lib/teclado';
import { createPortal } from 'react-dom';
import { X, History, FileText, ShieldOff } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { adminFetch, isAdminRole } from '../lib/adminAuth';
import { tagMessage, aplicarTagLocal } from '../lib/tagMessage';
import { usePurgeMedia } from '../lib/usePurgeMedia';
import { STATUS_BADGES, SALE_STATUS_BADGES } from './Sidebar';
import ClientHistoryList from './ClientHistoryList';
import { AttachmentTagControls, PurgeMediaControl, puedeMarcarse, parseLocationMessage, extraerLinkDeMaps, LocationCard, MapsLinkPreview } from './MessageBubble';
import AdminPasswordActionModal from './AdminPasswordActionModal';
import { alertDialog } from '../lib/dialogService';
import { renderWhatsAppText } from '../lib/whatsappFormat';
import { recortarNombre } from '../lib/recortarNombre';
import NotaInterna from './NotaInterna';

// Mismas etiquetas que MessageBubble.jsx (TIPO_ARCHIVO_LABELS), para el
// placeholder de "archivo eliminado" tras una purga hecha desde acá.
const TIPO_ARCHIVO_LABELS = {
  image: 'Imagen',
  video: 'Video',
  audio: 'Audio',
  document: 'Documento',
  pdf: 'PDF'
};

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Resalta todas las apariciones del término buscado dentro de un texto,
// para que el operador ubique de un vistazo por qué esa consulta apareció.
const highlightMatches = (text, query) => {
  if (!query?.trim() || !text) return text;
  const q = query.trim();
  const parts = text.split(new RegExp(`(${escapeRegExp(q)})`, 'ig'));
  if (parts.length === 1) return text;
  return parts.map((part, i) =>
    part.toLowerCase() === q.toLowerCase()
      ? <mark key={i} className="bg-amber-200 dark:bg-amber-950 text-gray-900 dark:text-gray-100 rounded px-0.5">{part}</mark>
      : <React.Fragment key={i}>{part}</React.Fragment>
  );
};

import { useSucursalesDeMensajes } from '../lib/useSucursalesDeMensajes';

export default function HistoryPanel({ clientPhone, clientName, currentConversationId, onClose }) {
  useCapaEsc(true, onClose);
  const [pastConversations, setPastConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedConv, setSelectedConv] = useState(null);
  const [selectedMessages, setSelectedMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [taggingId, setTaggingId] = useState(null);
  const soyAdmin = isAdminRole();
  const sucursalesMsj = useSucursalesDeMensajes(selectedConv?.id);
  const { purgeTarget, setPurgeTarget, handlePurgeFile } = usePurgeMedia(setSelectedMessages);

  useEffect(() => {
    const fetchHistory = async () => {
      setLoading(true);
      try {
        // Resuelto en el backend (ver server/services/clientDirectory.js:
        // obtenerHistorialClienteParaChat): junta también los teléfonos
        // viejos de este cliente si migró de número, y aplica la regla de
        // sucursal (propia sucursal + sin asignar + excepción por pedido en
        // común) según el JWT del operador logueado — no hay forma de
        // pedirlo "sin filtrar" cambiando algo del lado del navegador.
        const params = new URLSearchParams({ clientPhone });
        if (currentConversationId) params.set('excludeConversationId', currentConversationId);
        const res = await adminFetch(`/api/admin/client-directory/history?${params.toString()}`);
        const { conversations, error } = await res.json();
        if (!error) {
          setPastConversations(conversations || []);
        } else {
          console.error('❌ [DEBUG-COMPONENT-HistoryPanel] error del backend en /history:', error);
        }
      } catch (err) {
        console.error('❌ [DEBUG-COMPONENT-HistoryPanel] excepción pidiendo /history:', err);
      }
      setLoading(false);
    };

    if (clientPhone) fetchHistory();
  }, [clientPhone, currentConversationId]);

  const openConversation = async (conv) => {
    setSelectedConv(conv);
    setLoadingMessages(true);
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conv.id)
      .order('created_at', { ascending: true });


    if (!error && data) {
      setSelectedMessages(data);
    } else if (error) {
      console.error('❌ [DEBUG-COMPONENT-HistoryPanel] error de supabase en "messages":', error);
    }
    setLoadingMessages(false);
  };

  // Igual que en ChatTraceModal: este panel no está suscripto a Realtime
  // (trae los mensajes una sola vez al elegir la consulta de la izquierda),
  // así que actualizamos el array local a mano tras marcar.
  const handleTagMessage = async (msg, tag) => {
    setTaggingId(msg.id);
    try {
      const actualizado = await tagMessage(msg.id, tag);
      setSelectedMessages(prev => aplicarTagLocal(prev, actualizado));
    } catch (err) {
      console.error('❌ [DEBUG-COMPONENT-HistoryPanel] Error marcando mensaje:', err);
      alertDialog(err.message || 'No se pudo marcar el archivo.', { danger: true });
    } finally {
      setTaggingId(null);
    }
  };

  return createPortal(
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-6">
      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-5xl h-[82vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-2 text-gray-800 dark:text-gray-100 font-bold">
            <History size={20} className="text-teal-600 dark:text-teal-400" />
            Historial de consultas{clientName ? ` — ${recortarNombre(clientName)}` : ''}
          </div>
          <button onClick={() => { onClose(); }} className="p-1.5 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 flex flex-col sm:flex-row overflow-hidden">
          {/* Panel izquierdo: bandeja de sesiones pasadas, estilo lista de WhatsApp.
              Mismas herramientas (búsqueda, rango de fechas, orden) que la ficha
              de cliente del Directorio, porque ambas usan ClientHistoryList. En
              ventanas angostas se apila arriba del panel de mensajes en vez de
              robarle todo el ancho disponible. */}
          <div className="w-full sm:w-[340px] shrink-0 border-r border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 max-h-[45%] sm:max-h-none overflow-hidden flex flex-col">
            <ClientHistoryList
              conversations={pastConversations}
              selectedId={selectedConv?.id}
              onSelect={openConversation}
              loading={loading}
              fillHeight
              searchQuery={searchQuery}
              onSearchQueryChange={(value) => { setSearchQuery(value); }}
            />
          </div>

          {/* Panel derecho: transcripción de la sesión elegida, liviana y de solo lectura */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[#f0f2f5] dark:bg-gray-900">
            {selectedConv && (
              <div className="px-4 py-2 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 flex items-center gap-2 shrink-0">
                {STATUS_BADGES[selectedConv.status] && (
                  <span className={`text-[11px] font-medium px-2 py-0.5 rounded ${STATUS_BADGES[selectedConv.status].className}`}>
                    {STATUS_BADGES[selectedConv.status].label}
                  </span>
                )}
                {SALE_STATUS_BADGES[selectedConv.sale_status] && (
                  <span 
                    className={`text-[11px] font-medium px-2 py-0.5 rounded ${SALE_STATUS_BADGES[selectedConv.sale_status].className} max-w-sm truncate block`}
                    title={selectedConv.sale_reason}
                  >
                    {SALE_STATUS_BADGES[selectedConv.sale_status].label}
                    {selectedConv.sale_status === 'otra' && selectedConv.sale_reason ? `: ${selectedConv.sale_reason}` : ''}
                  </span>
                )}
              </div>
            )}
            {!selectedConv ? (
              <div className="flex-1 flex flex-col items-center justify-center text-gray-400 dark:text-gray-500">
                <History size={40} className="mb-3 text-gray-300" />
                <p className="text-sm">Elegí una consulta de la izquierda para ver los mensajes.</p>
              </div>
            ) : loadingMessages ? (
              <div className="flex-1 flex items-center justify-center text-gray-400 dark:text-gray-500 text-sm">Cargando mensajes...</div>
            ) : selectedMessages.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-gray-400 dark:text-gray-500 text-sm">Esta consulta no tiene mensajes.</div>
            ) : (
              <div className="flex-1 overflow-y-auto scrollbar-thin p-4 space-y-2.5">
                {selectedMessages.map(msg => {
                  if (msg.sender_type === 'system') {
                    // Nota interna (motivo de derivación/devolución): nunca
                    // se le manda al cliente, sólo se muestra acá para el
                    // operador, centrada como un divisor.
                    return <NotaInterna key={msg.id} msg={msg} />;
                  }
                  const location = parseLocationMessage(msg);
                  const linkDeMaps = !location && !msg.media_url ? extraerLinkDeMaps(msg.message_text) : null;
                  return (
                  <div key={msg.id} className={`flex ${msg.sender_type === 'client' ? 'justify-start' : 'justify-end'}`}>
                    <div className={`max-w-[70%] rounded-lg px-3 py-2 text-sm shadow-sm ${msg.sender_type === 'client' ? 'bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100' : 'bg-[#D8FDD2] dark:bg-[#134D37] text-gray-900 dark:text-gray-100'}`}>
                      {msg.sender_type === 'bot' && <div className="text-[10px] font-bold uppercase opacity-70 mb-1">BOT</div>}
                      {msg.sender_type === 'agent' && sucursalesMsj.porMensaje[msg.id] && <div className="text-[10px] font-bold uppercase opacity-70 mb-1">{sucursalesMsj.porMensaje[msg.id]}</div>}
                      {location && (
                        <LocationCard lat={location.lat} lng={location.lng} label={location.name || location.address} senderType={msg.sender_type} />
                      )}
                      {msg.media_url && msg.media_type === 'image' && (
                        <img src={msg.media_url} alt="Media" className="mb-1.5 max-w-full h-auto object-cover rounded" />
                      )}
                      {msg.media_url && (msg.media_type === 'document' || msg.media_type === 'pdf') && (
                        <a href={msg.media_url} target="_blank" rel="noopener noreferrer" className={`mb-1.5 flex items-center gap-2 p-2 rounded-lg text-sm hover:underline ${msg.sender_type === 'client' ? 'bg-gray-100 dark:bg-gray-800 text-teal-700 dark:text-teal-400' : 'bg-black/5 dark:bg-black/20 text-gray-800 dark:text-gray-100'}`}>
                          <FileText size={16} />
                          Ver documento adjunto
                        </a>
                      )}
                      {msg.deleted_reason && (
                        // Mismo placeholder que MessageBubble.jsx para un archivo
                        // purgado por el admin (acá también se puede disparar la
                        // purga, ver PurgeMediaControl más abajo).
                        <div className="mb-1.5 flex items-start gap-2 p-2.5 rounded-lg bg-red-950 border border-red-900 text-white">
                          <ShieldOff size={16} className="shrink-0 mt-0.5" />
                          <div className="text-xs">
                            <span className="font-semibold block mb-0.5">{TIPO_ARCHIVO_LABELS[msg.media_type] || 'Archivo'} eliminado</span>
                            {msg.deleted_reason}
                          </div>
                        </div>
                      )}
                      {!location && (
                        linkDeMaps ? (
                          <MapsLinkPreview url={linkDeMaps} senderType={msg.sender_type} texto={msg.message_text} />
                        ) : (
                          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                            {searchQuery.trim() ? highlightMatches(msg.message_text, searchQuery) : renderWhatsAppText(msg.message_text)}
                          </p>
                        )
                      )}
                      {((msg.media_url && soyAdmin) || puedeMarcarse(msg)) && (
                        // Columna, purga arriba de la marca de comprobante/receta
                        // — mismo criterio que MessageBubble.jsx.
                        <div className="flex flex-col items-start gap-1.5">
                          {soyAdmin && msg.media_url && (
                            <PurgeMediaControl msg={msg} onPurge={(m) => { setPurgeTarget(m); }} purging={purgeTarget?.id === msg.id} />
                          )}
                          {puedeMarcarse(msg) && (
                            <AttachmentTagControls msg={msg} onTag={handleTagMessage} tagging={taggingId === msg.id} />
                          )}
                        </div>
                      )}
                      <span className={`text-[10px] block mt-1 text-right ${msg.sender_type === 'client' ? 'text-gray-400 dark:text-gray-500' : 'text-gray-500 dark:text-gray-300/80'}`}>
                        {new Date(msg.created_at).toLocaleString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <AdminPasswordActionModal
        isOpen={!!purgeTarget}
        onClose={() => { setPurgeTarget(null); }}
        title="Eliminar archivo"
        description="El archivo se borra del servidor y se reemplaza por un aviso con el motivo. Esta acción no se puede deshacer."
        motivoPlaceholder="Motivo de la eliminación..."
        confirmLabel="Eliminar archivo"
        onConfirm={(motivo, password) => handlePurgeFile(purgeTarget, motivo, password)}
      />
    </div>,
    document.body
  );
}
