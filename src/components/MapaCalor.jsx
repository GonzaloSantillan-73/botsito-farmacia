import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { HeatLayer } from 'leaflet.heat';
import { adminFetch } from '../lib/adminAuth';

// Mapa de calor de compras (Métricas y Estadísticas): una compra = un punto,
// en el lugar desde donde el cliente mandó su ubicación. Los datos salen de
// GET /api/metrics/mapa (server/services/metricasMapa.js). Sólo admin.
//
// Tiene su propio período (Semana / Mes / Año / Rango) para poder mirar el
// mapa por una ventana distinta a la del resto del panel. Arranca centrado en
// San Fernando del Valle de Catamarca.

const CENTRO_POR_DEFECTO = { lat: -28.4696, lng: -65.7795, zoom: 13 };

const hoyAR = () => new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
const restarDias = (fecha, dias) => new Date(Date.parse(`${fecha}T12:00:00Z`) - dias * 86400000).toISOString().slice(0, 10);

const PERIODOS = [
  { id: 'semana', label: 'Semana', ayuda: 'Últimos 7 días', rango: () => ({ desde: restarDias(hoyAR(), 6), hasta: hoyAR() }) },
  { id: 'mes', label: 'Mes', ayuda: 'Este mes', rango: () => ({ desde: `${hoyAR().slice(0, 8)}01`, hasta: hoyAR() }) },
  { id: 'anio', label: 'Año', ayuda: 'Este año', rango: () => ({ desde: `${hoyAR().slice(0, 5)}01-01`, hasta: hoyAR() }) },
  { id: 'rango', label: 'Rango', ayuda: 'Elegí las fechas' }
];

// Ícono de farmacia: cruz verde sobre círculo blanco (SVG, sin imágenes externas).
const iconoFarmacia = L.divIcon({
  className: '',
  iconSize: [46, 46],
  iconAnchor: [23, 23],
  popupAnchor: [0, -23],
  html: '<div style="width:46px;height:46px;border-radius:50%;background:#fff;border:3px solid #15803d;box-shadow:0 2px 6px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center"><svg width="28" height="28" viewBox="0 0 24 24" fill="#15803d"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg></div>'
});

const inputFecha = 'px-2 py-1.5 border border-gray-300 dark:border-gray-600 rounded-lg text-xs bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100';

export default function MapaCalor() {
  const [periodo, setPeriodo] = useState('mes');
  const [desde, setDesde] = useState(() => restarDias(hoyAR(), 29));
  const [hasta, setHasta] = useState(() => hoyAR());
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const contenedor = useRef(null);
  const mapa = useRef(null);
  const capaCalor = useRef(null);
  const capaFarmacias = useRef(null);

  // Rango efectivo según el período elegido.
  const rango = periodo === 'rango'
    ? { desde, hasta }
    : PERIODOS.find(p => p.id === periodo).rango();

  useEffect(() => {
    if (periodo === 'rango' && (!desde || !hasta || desde > hasta)) return undefined;
    let cancelado = false;
    setCargando(true);
    setError('');
    const params = new URLSearchParams({ startDate: rango.desde, endDate: rango.hasta });
    adminFetch(`/api/metrics/mapa?${params}`)
      .then(r => r.json())
      .then(d => {
        if (cancelado) return;
        if (d.error) throw new Error(d.error);
        setDatos(d);
      })
      .catch(err => { if (!cancelado) setError(err.message || 'No se pudo cargar el mapa.'); })
      .finally(() => { if (!cancelado) setCargando(false); });
    return () => { cancelado = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodo, desde, hasta]);

  // El mapa se crea una sola vez.
  useEffect(() => {
    // Zoom con la ruedita del mouse (y con los botones + y −).
    const m = L.map(contenedor.current, { scrollWheelZoom: true })
      .setView([CENTRO_POR_DEFECTO.lat, CENTRO_POR_DEFECTO.lng], CENTRO_POR_DEFECTO.zoom);
    // Mapa base limpio (Esri gris oscuro, sin clave): sin comercios ni puntos
    // de interés, solo calles y barrios, para que se vean nada más que las
    // farmacias. (CARTO y OpenStreetMap estándar traen comercios o piden clave.)
    // El filtro lo tiñe de azul petróleo, parecido al modo oscuro de Google Maps.
    const base = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas';
    L.tileLayer(`${base}/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`, {
      minZoom: 11,
      maxZoom: 16,
      attribution: 'Tiles &copy; Esri'
    }).addTo(m);
    L.tileLayer(`${base}/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`, { minZoom: 11, maxZoom: 16 }).addTo(m);
    m.getPane('tilePane').style.filter = 'sepia(1) hue-rotate(160deg) saturate(2.1) brightness(.85) contrast(1.2)';
    mapa.current = m;
    capaFarmacias.current = L.layerGroup().addTo(m);
    // Calor en tonos cálidos (amarillo → naranja → rojo) para que se vea sobre el fondo oscuro.
    capaCalor.current = new HeatLayer([], {
      radius: 24, blur: 18, maxZoom: 16, minOpacity: 0.4,
      gradient: { 0.3: '#fde047', 0.6: '#f97316', 1: '#ef4444' }
    }).addTo(m);
    return () => {
      m.remove();
      mapa.current = null; capaCalor.current = null; capaFarmacias.current = null;
    };
  }, []);

  // Cada vez que cambian los datos, se redibuja el calor.
  useEffect(() => {
    if (!capaCalor.current || !datos) return;
    capaCalor.current.setLatLngs((datos.puntos || []).map(([lat, lng]) => [lat, lng, 0.5]));
    capaFarmacias.current?.clearLayers();
    for (const sc of datos.sucursales || []) {
      L.marker([sc.lat, sc.lng], { icon: iconoFarmacia, title: sc.nombre }).bindPopup(sc.nombre).addTo(capaFarmacias.current);
    }
    // Encuadra todas las farmacias; sin ninguna, queda en el centro de Catamarca.
    const farmacias = (datos.sucursales || []).map(sc => [sc.lat, sc.lng]);
    if (farmacias.length) {
      mapa.current.fitBounds(farmacias, { padding: [50, 50], maxZoom: 15 });
    } else {
      const c = datos.centro || CENTRO_POR_DEFECTO;
      mapa.current.setView([c.lat, c.lng], c.zoom);
    }
  }, [datos]);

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

      <div className="relative">
        <div ref={contenedor} className="h-96 w-full rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 z-0" />
        {datos && !cargando && datos.conUbicacion === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="bg-white/90 dark:bg-gray-900/90 text-xs text-gray-600 dark:text-gray-300 px-3 py-1.5 rounded-lg shadow">
              No hay compras con ubicación en este período
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
