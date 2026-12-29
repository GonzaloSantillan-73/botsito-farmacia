import React, { useState, useEffect } from 'react';
import { Image as ImageIcon, FileText, Loader2, MapPin, Download, Eye, ShieldAlert, ShieldOff, Tag, Check, X, Trash2, Reply, List } from 'lucide-react';
import { renderWhatsAppText } from '../lib/whatsappFormat';
import { adminFetch } from '../lib/adminAuth';
import { extraerLinkReceta } from '../lib/linkReceta';
import { IconoComprobante, IconoReceta, IconoUbicacion } from './Iconos';

const TAG_LABELS = {
  comprobante: { Icono: IconoComprobante, texto: 'Comprobante', className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400' },
  receta: { Icono: IconoReceta, texto: 'Receta', className: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-400' },
  ubicacion: { Icono: IconoUbicacion, texto: 'Ubicación', className: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-400' }
};

// Etiqueta legible del tipo de archivo, para el placeholder de "Archivo
// eliminado" (ver PurgeMediaControl / render de msg.deleted_reason).
const TIPO_ARCHIVO_LABELS = {
  image: 'Imagen',
  video: 'Video',
  audio: 'Audio',
  document: 'Documento',
  pdf: 'PDF'
};

// Stickers y GIFs no tienen media_type propio (para no tocar el CHECK de la
// base): el webhook los guarda como 'image'/'video' con el prefijo
// "sticker_"/"gif_" en el nombre del archivo (ver server/routes/webhook.js).
const nombreArchivo = (url) => (url || '').split('?')[0].split('/').pop() || '';
export const esSticker = (msg) => msg.media_type === 'image' && nombreArchivo(msg.media_url).startsWith('sticker_');
export const esGif = (msg) => msg.media_type === 'video' && nombreArchivo(msg.media_url).startsWith('gif_');

// Si un mensaje es una ubicación: la de WhatsApp o un mensaje que es sólo un
// link de Google Maps. Se puede marcar como "ubicación" y queda guardada en
// la ficha del cliente (ver PATCH /messages/:id/tag).
export const esMensajeDeUbicacion = (msg) =>
  msg.media_type === 'location' || (!msg.media_url && !!extraerLinkDeMaps(msg.message_text));

// Si un mensaje del cliente se puede marcar: cualquier adjunto, una
// ubicación, o un texto con un link que no sea de Google Maps (ej. una
// receta electrónica). Nunca sobre lo que le mandamos nosotros.
export const puedeMarcarse = (msg) =>
  msg.sender_type === 'client' && (esMensajeDeUbicacion(msg) || !!msg.media_url || !!extraerLinkReceta(msg.message_text));

// Menú para marcar un adjunto del cliente como "el" comprobante de pago o
// "la" receta de la conversación (ver server/routes/api.js PATCH
// /messages/:id/tag). Un link sin adjunto sólo puede ser receta: los
// comprobantes siempre llegan como foto o PDF.
export function AttachmentTagControls({ msg, onTag, tagging }) {
  const [open, setOpen] = useState(false);
  const tagActual = TAG_LABELS[msg.tagged_as];
  const esUbicacion = esMensajeDeUbicacion(msg);
  const esLink = !msg.media_url;

  const elegir = (tag) => {
    setOpen(false);
    onTag && onTag(msg, tag);
  };

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          disabled={tagging}
          title={esUbicacion ? 'Marcar esta ubicación' : esLink ? 'Marcar este enlace' : 'Marcar este archivo'}
          className="p-2 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-500 shadow-sm hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
        >
          {tagging ? <Loader2 size={14} className="animate-spin" /> : <Tag size={14} />}
        </button>
        {open && (
          <div className="absolute z-10 top-full mt-1 left-0 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg py-1 w-48 text-xs">
            {esUbicacion && (
              <button onClick={() => elegir('ubicacion')} className="w-full text-left px-3 py-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 flex items-center gap-1.5">
                {msg.tagged_as === 'ubicacion' && <Check size={12} className="text-violet-600 shrink-0" />} Marcar como ubicación
              </button>
            )}
            {!esLink && !esUbicacion && (
              <button onClick={() => elegir('comprobante')} className="w-full text-left px-3 py-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 flex items-center gap-1.5">
                {msg.tagged_as === 'comprobante' && <Check size={12} className="text-emerald-600 shrink-0" />} Marcar como comprobante
              </button>
            )}
            {!esUbicacion && (
              <button onClick={() => elegir('receta')} className="w-full text-left px-3 py-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 flex items-center gap-1.5">
                {msg.tagged_as === 'receta' && <Check size={12} className="text-sky-600 shrink-0" />} Marcar como receta
              </button>
            )}
            {msg.tagged_as && (
              <button onClick={() => elegir(null)} className="w-full text-left px-3 py-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 text-rose-600 dark:text-rose-400 border-t border-gray-100 dark:border-gray-700 mt-1 flex items-center gap-1.5">
                <X size={12} className="shrink-0" /> Quitar marca
              </button>
            )}
          </div>
        )}
      </div>
      {/* El badge de estado sólo aparece si el archivo ya tiene una marca asignada, para no ensuciar la interfaz cuando no hace falta. */}
      {tagActual && (
        <span className={`text-[10px] font-medium px-2 py-1 rounded-full whitespace-nowrap ${tagActual.className}`}>
          <tagActual.Icono className="mr-1" />{tagActual.texto}
        </span>
      )}
    </div>
  );
}

// Botón de moderación exclusivo admin (ver ChatArea.jsx: canModerate =
// soyAdmin). A diferencia de AttachmentTagControls (sólo archivos del
// cliente), la purga aplica a CUALQUIER adjunto de la conversación, venga
// de quien venga (cliente, bot u operador).
export function PurgeMediaControl({ msg, onPurge, purging }) {
  return (
    <button
      type="button"
      onClick={() => { onPurge && onPurge(msg); }}
      disabled={purging}
      title="Eliminar este archivo"
      className="p-2 rounded-full bg-white dark:bg-gray-800 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 shadow-sm hover:bg-red-50 dark:hover:bg-red-950 transition-colors disabled:opacity-50 shrink-0"
    >
      {purging ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
    </button>
  );
}

// El webhook guarda las ubicaciones de WhatsApp como JSON en message_text
// ({lat, lng, name?, address?}) con media_type 'location'. Acá lo parseamos
// de vuelta para poder mostrar la tarjeta de mapa en vez del JSON crudo.
export const parseLocationMessage = (msg) => {
  if (msg.media_type !== 'location') return null;
  try {
    const data = JSON.parse(msg.message_text);
    if (typeof data?.lat !== 'number' || typeof data?.lng !== 'number') return null;
    return data;
  } catch {
    return null;
  }
};

// Mismo whitelist de hosts que usa el backend (server/services/mapsLocation.js)
// para decidir si vale la pena pedirle al servidor que resuelva el link: un
// cliente puede pegar cualquier URL como texto, y no toda URL es de Maps.
const MAPS_HOSTS = new Set(['maps.app.goo.gl', 'goo.gl', 'www.google.com', 'google.com', 'maps.google.com']);
// Ancla ^...$ a propósito: tiene que ser el mensaje ENTERO, no una URL
// encontrada en cualquier parte del texto. Plantillas del bot como el
// listado de sucursales (ver formatearMensajeSucursales en
// server/services/sucursales.js) meten un link de Maps por sucursal
// mezclado con nombre/dirección/horario en el mismo mensaje — si sólo
// buscáramos "hay un link en algún lado", ese mensaje completo (con todas
// las sucursales) se reemplazaría por la tarjeta de mapa de la primera,
// tapando el resto del listado.
const REGEX_URL_COMPLETA = /^https?:\/\/\S+$/i;

// Busca un link de Google Maps cuando ES el mensaje de texto completo (a
// diferencia de parseLocationMessage, que es para el botón nativo de
// "Compartir ubicación" de WhatsApp). Sólo tiene sentido llamarlo sobre
// mensajes sin adjunto: un caption de imagen que mencione un link no debe
// tapar la imagen.
export const extraerLinkDeMaps = (texto) => {
  const trimmed = texto?.trim();
  if (!trimmed || !REGEX_URL_COMPLETA.test(trimmed)) return null;
  try {
    return MAPS_HOSTS.has(new URL(trimmed).hostname.toLowerCase()) ? trimmed : null;
  } catch {
    return null;
  }
};

// Tarjeta de vista previa de ubicación (mapa embebido + link a Google Maps),
// compartida entre la ubicación nativa de WhatsApp y un link de Maps pegado
// como texto (ver MapsLinkPreview) para que se vean idénticas.
export const LocationCard = ({ lat, lng, label, senderType }) => (
  <div
    onClick={() => { window.open(`https://www.google.com/maps?q=${lat},${lng}`, '_blank', 'noopener,noreferrer'); }}
    className="mb-2 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 cursor-pointer hover:opacity-90 transition-opacity w-64 max-w-full"
    title="Abrir ubicación en Google Maps"
  >
    {/* El iframe de OpenStreetMap trae su propia franja de atribución
        anclada al fondo del documento embebido; como es de otro origen
        no podemos aplicarle CSS para ocultarla, así que lo agrandamos y
        lo corremos hacia arriba dentro de un contenedor más bajo con
        overflow:hidden, recortando esa franja fuera del área visible. */}
    <div className="h-32 w-full overflow-hidden relative bg-gray-100 dark:bg-gray-700">
      <iframe
        src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.01}%2C${lat - 0.01}%2C${lng + 0.01}%2C${lat + 0.01}&marker=${lat}%2C${lng}`}
        className="absolute top-0 left-0 w-full border-0 pointer-events-none"
        style={{ height: 'calc(100% + 70px)' }}
        loading="lazy"
        title="Vista previa de ubicación"
      />
    </div>
    <div className={`flex items-center gap-2 p-2 text-xs font-medium ${senderType === 'client' ? 'bg-gray-100 dark:bg-gray-800 text-teal-700 dark:text-teal-400' : 'bg-black/5 dark:bg-black/20 text-gray-800 dark:text-gray-100'}`}>
      <MapPin size={14} className="shrink-0" />
      <span className="truncate">{label || 'Ver ubicación en Google Maps'}</span>
    </div>
  </div>
);

// Un link de Maps pegado como texto no trae lat/lng en el propio mensaje (a
// diferencia de la ubicación nativa): hay que resolverlo contra el backend
// (GET /api/resolve-maps-url, ver server/routes/api.js), que reutiliza la
// misma lógica que ya usa el bot y sabe seguir la redirección de los links
// cortos (maps.app.goo.gl) — algo que el navegador no puede hacer por CORS.
// Mientras se resuelve (o si falla / no es realmente un link de Maps válido)
// se ve el texto plano de siempre, sin romper el mensaje.
const cacheLinksDeMaps = new Map();

export function MapsLinkPreview({ url, senderType, texto }) {
  const [coords, setCoords] = useState(() => (cacheLinksDeMaps.has(url) ? cacheLinksDeMaps.get(url) : undefined));

  useEffect(() => {
    if (coords !== undefined) return;
    let cancelado = false;
    adminFetch(`/api/resolve-maps-url?url=${encodeURIComponent(url)}`)
      .then(res => res.json())
      .then(({ coords: resueltas }) => {
        if (cancelado) return;
        cacheLinksDeMaps.set(url, resueltas || null);
        setCoords(resueltas || null);
      })
      .catch(() => {
        if (cancelado) return;
        cacheLinksDeMaps.set(url, null);
        setCoords(null);
      });
    return () => { cancelado = true; };
  }, [url, coords]);

  if (coords) {
    return <LocationCard lat={coords.lat} lng={coords.lng} senderType={senderType} />;
  }
  return <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{renderWhatsAppText(texto)}</p>;
}

// Renderiza un mensaje del chat (texto, imagen, video, documento, PDF o
// ubicación) exactamente igual en el chat en vivo, el historial completo del
// cliente y la galería multimedia, para que los tres lugares se vean y se
// comporten de forma idéntica.
// Texto corto que representa un mensaje dentro de una cita (respuesta a un
// mensaje puntual): el texto, o una etiqueta si es un adjunto.
const ETIQUETAS_CITA = { image: 'Imagen', video: 'Video', audio: 'Nota de voz', document: 'Archivo', pdf: 'PDF', location: 'Ubicación' };
export const resumenParaCita = (m) => {
  if (!m) return 'Este mensaje no está cargado en esta vista.';
  const texto = (m.message_text || '').trim();
  const etiqueta = (m.media_url || m.media_type === 'location') ? (esSticker(m) ? 'Sticker' : esGif(m) ? 'GIF' : ETIQUETAS_CITA[m.media_type]) : null;
  if (etiqueta && texto && m.media_type !== 'audio' && m.media_type !== 'location') return `${etiqueta} · ${texto}`;
  return etiqueta || texto || 'Mensaje';
};

// Cita de un mensaje (como en WhatsApp): barra de color + autor + resumen. Se
// usa dentro de la burbuja que responde, arriba del cuadro de texto mientras
// el operador está respondiendo, y en la burbuja pendiente de la bandeja.
export function CitaMensaje({ citado, autor, onClick }) {
  const esCliente = citado?.sender_type === 'client';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      title={onClick ? 'Ir al mensaje original' : undefined}
      className={`w-full min-w-0 text-left rounded-md border-l-4 px-2 py-1 bg-black/5 dark:bg-white/10 transition-colors ${esCliente ? 'border-teal-500' : 'border-rose-500'} ${onClick ? 'hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer' : 'cursor-default'}`}
    >
      <span className={`block text-xs font-semibold truncate ${esCliente ? 'text-teal-700 dark:text-teal-400' : 'text-rose-600 dark:text-rose-400'}`}>{autor}</span>
      <span className="block text-xs text-gray-600 dark:text-gray-300 line-clamp-2 whitespace-pre-wrap [overflow-wrap:anywhere]">{resumenParaCita(citado)}</span>
    </button>
  );
}

// quotedMsg/quotedAuthor/onQuoteClick: si este mensaje responde a otro
// (reply_to_wamid), el mensaje citado ya resuelto por ChatArea (null si no
// está cargado). onReply: si está, se muestra el botón "Responder".
export default function MessageBubble({ msg, onImageClick, onDownload, downloadingId, onTag, taggingId, statusIcon, canModerate, onPurgeFile, purgingId, quotedMsg, quotedAuthor, onQuoteClick, onReply, sucursalNombre }) {
  const location = parseLocationMessage(msg);
  // Sólo tiene sentido buscar un link de Maps en mensajes de puro texto: si
  // ya hay un adjunto (imagen, documento, etc.), lo que diga message_text es
  // un caption y no debe tapar ese adjunto.
  const linkDeMaps = !location && !msg.media_url ? extraerLinkDeMaps(msg.message_text) : null;
  const showTagControls = puedeMarcarse(msg);
  const showPurgeControl = canModerate && msg.media_url && msg.media_type !== 'location';
  return (
    <div id={`msg-${msg.id}`} className={`group flex items-center gap-2 ${msg.sender_type === 'client' ? 'justify-start' : 'justify-end'}`}>
      <div className={`relative max-w-[75%] rounded-lg p-3 shadow-sm ${msg.sender_type === 'client' ? 'bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 rounded-tl-none' : 'bg-[#D8FDD2] dark:bg-[#134D37] text-gray-900 dark:text-gray-100 rounded-tr-none'}`}>
        {msg.sender_type === 'bot' && <div className="text-[10px] font-bold uppercase opacity-70 mb-1">BOT</div>}
        {msg.sender_type === 'agent' && sucursalNombre && <div className="text-[10px] font-bold uppercase opacity-70 mb-1">{sucursalNombre}</div>}
        {msg.reply_to_wamid && (
          <div className="mb-1.5">
            <CitaMensaje
              citado={quotedMsg}
              autor={quotedAuthor}
              onClick={quotedMsg && onQuoteClick ? () => { onQuoteClick(quotedMsg); } : undefined}
            />
          </div>
        )}
        {location && (
          <LocationCard lat={location.lat} lng={location.lng} label={location.name || location.address} senderType={msg.sender_type} />
        )}
        {msg.media_url && esSticker(msg) && (
          // Sticker (fijo o animado .webp): chico, sin fondo ni recorte, como en WhatsApp.
          <div
            className="mb-1 w-32 h-32 relative cursor-pointer group"
            onClick={() => { onImageClick && onImageClick(msg); }}
          >
            <img src={msg.media_url} alt="Sticker" className="w-full h-full object-contain" />
            <button
              onClick={(e) => { e.stopPropagation(); onDownload && onDownload(msg); }}
              disabled={downloadingId === msg.id}
              title="Descargar sticker"
              className="absolute top-0 right-0 p-1.5 bg-black/50 hover:bg-black/70 text-white rounded-full transition-opacity opacity-0 group-hover:opacity-100 disabled:opacity-50"
            >
              {downloadingId === msg.id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            </button>
          </div>
        )}
        {msg.media_url && msg.media_type === 'image' && !esSticker(msg) && (
          <div
            className="mb-2 w-40 h-40 rounded overflow-hidden relative cursor-pointer group bg-gray-100 dark:bg-gray-700"
            onClick={() => { onImageClick && onImageClick(msg); }}
          >
            <img src={msg.media_url} alt="Media" className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <span className="text-white text-xs font-medium px-2 py-1 bg-black/50 rounded flex items-center gap-1">
                <ImageIcon size={14}/> Ampliar
              </span>
            </div>
            <button
              onClick={(e) => { e.stopPropagation(); onDownload && onDownload(msg); }}
              disabled={downloadingId === msg.id}
              title="Descargar imagen"
              className="absolute top-1.5 right-1.5 p-1.5 bg-black/50 hover:bg-black/70 text-white rounded-full transition-colors disabled:opacity-50"
            >
              {downloadingId === msg.id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            </button>
          </div>
        )}
        {msg.media_url && msg.media_type === 'video' && (
          <div className="mb-2 rounded overflow-hidden relative">
            {esGif(msg) ? (
              // GIF: se reproduce solo, en loop y sin sonido, como en WhatsApp.
              <video src={msg.media_url} autoPlay loop muted playsInline className="max-w-full max-h-64 rounded bg-black" />
            ) : (
              <video src={msg.media_url} controls className="max-w-full max-h-64 rounded bg-black" />
            )}
            <button
              onClick={() => { onDownload && onDownload(msg); }}
              disabled={downloadingId === msg.id}
              title="Descargar video"
              className="absolute top-1.5 right-1.5 p-1.5 bg-black/50 hover:bg-black/70 text-white rounded-full transition-colors disabled:opacity-50"
            >
              {downloadingId === msg.id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            </button>
          </div>
        )}
        {msg.media_url && msg.media_type === 'document' && (
           <button
              onClick={() => { onDownload && onDownload(msg); }}
              disabled={downloadingId === msg.id}
              className={`mb-2 w-full flex items-center gap-2 p-2 rounded-lg text-sm transition-colors disabled:opacity-50 ${msg.sender_type === 'client' ? 'bg-gray-100 dark:bg-gray-700 text-teal-700 dark:text-teal-400 hover:bg-gray-200 dark:hover:bg-gray-600' : 'bg-black/5 dark:bg-black/20 text-gray-800 dark:text-gray-100 hover:bg-black/10 dark:hover:bg-black/30'}`}
           >
              {downloadingId === msg.id ? <Loader2 size={18} className="animate-spin" /> : <FileText size={18} />}
              Descargar documento adjunto
              <Download size={14} className="ml-auto shrink-0" />
           </button>
        )}
        {msg.media_url && msg.media_type === 'pdf' && (
          <div className={`mb-2 rounded-lg border overflow-hidden ${msg.sender_type === 'client' ? 'border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950' : 'border-black/10 dark:border-white/15 bg-black/5 dark:bg-black/20'}`}>
            <div className="flex items-center gap-2 p-2.5">
              <div className={`p-2 rounded-lg shrink-0 ${msg.sender_type === 'client' ? 'bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400' : 'bg-rose-100 dark:bg-white/15 text-rose-600 dark:text-white'}`}>
                <FileText size={18} />
              </div>
              <span className={`text-sm font-medium truncate ${msg.sender_type === 'client' ? 'text-gray-800 dark:text-gray-100' : ''}`}>{msg.message_text || 'Documento PDF'}</span>
            </div>
            <div className={`flex flex-col border-t ${msg.sender_type === 'client' ? 'border-gray-200 dark:border-gray-700' : 'border-black/10 dark:border-white/15'}`}>
              <a
                href={msg.media_url}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex items-center justify-center gap-1.5 py-2 text-xs font-medium transition-colors ${msg.sender_type === 'client' ? 'text-teal-700 dark:text-teal-400 hover:bg-gray-100 dark:hover:bg-gray-800' : 'text-gray-800 dark:text-gray-100 hover:bg-black/5 dark:hover:bg-white/10'}`}
              >
                <Eye size={14} /> Visualizar
              </a>
              <div className={`h-px ${msg.sender_type === 'client' ? 'bg-gray-200 dark:bg-gray-700' : 'bg-black/10 dark:bg-white/15'}`} />
              <button
                onClick={() => { onDownload && onDownload(msg); }}
                disabled={downloadingId === msg.id}
                className={`flex items-center justify-center gap-1.5 py-2 text-xs font-medium transition-colors disabled:opacity-50 ${msg.sender_type === 'client' ? 'text-teal-700 dark:text-teal-400 hover:bg-gray-100 dark:hover:bg-gray-800' : 'text-gray-800 dark:text-gray-100 hover:bg-black/5 dark:hover:bg-white/10'}`}
              >
                {downloadingId === msg.id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Descargar
              </button>
            </div>
          </div>
        )}
        {msg.media_url && msg.media_type === 'audio' && (
          <div className="mb-2 flex items-center gap-1.5">
            <audio controls preload="metadata" src={msg.media_url} className="max-w-full h-10" style={{ width: 230 }} />
            <button
              onClick={() => { onDownload && onDownload(msg); }}
              disabled={downloadingId === msg.id}
              title="Descargar audio"
              className={`p-2 rounded-full transition-colors disabled:opacity-50 shrink-0 ${msg.sender_type === 'client' ? 'text-gray-500 hover:bg-gray-100' : 'text-gray-600 dark:text-gray-200 hover:bg-black/5 dark:hover:bg-white/10'}`}
            >
              {downloadingId === msg.id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            </button>
          </div>
        )}
        {msg.media_type === 'blocked_pdf' && (
          <div className="mb-2 flex items-start gap-2 p-3 rounded-lg bg-rose-50 dark:bg-rose-950 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400">
            <ShieldAlert size={18} className="shrink-0 mt-0.5" />
            <div className="text-xs">
              <span className="font-semibold block mb-0.5">PDF bloqueado por seguridad</span>
              No se guardó el archivo: el análisis detectó contenido potencialmente malicioso.
            </div>
          </div>
        )}
        {msg.deleted_reason && (
          // Placeholder de un archivo purgado por el admin (ver
          // server/services/moderacion.js: purgarArchivoMensaje). A
          // propósito NO se toca media_type al purgar (sigue siendo
          // 'image'/'video'/'audio'/'document'/'pdf' como antes, sólo se
          // limpia media_url), para poder mostrar acá qué tipo de archivo
          // era. Fondo bordó sólido, distinto del resto de los avisos del
          // chat, para que se note que fue una acción de moderación.
          <div className="mb-2 flex items-start gap-2 p-3 rounded-lg bg-red-950 border border-red-900 text-white">
            <ShieldOff size={18} className="shrink-0 mt-0.5" />
            <div className="text-xs">
              <span className="font-semibold block mb-0.5">{TIPO_ARCHIVO_LABELS[msg.media_type] || 'Archivo'} eliminado</span>
              {msg.deleted_reason}
            </div>
          </div>
        )}
        {!location && !msg.deleted_reason && msg.media_type !== 'pdf' && msg.media_type !== 'audio' && (msg.message_text || !msg.media_url) && (
          linkDeMaps ? (
            <MapsLinkPreview url={linkDeMaps} senderType={msg.sender_type} texto={msg.message_text} />
          ) : (
            <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{renderWhatsAppText(msg.message_text)}</p>
          )
        )}
        {msg.botones?.opciones?.length > 0 && (
          // Botones o lista que el bot mandó con este mensaje (ver
          // supabase/messages_botones.sql). Son sólo de referencia: en el CRM
          // no se pueden tocar, los toca el cliente en su WhatsApp.
          <div className="mt-2 flex flex-col gap-1" title={msg.botones_usado ? 'El cliente ya eligió una opción de este mensaje' : undefined}>
            {msg.botones.tipo === 'lista' ? (
              <>
                <span className="flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-black/5 dark:bg-white/10 text-xs font-semibold text-teal-700 dark:text-teal-300">
                  <List size={14} /> {msg.botones.boton || 'Ver opciones'}
                </span>
                <span className="text-[11px] text-gray-500 dark:text-gray-300/80">
                  Opciones: {msg.botones.opciones.map(o => o.titulo).join(' · ')}
                </span>
              </>
            ) : (
              msg.botones.opciones.map(o => (
                <span key={o.id} className="block text-center py-1.5 rounded-md bg-black/5 dark:bg-white/10 text-xs font-semibold text-teal-700 dark:text-teal-300">
                  {o.titulo}
                </span>
              ))
            )}
          </div>
        )}
        <div className="flex items-center justify-end gap-1 mt-1">
          <span className={`text-[10px] ${msg.sender_type === 'client' ? 'text-gray-400' : 'text-gray-500 dark:text-gray-300/80'}`}>
            {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          {statusIcon}
        </div>
        {msg.reaction_emoji && (
          <span
            className={`absolute -bottom-2 ${msg.sender_type === 'client' ? 'right-2' : 'left-2'} bg-white dark:bg-gray-800 rounded-full shadow px-1 text-sm border border-gray-200 dark:border-gray-600 leading-none`}
            title="Reacción del cliente"
          >
            {msg.reaction_emoji}
          </span>
        )}
      </div>
      {onReply && msg.wamid && (
        // Para los mensajes de la sucursal/bot (alineados a la derecha) el
        // botón va a la izquierda de la burbuja; para los del cliente, a la
        // derecha. Aparece al pasar el mouse por el mensaje.
        <button
          onClick={() => { onReply(msg); }}
          title="Responder a este mensaje"
          className={`p-1.5 rounded-full text-gray-500 dark:text-gray-400 bg-white/80 dark:bg-gray-800/80 shadow-sm hover:text-teal-600 dark:hover:text-teal-400 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shrink-0 ${msg.sender_type === 'client' ? '' : 'order-first'}`}
        >
          <Reply size={16} />
        </button>
      )}
      {(showTagControls || showPurgeControl) && (
        // Columna (no fila) a propósito: el botón de purga del admin queda
        // arriba de las marcas de comprobante/receta, como pidió el negocio,
        // en vez de mezclados lado a lado. items-start (no items-center): el
        // botón "Comprobante"/"Receta" expandido de AttachmentTagControls es
        // más ancho que el ícono solo de Trash2 — con center, ese ensanche
        // corría el eje del wrapper y desalineaba el tacho respecto al
        // ícono de la etiqueta. Con start, ambos quedan pegados al mismo
        // borde izquierdo sin importar cuánto se expanda el badge.
        <div className="flex flex-col items-start gap-1.5 shrink-0">
          {showPurgeControl && (
            <PurgeMediaControl msg={msg} onPurge={onPurgeFile} purging={purgingId === msg.id} />
          )}
          {showTagControls && (
            <AttachmentTagControls msg={msg} onTag={onTag} tagging={taggingId === msg.id} />
          )}
        </div>
      )}
    </div>
  );
}
