import { supabase } from '../supabase.js';
import { extraerCoordenadasDeUrl, esLinkDeGoogleMaps } from './mapsLocation.js';

// Última ubicación que mandó el cliente, guardada en su ficha (clientes.
// ubicacion_*, ver supabase/ubicacion_cliente.sql). Una sola por cliente: cada
// ubicación nueva (la de WhatsApp o un link de Google Maps) reemplaza a la
// anterior, y el mensaje que tenía la marca anterior se desmarca.

// Coordenadas de un mensaje entrante del cliente: la ubicación nativa de
// WhatsApp (JSON en message_text) o un mensaje que es sólo un link de Maps.
// null si el mensaje no trae ubicación.
export const coordenadasDeMensajeEntrante = async ({ mediaType, texto }) => {
  if (mediaType === 'location') {
    try {
      const data = JSON.parse(texto);
      if (Number.isFinite(data?.lat) && Number.isFinite(data?.lng)) {
        return { lat: data.lat, lng: data.lng, label: data.name || data.address || null };
      }
    } catch { /* JSON inválido: sin ubicación */ }
    return null;
  }
  const limpio = (texto || '').trim();
  if (!/^https?:\/\/\S+$/i.test(limpio) || !esLinkDeGoogleMaps(limpio)) return null;
  const coords = await extraerCoordenadasDeUrl(limpio);
  return coords ? { lat: coords.lat, lng: coords.lng, label: null } : null;
};

export const guardarUltimaUbicacion = async ({ clientPhone, messageId, ubicacion }) => {
  const { data: ficha, error: fichaError } = await supabase
    .from('clientes').select('ubicacion_message_id').eq('client_phone', clientPhone).maybeSingle();
  if (fichaError) throw fichaError;

  const anterior = ficha?.ubicacion_message_id;
  if (anterior && anterior !== messageId) {
    await supabase.from('messages').update({ tagged_as: null }).eq('id', anterior).eq('tagged_as', 'ubicacion');
  }

  const ahora = new Date().toISOString();
  const { error } = await supabase.from('clientes').upsert({
    client_phone: clientPhone,
    ubicacion_lat: ubicacion.lat,
    ubicacion_lng: ubicacion.lng,
    ubicacion_label: ubicacion.label,
    ubicacion_message_id: messageId,
    ubicacion_at: ahora,
    updated_at: ahora
  }, { onConflict: 'client_phone' });
  if (error) throw error;

  await supabase.from('messages').update({ tagged_as: 'ubicacion' }).eq('id', messageId);
};
