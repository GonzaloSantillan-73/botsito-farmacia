import { supabase } from '../supabase.js';
import { extraerCoordenadasDeUrl } from './mapsLocation.js';

// CRUD clásico de sucursales: se dan de alta directamente desde el panel de
// Administración, sin depender de ningún catálogo externo.
export const listarSucursales = async () => {
  console.log('🔍 [DEBUG-SERVICE-SUCURSALESADMIN] listarSucursales() — sin parámetros');

  console.log('📡 [DEBUG-SERVICE-SUCURSALESADMIN] Query Supabase → tabla: sucursales, operación: select (con join staff_users), order: orden, nombre');
  const { data, error } = await supabase
    .from('sucursales')
    .select('*, staff_users(id, username, created_at)')
    .order('orden')
    .order('nombre');
  console.log('📡 [DEBUG-SERVICE-SUCURSALESADMIN] Resultado query sucursales (select listado) — data:', data, 'error:', error);
  if (error) {
    console.error('❌ [DEBUG-SERVICE-SUCURSALESADMIN] listarSucursales() — error listando sucursales:', error);
    throw error;
  }
  const resultado = data || [];
  console.log('✅ [DEBUG-SERVICE-SUCURSALESADMIN] listarSucursales() — valor de retorno:', resultado);
  return resultado;
};

// undefined = no tocar la columna; vacío = desvincular.
const normalizarPlexId = (valor) => {
  if (valor === undefined) return undefined;
  if (valor === null || String(valor).trim() === '') return null;
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0) throw new Error('El ID de sucursal de Plex tiene que ser un número entero.');
  return id;
};

const errorDeGuardado = (error) => (
  error.code === '23505' && error.message?.includes('plex_sucursal_id')
    ? new Error('Ese ID de Plex ya está cargado en otra sucursal.')
    : error
);

export const crearSucursal = async ({ nombre, direccion, googleMapsUrl, plexSucursalId }) => {
  console.log('🔍 [DEBUG-SERVICE-SUCURSALESADMIN] crearSucursal() — parámetros recibidos:', { nombre, direccion, googleMapsUrl });

  if (!nombre?.trim()) {
    console.error('❌ [DEBUG-SERVICE-SUCURSALESADMIN] crearSucursal() — falta nombre');
    throw new Error('Ingresá el nombre de la sucursal.');
  }
  if (!direccion?.trim()) {
    console.error('❌ [DEBUG-SERVICE-SUCURSALESADMIN] crearSucursal() — falta dirección');
    throw new Error('Ingresá la dirección de la sucursal.');
  }
  if (!googleMapsUrl?.trim()) {
    console.error('❌ [DEBUG-SERVICE-SUCURSALESADMIN] crearSucursal() — falta Google Maps URL');
    throw new Error('Ingresá el Link de Google Maps de la sucursal.');
  }

  // El horario (abierta_24hs / horarios_dias) se carga aparte, desde el
  // modal dedicado "Editar horario" (ver SucursalHorarioModal.jsx) una vez
  // creada la sucursal: nace sin horario configurado (horarios_dias: {}) y
  // por lo tanto "cerrada" hasta que se le cargue uno.
  const payload = {
    nombre: nombre.trim(),
    direccion: direccion.trim(),
    google_maps_url: googleMapsUrl.trim()
  };
  const plexId = normalizarPlexId(plexSucursalId);
  if (plexId !== undefined) payload.plex_sucursal_id = plexId;

  // Las coordenadas se resuelven solas a partir del link de Maps (que ya es
  // obligatorio) para no pedirle al admin que cargue lat/lng a mano. Si no se
  // pueden resolver (link sin coordenadas embebidas, sin conexión, etc.) la
  // sucursal se crea igual; sólo que no va a entrar en las recomendaciones
  // por cercanía hasta que se corrija el link.
  console.log('🔍 [DEBUG-SERVICE-SUCURSALESADMIN] crearSucursal() — resolviendo coordenadas desde URL:', googleMapsUrl.trim());
  const coords = await extraerCoordenadasDeUrl(googleMapsUrl.trim()).catch((err) => {
    console.error('❌ [DEBUG-SERVICE-SUCURSALESADMIN] crearSucursal() — error resolviendo coordenadas (se continúa sin ellas):', err);
    return null;
  });
  console.log('🔍 [DEBUG-SERVICE-SUCURSALESADMIN] crearSucursal() — coordenadas resueltas:', coords);
  if (coords) {
    payload.latitud = coords.lat;
    payload.longitud = coords.lng;
  }

  console.log('📡 [DEBUG-SERVICE-SUCURSALESADMIN] Query Supabase → tabla: sucursales, operación: insert, valores:', payload);
  const { data, error } = await supabase
    .from('sucursales')
    .insert([payload])
    .select('*, staff_users(id, username, created_at)')
    .single();
  console.log('📡 [DEBUG-SERVICE-SUCURSALESADMIN] Resultado query sucursales (insert) — data:', data, 'error:', error);
  if (error) {
    console.error('❌ [DEBUG-SERVICE-SUCURSALESADMIN] crearSucursal() — error creando sucursal:', error);
    throw errorDeGuardado(error);
  }
  console.log('✅ [DEBUG-SERVICE-SUCURSALESADMIN] crearSucursal() — valor de retorno:', data);
  return data;
};

export const actualizarSucursal = async (id, { nombre, direccion, googleMapsUrl, plexSucursalId }) => {
  console.log('🔍 [DEBUG-SERVICE-SUCURSALESADMIN] actualizarSucursal() — parámetros recibidos:', { id, nombre, direccion, googleMapsUrl });

  if (!direccion?.trim()) {
    console.error('❌ [DEBUG-SERVICE-SUCURSALESADMIN] actualizarSucursal() — falta dirección');
    throw new Error('Ingresá la dirección de la sucursal.');
  }
  if (!googleMapsUrl?.trim()) {
    console.error('❌ [DEBUG-SERVICE-SUCURSALESADMIN] actualizarSucursal() — falta Google Maps URL');
    throw new Error('Ingresá el Link de Google Maps de la sucursal.');
  }

  // El horario se edita aparte, desde el modal dedicado "Editar horario"
  // (ver SucursalHorarioModal.jsx): esta llamada nunca lo toca.
  const updates = {
    direccion: direccion.trim(),
    google_maps_url: googleMapsUrl.trim()
  };
  if (nombre?.trim()) updates.nombre = nombre.trim();
  const plexId = normalizarPlexId(plexSucursalId);
  if (plexId !== undefined) updates.plex_sucursal_id = plexId;

  console.log('🔍 [DEBUG-SERVICE-SUCURSALESADMIN] actualizarSucursal() — resolviendo coordenadas desde URL:', googleMapsUrl.trim());
  const coords = await extraerCoordenadasDeUrl(googleMapsUrl.trim()).catch((err) => {
    console.error('❌ [DEBUG-SERVICE-SUCURSALESADMIN] actualizarSucursal() — error resolviendo coordenadas (se continúa sin ellas):', err);
    return null;
  });
  console.log('🔍 [DEBUG-SERVICE-SUCURSALESADMIN] actualizarSucursal() — coordenadas resueltas:', coords);
  if (coords) {
    updates.latitud = coords.lat;
    updates.longitud = coords.lng;
  }

  console.log('📡 [DEBUG-SERVICE-SUCURSALESADMIN] Query Supabase → tabla: sucursales, operación: update, filtro: id =', id, ', valores:', updates);
  const { data, error } = await supabase
    .from('sucursales')
    .update(updates)
    .eq('id', id)
    .select('*, staff_users(id, username, created_at)')
    .single();
  console.log('📡 [DEBUG-SERVICE-SUCURSALESADMIN] Resultado query sucursales (update) — data:', data, 'error:', error);
  if (error) {
    console.error('❌ [DEBUG-SERVICE-SUCURSALESADMIN] actualizarSucursal() — error actualizando sucursal:', error);
    throw errorDeGuardado(error);
  }
  console.log('✅ [DEBUG-SERVICE-SUCURSALESADMIN] actualizarSucursal() — valor de retorno:', data);
  return data;
};

// Prende/apaga la sucursal para el bot y el CRM. A diferencia de
// actualizarSucursal() (dirección, maps, horario), esto sólo toca la columna
// `activo`: es la única propiedad que le corresponde exclusivamente al admin
// (ver server/routes/staff.js, requireAdminRole aplicado a todo el router).
export const actualizarEstadoSucursal = async (id, activo) => {
  console.log('🔍 [DEBUG-SERVICE-SUCURSALESADMIN] actualizarEstadoSucursal() — parámetros recibidos:', { id, activo });

  console.log('📡 [DEBUG-SERVICE-SUCURSALESADMIN] Query Supabase → tabla: sucursales, operación: update (solo activo), filtro: id =', id, ', valores:', { activo });
  const { data, error } = await supabase
    .from('sucursales')
    .update({ activo })
    .eq('id', id)
    .select('*, staff_users(id, username, created_at)')
    .single();
  console.log('📡 [DEBUG-SERVICE-SUCURSALESADMIN] Resultado query sucursales (update estado) — data:', data, 'error:', error);
  if (error) {
    console.error('❌ [DEBUG-SERVICE-SUCURSALESADMIN] actualizarEstadoSucursal() — error actualizando estado:', error);
    throw error;
  }
  console.log('✅ [DEBUG-SERVICE-SUCURSALESADMIN] actualizarEstadoSucursal() — valor de retorno:', data);
  return data;
};

export const eliminarSucursal = async (id) => {
  console.log('🔍 [DEBUG-SERVICE-SUCURSALESADMIN] eliminarSucursal() — parámetros recibidos:', { id });

  console.log('📡 [DEBUG-SERVICE-SUCURSALESADMIN] Query Supabase → tabla: sucursales, operación: delete, filtro: id =', id);
  const { error } = await supabase.from('sucursales').delete().eq('id', id);
  console.log('📡 [DEBUG-SERVICE-SUCURSALESADMIN] Resultado query sucursales (delete) — error:', error);
  if (error) {
    console.error('❌ [DEBUG-SERVICE-SUCURSALESADMIN] eliminarSucursal() — error eliminando sucursal:', error);
    throw error;
  }
  console.log('✅ [DEBUG-SERVICE-SUCURSALESADMIN] eliminarSucursal() — completado sin valor de retorno (undefined)');
};
