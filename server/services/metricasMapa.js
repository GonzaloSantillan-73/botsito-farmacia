import { supabase } from '../supabase.js';
import { traerPorGruposDeIds } from './consultasEnGrupos.js';
import { getModoPrueba } from './appConfig.js';
import { traerPedidos, traerConversaciones, traerConsultasConVentaEditada, tipoEnvio } from './metricasPanel.js';
import { getSucursalesActivas } from './sucursales.js';

// Mapa de calor de Métricas: un punto por compra (pedido confirmado) en el
// rango, en el lugar desde donde el cliente mandó su ubicación. Mismos
// criterios que el resto del panel: el número de prueba queda afuera y, si el
// admin corrigió la venta a mano, sus pedidos del Cotizador no cuentan.
//
// De dónde sale la ubicación de cada compra (la primera que exista):
// 1. la última ubicación de WhatsApp que mandó en esa consulta (messages),
// 2. la que quedó en la consulta al pedir un humano (conversations.client_lat/lng),
// 3. la última guardada en la ficha del cliente (clientes.ubicacion_*).

const ultimos10 = (telefono) => String(telefono || '').replace(/\D/g, '').slice(-10);

// Argentina continental (con margen): descarta coordenadas rotas o en (0,0).
const coordenadaValida = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng) && lat <= -21 && lat >= -56 && lng >= -74 && lng <= -53;

// Centro del mapa: San Fernando del Valle de Catamarca, Argentina.
export const CENTRO_MAPA = { lat: -28.4696, lng: -65.7795, zoom: 13 };

// ~100 m de precisión: alcanza para ver las zonas y no manda domicilios exactos al navegador.
const redondear = (n) => Math.round(n * 1000) / 1000;

const num = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));

export const obtenerMapaCompras = async ({ startDate, endDate, envio = "todas", sucursal = "" } = {}) => {
  const [modoPrueba, ventasEditadas, pedidosTodos, conversacionesRango] = await Promise.all([
    getModoPrueba(),
    traerConsultasConVentaEditada(),
    traerPedidos(startDate, endDate),
    traerConversaciones(startDate, endDate)
  ]);
  const telPrueba = ultimos10(modoPrueba?.telefono);
  const esPrueba = (tel) => telPrueba.length === 10 && ultimos10(tel) === telPrueba;
  const pedidosValidos = pedidosTodos.filter(p => !esPrueba(p.client_phone) && !ventasEditadas.has(p.conversation_id));
  const pedidosConEnvio = pedidosValidos.filter(p => envio !== "pago" && envio !== "gratis" ? true : tipoEnvio(p) === envio);

  // Igual que el panel general: las ventas concretadas sin pedido guardado (no
  // usaron el Cotizador) también son compras. No tienen dato de envío, así que
  // sólo aparecen con "Todas".
  const consultasConPedido = new Set(pedidosValidos.map(p => p.conversation_id).filter(Boolean));
  const ventasSinPedido = envio !== "pago" && envio !== "gratis"
    ? conversacionesRango
        .filter(c => !esPrueba(c.client_phone) && c.sale_status === 'concretada' && !consultasConPedido.has(c.id) && c.sale_amount != null)
        .map(c => ({ conversation_id: c.id, client_phone: c.client_phone, sucursal_id: c.sucursal_id }))
    : [];
  const pedidos = [...pedidosConEnvio, ...ventasSinPedido];

  const convIds = [...new Set(pedidos.map(p => p.conversation_id).filter(Boolean))];
  const telefonos = [...new Set(pedidos.map(p => p.client_phone).filter(Boolean))];

  const [mensajes, conversaciones, fichas] = await Promise.all([
    convIds.length ? traerPorGruposDeIds(convIds, grupo => supabase
      .from('messages').select('id, conversation_id, message_text')
      .eq('media_type', 'location').eq('sender_type', 'client').in('conversation_id', grupo)
      .order('created_at', { ascending: false }).order('id')) : { data: [], error: null },
    convIds.length ? traerPorGruposDeIds(convIds, grupo => supabase
      .from('conversations').select('id, client_lat, client_lng, sucursal_id').in('id', grupo).order('id')) : { data: [], error: null },
    telefonos.length ? traerPorGruposDeIds(telefonos, grupo => supabase
      .from('clientes').select('client_phone, ubicacion_lat, ubicacion_lng').in('client_phone', grupo).order('client_phone')) : { data: [], error: null }
  ]);
  if (mensajes.error) throw mensajes.error;
  if (conversaciones.error) throw conversaciones.error;
  // Sin las columnas de la ficha (falta supabase/ubicacion_cliente.sql) el mapa sigue con las otras dos fuentes.
  const filasFichas = fichas.error ? [] : fichas.data;

  const porMensaje = new Map();
  for (const m of mensajes.data) {
    if (porMensaje.has(m.conversation_id)) continue; // vienen de la más nueva a la más vieja
    try {
      const d = JSON.parse(m.message_text);
      if (coordenadaValida(num(d?.lat), num(d?.lng))) porMensaje.set(m.conversation_id, [Number(d.lat), Number(d.lng)]);
    } catch { /* mensaje sin JSON válido */ }
  }
  const porConversacion = new Map();
  for (const c of conversaciones.data) {
    if (coordenadaValida(num(c.client_lat), num(c.client_lng))) porConversacion.set(c.id, [Number(c.client_lat), Number(c.client_lng)]);
  }
  const porFicha = new Map();
  for (const f of filasFichas) {
    if (coordenadaValida(num(f.ubicacion_lat), num(f.ubicacion_lng))) porFicha.set(f.client_phone, [Number(f.ubicacion_lat), Number(f.ubicacion_lng)]);
  }

  // Sucursal que vendió: la del pedido; si no la tiene, la de la consulta.
  const sucursalDeConv = new Map(conversaciones.data.map(c => [c.id, c.sucursal_id]));
  const sucursalDe = (p) => p.sucursal_id || sucursalDeConv.get(p.conversation_id) || null;
  const pedidosFiltrados = sucursal ? pedidos.filter(p => sucursalDe(p) === sucursal) : pedidos;

  const puntos = [];
  for (const p of pedidosFiltrados) {
    const punto = porMensaje.get(p.conversation_id) || porConversacion.get(p.conversation_id) || porFicha.get(p.client_phone);
    if (punto) puntos.push([redondear(punto[0]), redondear(punto[1]), sucursalDe(p)]);
  }

  // Farmacias que tienen usuario cargado (Usuarios de sucursales) y coordenadas,
  // para marcarlas en el mapa.
  const { data: usuarios, error: usuariosError } = await supabase.from('staff_users').select('sucursal_id');
  if (usuariosError) throw usuariosError;
  const conUsuario = new Set((usuarios || []).map(u => u.sucursal_id));
  const activas = await getSucursalesActivas().catch(() => []);
  const listaSucursales = activas.map(sc => ({ id: sc.id, nombre: sc.nombre }))
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
  const sucursales = activas
    .filter(sc => conUsuario.has(sc.id))
    .map(sc => ({ id: sc.id, nombre: sc.nombre, lat: num(sc.latitud), lng: num(sc.longitud) }))
    .filter(sc => coordenadaValida(sc.lat, sc.lng));

  return {
    centro: CENTRO_MAPA,
    sucursales,
    listaSucursales,
    totalCompras: pedidosFiltrados.length,
    conUbicacion: puntos.length,
    sinUbicacion: pedidosFiltrados.length - puntos.length,
    puntos
  };
};
