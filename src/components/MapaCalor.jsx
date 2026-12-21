import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
// MapLibre 6 busca su worker junto al módulo; empaquetado con Vite no queda ahí, así que se le indica.
import urlWorkerMapa from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { adminFetch } from '../lib/adminAuth';

// Mapa de calor de compras (Métricas y Estadísticas): una compra = un punto,
// en el lugar desde donde el cliente mandó su ubicación. Los datos salen de
// GET /api/metrics/mapa (server/services/metricasMapa.js). Sólo admin.
//
// Tiene su propio período (Semana / Mes / Año / Rango) para poder mirar el
// mapa por una ventana distinta a la del resto del panel. Arranca centrado en
// San Fernando del Valle de Catamarca.
//
// El mapa es vectorial (OpenFreeMap, gratis y sin clave) con un estilo propio
// en azul petróleo: calles y nombres de barrios, parques y montes en verde,
// agua más oscura, y sin comercios ni puntos de interés.

maplibregl.setWorkerUrl(urlWorkerMapa);

const CENTRO_POR_DEFECTO = { lat: -28.4696, lng: -65.7795, zoom: 13 };

const hoyAR = () => new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
const restarDias = (fecha, dias) => new Date(Date.parse(`${fecha}T12:00:00Z`) - dias * 86400000).toISOString().slice(0, 10);

const PERIODOS = [
  { id: 'semana', label: 'Semana', ayuda: 'Últimos 7 días', rango: () => ({ desde: restarDias(hoyAR(), 6), hasta: hoyAR() }) },
  { id: 'mes', label: 'Mes', ayuda: 'Este mes', rango: () => ({ desde: `${hoyAR().slice(0, 8)}01`, hasta: hoyAR() }) },
  { id: 'anio', label: 'Año', ayuda: 'Este año', rango: () => ({ desde: `${hoyAR().slice(0, 5)}01-01`, hasta: hoyAR() }) },
  { id: 'rango', label: 'Rango', ayuda: 'Elegí las fechas' }
];

// Colores del mapa.
const COLOR = {
  tierra: '#16293d',
  agua: '#08121f',
  parque: '#2a7a4b',
  monte: '#1b5236',
  pastizal: '#1d4c34',
  roca: '#34463f',
  arena: '#2b3a40',
  calle: '#2f4d6b',
  calleMayor: '#3f6489',
  textoLugar: '#a9cbe6',
  textoCalle: '#7ea6c9',
  halo: '#0e1d2e'
};

const CLASES_CALLE = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'track'];
const CLASES_CALLE_MAYOR = ['motorway', 'trunk', 'primary', 'secondary'];
const FUENTE_TEXTO = ['Noto Sans Regular'];

const ESTILO_MAPA = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    omt: {
      type: 'vector',
      url: 'https://tiles.openfreemap.org/planet',
      attribution: '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> &copy; OpenMapTiles, datos de OpenStreetMap'
    },
    compras: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }
  },
  layers: [
    { id: 'fondo', type: 'background', paint: { 'background-color': COLOR.tierra } },
    {
      id: 'cobertura', type: 'fill', source: 'omt', 'source-layer': 'landcover',
      paint: {
        'fill-color': ['match', ['get', 'class'],
          'wood', COLOR.monte, 'grass', COLOR.pastizal, 'farmland', COLOR.pastizal,
          'wetland', COLOR.monte, 'rock', COLOR.roca, 'sand', COLOR.arena, COLOR.tierra]
      }
    },
    {
      id: 'uso-verde', type: 'fill', source: 'omt', 'source-layer': 'landuse',
      filter: ['in', ['get', 'class'], ['literal', ['park', 'playground', 'garden', 'cemetery', 'pitch', 'recreation_ground', 'village_green', 'grass']]],
      paint: { 'fill-color': COLOR.parque }
    },
    { id: 'parques', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': COLOR.parque, 'fill-opacity': 0.9 } },
    { id: 'agua', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': COLOR.agua } },
    {
      id: 'rios', type: 'line', source: 'omt', 'source-layer': 'waterway',
      paint: { 'line-color': COLOR.agua, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1, 16, 4] }
    },
    {
      id: 'calles-menores', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 13,
      filter: ['all', ['in', ['get', 'class'], ['literal', CLASES_CALLE]], ['!', ['in', ['get', 'class'], ['literal', CLASES_CALLE_MAYOR]]]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': COLOR.calle, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.6, 16, 3] }
    },
    {
      id: 'calles-mayores', type: 'line', source: 'omt', 'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', CLASES_CALLE_MAYOR]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': COLOR.calleMayor, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.8, 16, 5] }
    },
    {
      id: 'rotulos-calles', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 14,
      filter: ['in', ['get', 'class'], ['literal', CLASES_CALLE]],
      layout: { 'text-field': ['get', 'name'], 'text-font': FUENTE_TEXTO, 'text-size': 11, 'symbol-placement': 'line' },
      paint: { 'text-color': COLOR.textoCalle, 'text-halo-color': COLOR.halo, 'text-halo-width': 1.5 }
    },
    {
      id: 'rotulos-lugares', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 10,
      filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'village', 'suburb', 'neighbourhood']]],
      layout: { 'text-field': ['get', 'name'], 'text-font': FUENTE_TEXTO, 'text-size': ['match', ['get', 'class'], 'city', 16, 'town', 14, 12], 'text-max-width': 8 },
      paint: { 'text-color': COLOR.textoLugar, 'text-halo-color': COLOR.halo, 'text-halo-width': 1.5 }
    }
  ]
};

// Calor de compras: amarillo → naranja → rojo, para que se vea sobre el fondo oscuro.
// Cada compra como un punto rojo (se agranda un poco al acercarse). Es una vista aparte de las zonas rojas.
const CAPA_PUNTOS = {
  id: 'puntos', type: 'circle', source: 'compras',
  layout: { visibility: 'none' },
  paint: {
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 4, 14, 6.5, 17, 10],
    'circle-color': '#ef4444',
    'circle-stroke-color': '#ffffff',
    'circle-stroke-width': 1.2,
    'circle-opacity': 0.95
  }
};

// Capa casi invisible, siempre activa, para poder pasar el cursor sobre cada compra
// (también en la vista de zonas rojas) y ver qué sucursal vendió.
const CAPA_HOVER = {
  id: 'puntos-hover', type: 'circle', source: 'compras',
  paint: {
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 5, 14, 7, 17, 10],
    'circle-color': '#000000',
    'circle-opacity': 0.01
  }
};

const CAPA_CALOR = {
  id: 'calor', type: 'heatmap', source: 'compras',
  paint: {
    'heatmap-weight': 1,
    'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 16, 1.5],
    'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 10, 16, 13, 32, 16, 70],
    // Zonas de calor: de amarillo suave en las zonas con pocas compras a rojo intenso donde hay más.
    'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'],
      0, 'rgba(250,204,21,0)', 0.15, 'rgba(250,204,21,0.5)', 0.4, 'rgba(249,115,22,0.8)',
      0.65, 'rgba(239,68,68,0.9)', 0.85, '#dc2626', 1, '#991b1b'],
    'heatmap-opacity': 0.85
  }
};

// Ícono de farmacia: cruz verde sobre círculo blanco (SVG, sin imágenes externas).
const crearIconoFarmacia = () => {
  const el = document.createElement('div');
  el.style.cssText = 'width:26px;height:26px;border-radius:50%;background:#fff;border:2px solid #15803d;box-shadow:0 2px 6px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;cursor:pointer';
  el.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="#15803d"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg>';
  return el;
};

const inputFecha = 'px-2 py-1.5 border border-gray-300 dark:border-gray-600 rounded-lg text-xs bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100';

export default function MapaCalor() {
  const [periodo, setPeriodo] = useState('mes');
  const [desde, setDesde] = useState(() => restarDias(hoyAR(), 29));
  const [hasta, setHasta] = useState(() => hoyAR());
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [mapaListo, setMapaListo] = useState(false);
  // 'calor' = zonas de calor (con puntos chicos); 'puntos' = un punto rojo por ubicación.
  const [vista, setVista] = useState('calor');
  const [envio, setEnvio] = useState('todas');
  const [sucursal, setSucursal] = useState('');
  const [listaSucursales, setListaSucursales] = useState([]);

  const contenedor = useRef(null);
  const mapa = useRef(null);
  const marcadores = useRef([]);
  const caja = useRef(null);
  // Tamaño del mapa, que se cambia arrastrando sus bordes (ancho null = todo el ancho disponible).
  const [tamano, setTamano] = useState({ ancho: null, alto: 384 });

  // Arrastrar el borde derecho, el inferior o la esquina para agrandar o achicar el mapa.
  const arrastrar = (modo) => (e) => {
    e.preventDefault();
    const inicio = { x: e.clientX, y: e.clientY, ancho: caja.current.offsetWidth, alto: caja.current.offsetHeight };
    const maxAncho = caja.current.parentElement.clientWidth;
    const limitar = (n, min, max) => Math.max(min, Math.min(max, n));
    const mover = (ev) => {
      setTamano(t => ({
        ancho: modo !== 'alto' ? limitar(inicio.ancho + ev.clientX - inicio.x, 320, maxAncho) : t.ancho,
        alto: modo !== 'ancho' ? limitar(inicio.alto + ev.clientY - inicio.y, 240, 1000) : t.alto
      }));
    };
    const soltar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      document.body.style.userSelect = '';
    };
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  };

  // Se muestra una vista u la otra, nunca las dos juntas: zonas rojas o puntos rojos.
  useEffect(() => {
    const m = mapa.current;
    if (!m || !mapaListo) return;
    const puntos = vista === 'puntos';
    m.setLayoutProperty('calor', 'visibility', puntos ? 'none' : 'visible');
    m.setLayoutProperty('puntos', 'visibility', puntos ? 'visible' : 'none');
  }, [vista, mapaListo]);

  // Al cambiar el tamaño de la caja, el mapa se reacomoda.
  useEffect(() => {
    if (!contenedor.current || !mapaListo) return undefined;
    const obs = new ResizeObserver(() => mapa.current?.resize());
    obs.observe(contenedor.current);
    return () => obs.disconnect();
  }, [mapaListo]);

  // Rango efectivo según el período elegido.
  const rango = periodo === 'rango'
    ? { desde, hasta }
    : PERIODOS.find(p => p.id === periodo).rango();

  useEffect(() => {
    if (periodo === 'rango' && (!desde || !hasta || desde > hasta)) return undefined;
    let cancelado = false;
    setCargando(true);
    setError('');
    const params = new URLSearchParams({ startDate: rango.desde, endDate: rango.hasta, envio });
    if (sucursal) params.set('sucursal', sucursal);
    adminFetch(`/api/metrics/mapa?${params}`)
      .then(r => r.json())
      .then(d => {
        if (cancelado) return;
        if (d.error) throw new Error(d.error);
        setDatos(d);
        if (Array.isArray(d.listaSucursales)) setListaSucursales(d.listaSucursales);
      })
      .catch(err => { if (!cancelado) setError(err.message || 'No se pudo cargar el mapa.'); })
      .finally(() => { if (!cancelado) setCargando(false); });
    return () => { cancelado = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodo, desde, hasta, envio, sucursal]);

  // El mapa se crea una sola vez. Zoom con la ruedita del mouse y con los botones + y −.
  useEffect(() => {
    const m = new maplibregl.Map({
      container: contenedor.current,
      style: ESTILO_MAPA,
      center: [CENTRO_POR_DEFECTO.lng, CENTRO_POR_DEFECTO.lat],
      zoom: CENTRO_POR_DEFECTO.zoom,
      minZoom: 10,
      maxZoom: 17,
      attributionControl: { compact: true }
    });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
    m.on('load', () => {
      // El calor va debajo de los nombres de calles y barrios.
      m.addLayer(CAPA_CALOR, 'rotulos-calles');
      m.addLayer(CAPA_PUNTOS);
      m.addLayer(CAPA_HOVER);
      // Al pasar el cursor por una compra: cartelito con la sucursal que vendió.
      const aviso = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10 });
      m.on('mousemove', 'puntos-hover', (e) => {
        const f = e.features?.[0];
        if (!f) return;
        m.getCanvas().style.cursor = 'pointer';
        aviso.setLngLat(f.geometry.coordinates.slice()).setText(`Vendió: ${f.properties.sucursal}`).addTo(m);
      });
      m.on('mouseleave', 'puntos-hover', () => {
        m.getCanvas().style.cursor = '';
        aviso.remove();
      });
      mapa.current = m;
      setMapaListo(true);
    });
    return () => {
      marcadores.current.forEach(mk => mk.remove());
      marcadores.current = [];
      mapa.current = null;
      setMapaListo(false);
      m.remove();
    };
  }, []);

  // Cada vez que cambian los datos (o el mapa termina de cargar), se redibuja.
  useEffect(() => {
    const m = mapa.current;
    if (!m || !mapaListo || !datos) return;
    const nombres = Object.fromEntries((datos.listaSucursales || []).map(s => [s.id, s.nombre]));
    m.getSource('compras').setData({
      type: 'FeatureCollection',
      features: (datos.puntos || []).map(([lat, lng, sucId]) => ({
        type: 'Feature',
        properties: { sucursal: nombres[sucId] || (sucId ? 'Sucursal eliminada' : 'Sin sucursal asignada') },
        geometry: { type: 'Point', coordinates: [lng, lat] }
      }))
    });
    marcadores.current.forEach(mk => mk.remove());
    marcadores.current = (datos.sucursales || []).map(sc => new maplibregl.Marker({ element: crearIconoFarmacia() })
      .setLngLat([sc.lng, sc.lat])
      .setPopup(new maplibregl.Popup({ offset: 17 }).setText(sc.nombre))
      .addTo(m));
    // Encuadra todas las farmacias; sin ninguna, queda en el centro de Catamarca.
    if (datos.sucursales?.length) {
      const limites = new maplibregl.LngLatBounds();
      datos.sucursales.forEach(sc => limites.extend([sc.lng, sc.lat]));
      m.fitBounds(limites, { padding: 60, maxZoom: 15, duration: 0 });
    } else {
      const c = datos.centro || CENTRO_POR_DEFECTO;
      m.jumpTo({ center: [c.lng, c.lat], zoom: c.zoom });
    }
  }, [datos, mapaListo]);

  const boton = (activo) => `px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
    activo
      ? 'bg-gray-800 text-white border-gray-800 dark:bg-gray-100 dark:text-gray-900 dark:border-gray-100'
      : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800'
  }`;

  return (
    <section className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-5 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Mapa de calor de compras</h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          Desde dónde compran los clientes: cada compra es un punto, y cuanto más rojo, más compras en esa zona. Solo aparecen las compras cuyo cliente mandó su ubicación.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex gap-1.5" role="group" aria-label="Período del mapa">
          {PERIODOS.map(p => (
            <button key={p.id} type="button" title={p.ayuda} onClick={() => setPeriodo(p.id)} className={boton(periodo === p.id)}>
              {p.label}
            </button>
          ))}
        </div>
        <div>
          <label htmlFor="mapa-envio" className="block text-[11px] text-gray-500 dark:text-gray-400 mb-1">Compras</label>
          <select id="mapa-envio" value={envio} onChange={(e) => setEnvio(e.target.value)} className={inputFecha}>
            <option value="todas">Todas</option>
            <option value="pago">Envío pago</option>
            <option value="gratis">Envío gratis</option>
          </select>
        </div>
        <div>
          <label htmlFor="mapa-sucursal" className="block text-[11px] text-gray-500 dark:text-gray-400 mb-1">Sucursal</label>
          <select id="mapa-sucursal" value={sucursal} onChange={(e) => setSucursal(e.target.value)} className={inputFecha}>
            <option value="">Todas las sucursales</option>
            {listaSucursales.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="mapa-vista" className="block text-[11px] text-gray-500 dark:text-gray-400 mb-1">Ver como</label>
          <select id="mapa-vista" value={vista} onChange={(e) => setVista(e.target.value)} className={inputFecha}>
            <option value="calor">Zonas rojas</option>
            <option value="puntos">Puntos</option>
          </select>
        </div>
        {periodo === 'rango' && (
          <>
            <div>
              <label htmlFor="mapa-desde" className="block text-[11px] text-gray-500 dark:text-gray-400 mb-1">Desde</label>
              <input id="mapa-desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className={inputFecha} />
            </div>
            <div>
              <label htmlFor="mapa-hasta" className="block text-[11px] text-gray-500 dark:text-gray-400 mb-1">Hasta</label>
              <input id="mapa-hasta" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className={inputFecha} />
            </div>
          </>
        )}
        <p className="text-xs text-gray-500 dark:text-gray-400 ml-auto">
          {cargando ? 'Cargando...' : datos
            ? `${datos.conUbicacion} de ${datos.totalCompras} compras con ubicación${datos.sinUbicacion ? ` (${datos.sinUbicacion} sin ubicación)` : ''}`
            : ''}
        </p>
      </div>

      {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      {periodo === 'rango' && desde > hasta && (
        <p className="text-xs text-rose-600 dark:text-rose-400">La fecha "Desde" no puede ser posterior a "Hasta".</p>
      )}

      <div>
        <div ref={caja} className="relative max-w-full" style={{ width: tamano.ancho ? `${tamano.ancho}px` : '100%', height: `${tamano.alto}px` }}>
          <div ref={contenedor} className="h-full w-full rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 z-0" />
          {datos && !cargando && datos.conUbicacion === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="bg-white/90 dark:bg-gray-900/90 text-xs text-gray-600 dark:text-gray-300 px-3 py-1.5 rounded-lg shadow">
                No hay compras con ubicación en este período
              </span>
            </div>
          )}
          {/* Bordes para agrandar o achicar el mapa arrastrando */}
          <div onPointerDown={arrastrar('ancho')} title="Arrastrá para cambiar el ancho" className="absolute top-3 bottom-4 -right-1 w-2.5 cursor-ew-resize z-10 rounded hover:bg-blue-500/40" />
          <div onPointerDown={arrastrar('alto')} title="Arrastrá para cambiar el alto" className="absolute left-3 right-4 -bottom-1 h-2.5 cursor-ns-resize z-10 rounded hover:bg-blue-500/40" />
          <div onPointerDown={arrastrar('ambos')} title="Arrastrá para cambiar el tamaño" className="absolute -right-1 -bottom-1 w-4 h-4 cursor-nwse-resize z-10 rounded-sm bg-gray-400/70 hover:bg-blue-500" />
        </div>
        <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1.5">Podés agrandar o achicar el mapa arrastrando el borde derecho, el inferior o la esquina.</p>
      </div>
    </section>
  );
}
