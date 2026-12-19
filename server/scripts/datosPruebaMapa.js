// Datos de prueba para el mapa de calor de Métricas: ~400 compras repartidas por
// San Fernando del Valle de Catamarca, con zonas de más y de menos ventas.
//
//   node server/scripts/datosPruebaMapa.js cargar    -> crea las compras de prueba
//   node server/scripts/datosPruebaMapa.js borrar    -> las borra (y sólo ésas)
//
// Cada compra es una consulta (conversations, con client_lat/client_lng) más su
// pedido confirmado (pedidos_confirmados). Todas llevan el teléfono 54999900xxxx
// y el nombre "PRUEBA MAPA n" para poder encontrarlas y borrarlas.
//
// SEGURIDAD: sólo corre contra la base de PRUEBAS (EntornoPruebasCRM). Si el
// SUPABASE_URL del .env es otro (por ejemplo producción) se niega a escribir.

import { supabase } from '../supabase.js';

const REF_BASE_DE_PRUEBA = 'jcmpvpaytlgvirfdugwg';
const PREFIJO_TELEFONO = '54999900';
const CANTIDAD = 400;
const DIAS_ATRAS = 60;

if (!String(process.env.SUPABASE_URL || '').includes(REF_BASE_DE_PRUEBA)) {
  console.error('❌ Este script sólo corre contra la base de PRUEBAS. SUPABASE_URL no es la de pruebas; no se tocó nada.');
  process.exit(1);
}

// Zonas de la ciudad: peso = cuántas compras caen ahí; sigma = qué tan dispersas (grados);
// gratis = probabilidad de que la compra de esa zona haya tenido envío gratis (así hay
// zonas donde predomina el envío gratis y otras donde predomina el envío cobrado).
const ZONAS = [
  { nombre: 'Centro', lat: -28.4686, lng: -65.7795, peso: 55, sigma: 0.0035, gratis: 0.5 },
  { nombre: 'Norte / Choya', lat: -28.4500, lng: -65.7850, peso: 32, sigma: 0.006, gratis: 0.92 },
  { nombre: 'Oeste / Achachay', lat: -28.4700, lng: -65.8000, peso: 28, sigma: 0.005, gratis: 0.85 },
  { nombre: 'Sur / Luis Franco', lat: -28.4970, lng: -65.7870, peso: 24, sigma: 0.006, gratis: 0.12 },
  { nombre: 'Este / Los Ejidos', lat: -28.4650, lng: -65.7600, peso: 16, sigma: 0.006, gratis: 0.08 },
  { nombre: 'Sur-oeste / Valle Chico', lat: -28.5100, lng: -65.8040, peso: 11, sigma: 0.006, gratis: 0.1 },
  { nombre: 'Dispersas', lat: -28.4750, lng: -65.7850, peso: 10, sigma: 0.025, gratis: 0.5 }
];

const aleatorioNormal = () => {
  const u = 1 - Math.random();
  const v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

const elegirZona = () => {
  const total = ZONAS.reduce((s, z) => s + z.peso, 0);
  let r = Math.random() * total;
  for (const z of ZONAS) { r -= z.peso; if (r <= 0) return z; }
  return ZONAS[0];
};

const borrar = async () => {
  const { error: e1 } = await supabase.from('pedidos_confirmados').delete().like('client_phone', `${PREFIJO_TELEFONO}%`);
  if (e1) throw e1;
  const { error: e2 } = await supabase.from('conversations').delete().like('client_phone', `${PREFIJO_TELEFONO}%`);
  if (e2) throw e2;
  console.log('🧹 Compras de prueba del mapa borradas.');
};

const cargar = async () => {
  await borrar(); // para que cargar dos veces no duplique

  const { data: sucursales, error: sucError } = await supabase.from('sucursales').select('id').eq('activo', true);
  if (sucError) throw sucError;
  if (!sucursales?.length) throw new Error('No hay sucursales activas en la base de pruebas.');

  const conversaciones = [];
  const pedidos = [];
  const ahora = Date.now();

  for (let i = 1; i <= CANTIDAD; i++) {
    const zona = elegirZona();
    const lat = zona.lat + aleatorioNormal() * zona.sigma;
    const lng = zona.lng + aleatorioNormal() * zona.sigma;
    const fecha = new Date(ahora - Math.random() * DIAS_ATRAS * 86400000).toISOString();
    const telefono = `${PREFIJO_TELEFONO}${String(i).padStart(4, '0')}`;
    const subtotal = Math.round((6000 + Math.random() * 40000) / 100) * 100;
    const envioGratis = Math.random() < zona.gratis;
    const costoEnvio = envioGratis ? 0 : 1500;
    const id = crypto.randomUUID();

    conversaciones.push({
      id,
      client_phone: telefono,
      client_name: `PRUEBA MAPA ${i}`,
      status: 'finalizada',
      sale_status: 'concretada',
      sale_amount: subtotal + costoEnvio,
      sucursal_id: sucursales[Math.floor(Math.random() * sucursales.length)].id,
      client_lat: Number(lat.toFixed(6)),
      client_lng: Number(lng.toFixed(6)),
      created_at: fecha,
      updated_at: fecha
    });
    pedidos.push({
      conversation_id: id,
      client_phone: telefono,
      items: [{ nombre: 'Producto de prueba', cantidad: 1, precio_unitario: subtotal, subtotal }],
      subtotal,
      costo_envio: costoEnvio,
      envio_gratis: envioGratis,
      total: subtotal + costoEnvio,
      confirmed_at: fecha
    });
  }

  const { error: convError } = await supabase.from('conversations').insert(conversaciones);
  if (convError) throw convError;

  let { error: pedError } = await supabase.from('pedidos_confirmados').insert(pedidos);
  if (pedError && /envio_gratis/.test(pedError.message || '')) {
    ({ error: pedError } = await supabase.from('pedidos_confirmados').insert(pedidos.map(({ envio_gratis, ...resto }) => resto)));
  }
  if (pedError) throw pedError;

  const gratis = pedidos.filter(p => p.envio_gratis).length;
  console.log(`✅ Cargadas ${CANTIDAD} compras de prueba (${gratis} con envío gratis, ${CANTIDAD - gratis} con envío cobrado), de los últimos ${DIAS_ATRAS} días.`);
};

const modo = process.argv[2];
try {
  if (modo === 'cargar') await cargar();
  else if (modo === 'borrar') await borrar();
  else { console.error('Uso: node server/scripts/datosPruebaMapa.js cargar | borrar'); process.exit(1); }
  process.exit(0);
} catch (err) {
  console.error('❌ Error:', err.message || err);
  process.exit(1);
}
