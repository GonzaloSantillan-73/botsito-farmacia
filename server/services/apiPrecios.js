// Cliente de la API de precios de Mi Farma (precio, promos y stock en vivo
// contra Plex). SOLO CONSULTA: acá no hay ningún POST/PUT/DELETE, y las
// credenciales quedan del lado del servidor (el navegador nunca las ve).
//
// Variables de entorno:
//   API_PRECIOS_URL        (opcional, por defecto la de abajo)
//   API_PRECIOS_CF_ID      Client ID del token de servicio de Cloudflare
//   API_PRECIOS_CF_SECRET  Client Secret del token de servicio
//   API_PRECIOS_CLAVE      Clave de la API (X-Api-Key)

const URL_POR_DEFECTO = 'https://api-precios.redmifarma.com.ar';

const consultar = async (ruta) => {
  // trim: un espacio o salto de línea pegado junto a la clave la invalida.
  const [API_PRECIOS_URL, API_PRECIOS_CF_ID, API_PRECIOS_CF_SECRET, API_PRECIOS_CLAVE] =
    ["API_PRECIOS_URL", "API_PRECIOS_CF_ID", "API_PRECIOS_CF_SECRET", "API_PRECIOS_CLAVE"]
      .map(k => process.env[k]?.trim());
  if (!API_PRECIOS_CF_ID || !API_PRECIOS_CF_SECRET || !API_PRECIOS_CLAVE) {
    throw new Error('Falta configurar las credenciales de la API de precios en el servidor.');
  }

  let res;
  try {
    res = await fetch(`${API_PRECIOS_URL || URL_POR_DEFECTO}${ruta}`, {
      headers: {
        'CF-Access-Client-Id': API_PRECIOS_CF_ID,
        'CF-Access-Client-Secret': API_PRECIOS_CF_SECRET,
        'X-Api-Key': API_PRECIOS_CLAVE
      },
      signal: AbortSignal.timeout(10000)
    });
  } catch (err) {
    console.error('[API PRECIOS] No se pudo conectar:', err.cause?.code || err.name);
    throw new Error('No se pudo conectar con la API de precios.');
  }

  if (!res.ok) {
    // cf-ray identifica el rechazo en Cloudflare (Security > Events / Access).
    console.error(`[API PRECIOS] HTTP ${res.status} en ${ruta} (cf-ray: ${res.headers.get("cf-ray") || "sin dato"})`);
    const motivos = {
      401: 'La clave de la API de precios es incorrecta.',
      403: 'Cloudflare rechazó las credenciales de la API de precios.',
      429: 'Demasiadas consultas a Plex. Esperá un minuto y probá de nuevo.',
      503: 'Plex no respondió. Probá de nuevo en unos segundos.'
    };
    throw new Error(motivos[res.status] || `La API de precios no está disponible (error ${res.status}).`);
  }

  return res.json().catch(() => {
    throw new Error('La API de precios devolvió una respuesta que no se pudo leer.');
  });
};

// Buscador de productos del carrito: devuelve precio, promos y stock en vivo.
export const buscarProductos = async (texto) => {
  const q = String(texto ?? '').trim().slice(0, 80);
  if (q.length < 3) return { resultados: [], hayMas: false };
  const { resultados = [], hayMas = false } = await consultar(`/productos?q=${encodeURIComponent(q)}`);
  return { resultados, hayMas };
};

// Stock por sucursal de varios productos (una consulta por producto). La API
// sólo devuelve las sucursales que tienen algo.
const MAXIMO_PRODUCTOS = 20;

export const stockPorProducto = async (ids) => {
  const unicos = [...new Set((Array.isArray(ids) ? ids : []).map(String))].filter(id => /^\d{1,20}$/.test(id));
  if (unicos.length === 0) throw new Error('No hay productos de Plex para consultar.');
  if (unicos.length > MAXIMO_PRODUCTOS) throw new Error(`Se pueden consultar hasta ${MAXIMO_PRODUCTOS} productos a la vez.`);
  const detalles = await Promise.all(unicos.map(id => consultar(`/productos/${id}/stock`)));
  return Object.fromEntries(unicos.map((id, i) => [id, detalles[i].sucursales || []]));
};

// La API no tiene un listado de sucursales: la única forma de conocer los ID y
// sus nombres es juntar los que aparecen en el detalle de stock de productos de
// mucha rotación (los que están en más sucursales).
const BUSQUEDAS = ['ibuprofeno', 'paracetamol', 'alcohol'];
const PRODUCTOS_POR_BUSQUEDA = 3;
const VIGENCIA_CACHE_MS = 10 * 60 * 1000;

let cache = { lista: null, desde: 0 };

export const listarSucursalesPlex = async () => {
  // Con la lista en memoria igual se consulta en vivo: "conexión exitosa"
  // tiene que reflejar que la API responde ahora.
  if (cache.lista && Date.now() - cache.desde < VIGENCIA_CACHE_MS) {
    await consultar('/salud');
    return cache.lista;
  }

  const busquedas = await Promise.all(BUSQUEDAS.map(texto => consultar(`/productos?q=${encodeURIComponent(texto)}`)));
  const productos = busquedas.flatMap(({ resultados = [] }) => resultados
    .filter(p => p.stock?.sucursalesConStock > 0)
    .sort((a, b) => b.stock.sucursalesConStock - a.stock.sucursalesConStock)
    .slice(0, PRODUCTOS_POR_BUSQUEDA));
  const detalles = await Promise.all(productos.map(p => consultar(`/productos/${encodeURIComponent(p.id)}/stock`)));

  const nombres = new Map(detalles.flatMap(d => d.sucursales || []).map(s => [Number(s.sucursalId), s.sucursal]));
  const lista = [...nombres].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.id - b.id);
  cache = { lista, desde: Date.now() };
  return lista;
};
