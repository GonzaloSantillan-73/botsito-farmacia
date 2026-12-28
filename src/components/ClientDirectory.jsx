import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useCapaEsc } from '../lib/teclado';
import { Users, Search, ArrowLeft, ArrowUpDown, History, List, AlertTriangle, Filter, RefreshCw } from 'lucide-react';
import { formatPhone } from '../lib/formatPhone';
import { recortarNombre } from '../lib/recortarNombre';
import { adminFetch, isAdminRole } from '../lib/adminAuth';
import { supabase } from '../lib/supabase';
import { ESTADOS_HISTORIAL } from './Sidebar';
import ClientHistoryList from './ClientHistoryList';
import StarRating from './StarRating';
import Paginador, { usePaginacion } from './Paginador';

const SORT_OPTIONS = [
  { value: 'recent', label: 'Fecha (más reciente)' },
  { value: 'name', label: 'Nombre (A-Z)' },
  { value: 'interactions', label: 'Interacciones (más primero)' },
  { value: 'rating', label: 'Calificación (mejor primero)' }
];

const ordenarClientes = (clients, sortBy) => {
  const sorted = [...clients];
  switch (sortBy) {
    case 'name':
      return sorted.sort((a, b) => (a.real_name || a.client_name || '').localeCompare(b.real_name || b.client_name || ''));
    case 'interactions':
      return sorted.sort((a, b) => b.total - a.total);
    case 'rating':
      return sorted.sort((a, b) => (b.avgRating ?? -1) - (a.avgRating ?? -1));
    case 'recent':
    default:
      return sorted.sort((a, b) => new Date(b.lastContact) - new Date(a.lastContact));
  }
};

const formatDateTime = (iso) =>
  new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });


// estadoGuardado: cómo estaba el Directorio cuando se abrió un chat desde acá
// (pestaña, cliente abierto, fechas, filtros, búsqueda y posición de la
// lista). Al volver del chat (← o al eliminarlo) se restaura tal cual, ver
// App.jsx. onOpenConversation(conv, estado) recibe ese estado.
export default function ClientDirectory({ onOpenConversation, estadoGuardado = null }) {
  const g = estadoGuardado || {};
  // Contenedores con barra de desplazamiento (lista general y ficha de un
  // cliente), para guardar y restaurar la posición.
  const listaScrollRef = useRef(null);
  const fichaScrollRef = useRef(null);
  // Página y filas por página de cada lista, para restaurarlas al volver de un chat.
  const paginaListaRef = useRef(g.paginaLista || null);
  const paginaHistorialRef = useRef(g.paginaHistorial || null);
  const paginaFichaRef = useRef(g.paginaFicha || null);
  const [scrollPendiente, setScrollPendiente] = useState(() => (g.scrollTop != null ? g.scrollTop : null));
  const [busquedaHistorial, setBusquedaHistorial] = useState(g.busquedaHistorial || '');
  const [conversations, setConversations] = useState([]);
  // A diferencia de `conversations` (una fila por CONSULTA, con el
  // client_phone tal cual quedó en esa sesión — ver "Historial de
  // Consultas"), `clients` es el registro maestro de PERSONAS que arma el
  // backend a partir de la tabla `clientes` (ver obtenerListaClientesDirectorio
  // en server/services/clientDirectory.js): el client_phone que trae cada
  // fila es el vigente en la ficha, no un agrupado de conversaciones armado
  // acá. No hay que recalcularlo en el frontend.
  const [clients, setClients] = useState([]);
  // Errores por sección (no un solo error general): el backend puede traer
  // bien una pestaña y fallar la otra (ver Promise.allSettled en
  // server/routes/clientDirectory.js) — por ejemplo, si falta correr alguna
  // migración de supabase/*.sql. Mostrar el mensaje real acá evita que una
  // falla se disfrace de "no hay datos" sin ninguna pista de qué pasó.
  const [errors, setErrors] = useState({ conversations: null, clients: null });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(g.search || '');
  const [selectedPhone, setSelectedPhone] = useState(g.selectedPhone || null);
  const [sortBy, setSortBy] = useState(g.sortBy || 'recent');
  // Sub-pestaña de la vista general (no aplica a la ficha de un cliente
  // puntual): arranca en el historial de consultas, como pidió el negocio.
  const [vista, setVista] = useState(g.vista || 'historial');
  // Filtro de origen para "Historial de Consultas", sólo para el admin (el
  // staff ya ve nada más su propia sucursal + bot sin asignar, filtrar no le
  // aporta nada): 'todas' | 'bot' (sucursal_id null) | <sucursal_id>.
  const [sucursalFiltro, setSucursalFiltro] = useState(g.sucursalFiltro || 'todas');
  const [refreshing, setRefreshing] = useState(false);
  // Fechas del Historial de Consultas: arranca en el día de hoy (hora
  // Argentina) para no traer todas las consultas de la historia en cada
  // carga. El servidor filtra por estas fechas (ver clientDirectory.js).
  const [fechas, setFechas] = useState(() => {
    if (g.fechas) return g.fechas;
    const hoy = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
    return { desde: hoy, hasta: hoy };
  });
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  // Todas las consultas del cliente abierto en la ficha (ver más abajo).
  const [historialCliente, setHistorialCliente] = useState([]);
  const [cargandoCliente, setCargandoCliente] = useState(false);

  // El filtrado por sucursal para el staff lo aplica el backend a partir
  // del sucursalId del JWT (ver server/routes/clientDirectory.js): acá no
  // se manda ni se puede forzar ninguna sucursal, evitando fugas entre
  // sucursales aunque se manipule el request. Se usa tanto en la carga
  // inicial como en el botón "Actualizar" del header.
  const fetchDirectory = useCallback(() => {
    const params = new URLSearchParams();
    if (fechas.desde) params.set('desde', fechas.desde);
    if (fechas.hasta) params.set('hasta', fechas.hasta);
    return adminFetch(`/api/admin/client-directory/conversations${params.toString() ? `?${params}` : ''}`)
      .then(res => res.json())
      .then(({ conversations: data, clients: clientsData, errors: sectionErrors }) => {
        setConversations(data || []);
        setClients(clientsData || []);
        if (sectionErrors?.conversations) console.error('❌ [DEBUG-COMPONENT-ClientDirectory] error cargando conversations:', sectionErrors.conversations);
        if (sectionErrors?.clients) console.error('❌ [DEBUG-COMPONENT-ClientDirectory] error cargando clients:', sectionErrors.clients);
        setErrors({ conversations: sectionErrors?.conversations || null, clients: sectionErrors?.clients || null });
      })
      .catch((err) => {
        console.error('❌ [DEBUG-COMPONENT-ClientDirectory] excepción en fetch conversations:', err);
        setErrors({ conversations: 'No se pudo conectar con el servidor.', clients: 'No se pudo conectar con el servidor.' });
      });
  }, [fechas]);

  // Se vuelve a pedir cada vez que cambian las fechas del historial.
  useEffect(() => {
    setCargandoHistorial(true);
    fetchDirectory().finally(() => { setLoading(false); setCargandoHistorial(false); });
  }, [fetchDirectory]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchDirectory().finally(() => setRefreshing(false));
  };

  // El nombre/DNI de un cliente puede cambiar mientras esta vista ya está
  // montada (el bot lo registra por primera vez, o un operador lo corrige
  // desde ValidationPanel.jsx en otra pestaña de la app): sin esto, tanto
  // "Lista de Clientes" (nombre + DNI) como "Historial de Consultas"
  // (nombre) quedaban mostrando el dato viejo hasta recargar la página.
  useEffect(() => {
    const channel = supabase.channel('client-directory-clientes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'clientes' },
        (payload) => {
          if (payload.eventType === 'DELETE') return;
          const phone = payload.new?.client_phone;
          if (!phone) return;
          const nombre = payload.new?.nombre_completo || null;
          const dni = payload.new?.dni || null;
          setClients(prev => prev.map(cl => cl.client_phone === phone ? { ...cl, real_name: nombre, dni } : cl));
          setConversations(prev => prev.map(c => c.client_phone === phone ? { ...c, real_name: nombre } : c));
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  const historialConsultas = conversations
    .filter(c => c?.client_phone && ESTADOS_HISTORIAL.includes(c.status));

  // Sucursales que efectivamente aparecen en el historial cargado (no todas
  // las que existan: no tiene sentido ofrecer una sucursal sin ninguna
  // consulta en este listado), para armar las opciones del filtro del admin.
  const sucursalesEnHistorial = Object.values(
    historialConsultas.reduce((acc, c) => {
      if (c.sucursal_id && c.sucursal_actual?.nombre) acc[c.sucursal_id] = { id: c.sucursal_id, nombre: c.sucursal_actual.nombre };
      return acc;
    }, {})
  ).sort((a, b) => a.nombre.localeCompare(b.nombre));

  const historialFiltrado = historialConsultas.filter(c => {
    if (sucursalFiltro === 'todas') return true;
    if (sucursalFiltro === 'bot') return !c.sucursal_id;
    return c.sucursal_id === sucursalFiltro;
  });

  const filteredClients = clients.filter(cl => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (cl.real_name || cl.client_name)?.toLowerCase().includes(q) || cl.client_phone?.toLowerCase().includes(q);
  });

  const sortedClients = ordenarClientes(filteredClients, sortBy);
  const pagClientes = usePaginacion(sortedClients, {
    inicial: g.paginaLista,
    onChange: (p) => { paginaListaRef.current = p; },
    pausado: loading
  });

  const selectedClient = selectedPhone ? clients.find(c => c.client_phone === selectedPhone) : null;
  // El detalle de un cliente sí necesita sus consultas una por una (para el
  // historial de abajo): salen del mismo `conversations` ya cargado (el
  // client_phone de cada consulta es el snapshot de esa sesión, sin pisar),
  // filtradas contra TODOS los teléfonos que tuvo esta persona (no sólo el
  // vigente): si migró de número, sus consultas viejas se quedaron con el
  // client_phone de entonces — `telefonos` (vigente + históricos) es lo que
  // arma obtenerListaClientesDirectorio en el backend.
  //
  // Se piden aparte al servidor (todas, sin importar las fechas del
  // Historial de Consultas, que arranca en el día de hoy): antes salían de
  // `conversations`, que ahora viene acotado por esas fechas.
  const telefonosCliente = selectedClient ? selectedClient.telefonos.join(',') : '';
  useEffect(() => {
    if (!telefonosCliente) {
      setHistorialCliente([]);
      return;
    }
    let cancelado = false;
    setCargandoCliente(true);
    Promise.all(telefonosCliente.split(',').map(tel =>
      adminFetch(`/api/admin/client-directory/history?clientPhone=${encodeURIComponent(tel)}`)
        .then(res => res.json())
        .then(d => d.conversations || [])
    ))
      .then(listas => {
        if (cancelado) return;
        const porId = new Map();
        listas.flat().forEach(c => porId.set(c.id, c));
        setHistorialCliente([...porId.values()]);
      })
      .catch(err => console.error('❌ [DEBUG-COMPONENT-ClientDirectory] error cargando el historial del cliente:', err))
      .finally(() => { if (!cancelado) setCargandoCliente(false); });
    return () => { cancelado = true; };
  }, [telefonosCliente]);
  const selectedClientConversations = [...historialCliente].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  // Abre un chat recordando cómo estaba el Directorio, para volver igual.
  const abrirConversacion = (conv) => {
    if (!onOpenConversation) return;
    const contenedor = selectedPhone ? fichaScrollRef.current : listaScrollRef.current;
    onOpenConversation(conv, {
      vista, selectedPhone, fechas, sucursalFiltro, sortBy, search, busquedaHistorial,
      paginaLista: paginaListaRef.current, paginaHistorial: paginaHistorialRef.current, paginaFicha: paginaFichaRef.current,
      scrollTop: contenedor ? contenedor.scrollTop : 0
    });
  };

  // Restaura la posición de la lista una sola vez, cuando ya cargó todo lo
  // que se ve (si no, el contenido todavía no tiene alto y no hay a dónde bajar).
  const contenidoListo = !loading && !(selectedPhone ? cargandoCliente : cargandoHistorial);
  useEffect(() => {
    if (scrollPendiente == null || !contenidoListo) return;
    const contenedor = selectedPhone ? fichaScrollRef.current : listaScrollRef.current;
    if (!contenedor) return;
    requestAnimationFrame(() => { contenedor.scrollTop = scrollPendiente; });
    setScrollPendiente(null);
  }, [scrollPendiente, contenidoListo, selectedPhone]);

  // Esc en la ficha de un cliente vuelve a la lista.
  useCapaEsc(!!selectedClient, () => setSelectedPhone(null), { modal: false, nivel: 1 });

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#f0f2f5] dark:bg-gray-900 text-gray-400 dark:text-gray-500 text-sm">
        Cargando directorio de clientes...
      </div>
    );
  }

  // --- Vista de detalle de un cliente ---
  if (selectedClient) {
    return (
      <div className="flex-1 flex flex-col bg-[#f0f2f5] dark:bg-gray-900 overflow-hidden">
        <div className="px-6 py-4 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 flex items-center gap-3 shrink-0">
          <button onClick={() => { setSelectedPhone(null); }} className="p-2 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors">
            <ArrowLeft size={20} />
          </button>
          <div className="min-w-0">
            <h2 className="font-bold text-gray-900 dark:text-gray-100 truncate" title={selectedClient.real_name || selectedClient.client_name || undefined}>{recortarNombre(selectedClient.real_name || selectedClient.client_name) || formatPhone(selectedClient.client_phone)}</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">{formatPhone(selectedClient.client_phone)}</p>
          </div>
        </div>

        <div ref={fichaScrollRef} className="flex-1 overflow-y-auto scrollbar-thin p-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
              <div className="text-2xl font-bold text-gray-900 dark:text-gray-100">{selectedClient.total}</div>
              <div className="text-xs text-gray-500 dark:text-gray-400 uppercase font-medium mt-1">Interacciones</div>
            </div>
            <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
              <div className="text-2xl font-bold">
                {selectedClient.avgRating != null ? (
                  <StarRating value={selectedClient.avgRating.toFixed(1)} type="atencion" size={16} className="text-2xl font-bold" />
                ) : (
                  <span className="text-gray-900 dark:text-gray-100">—</span>
                )}
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400 uppercase font-medium mt-1">Calificación de atención</div>
            </div>
            <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
              <div className="text-2xl font-bold">
                {selectedClient.avgProductRating != null ? (
                  <StarRating value={selectedClient.avgProductRating.toFixed(1)} type="producto" size={16} className="text-2xl font-bold" />
                ) : (
                  <span className="text-gray-900 dark:text-gray-100">—</span>
                )}
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400 uppercase font-medium mt-1">Calificación de producto</div>
            </div>
            <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
              <div className="text-sm font-bold text-gray-900 dark:text-gray-100">{formatDateTime(selectedClient.lastContact)}</div>
              <div className="text-xs text-gray-500 dark:text-gray-400 uppercase font-medium mt-1">Último contacto</div>
            </div>
          </div>

          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Historial de consultas</h3>
          <ClientHistoryList
            conversations={selectedClientConversations}
            loading={cargandoCliente}
            onSelect={abrirConversacion}
            emptyMessage="Este cliente todavía no tiene consultas."
            paginar
            paginacionInicial={g.paginaFicha}
            onPaginacionChange={(p) => { paginaFichaRef.current = p; }}
          />
        </div>
      </div>
    );
  }

  // --- Vista de lista general ---
  return (
    <div className="flex-1 flex flex-col bg-[#f0f2f5] dark:bg-gray-900 overflow-hidden">
      <div className="px-6 py-4 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 shrink-0">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <Users size={20} className="text-teal-600 dark:text-teal-400" /> Directorio de Clientes
          </h2>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            title="Actualizar"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium transition-colors disabled:opacity-50 shrink-0"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            {refreshing ? 'Actualizando...' : 'Actualizar'}
          </button>
        </div>

        <div className="flex bg-gray-100 dark:bg-gray-800 rounded-lg p-1 gap-1 w-fit mb-3">
          <button
            onClick={() => { setVista('historial'); }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${vista === 'historial' ? 'bg-white dark:bg-gray-900 text-teal-700 dark:text-teal-400 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}
          >
            <History size={14} /> Historial de Consultas
          </button>
          <button
            onClick={() => { setVista('lista'); }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${vista === 'lista' ? 'bg-white dark:bg-gray-900 text-teal-700 dark:text-teal-400 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}
          >
            <List size={14} /> Lista de Clientes
          </button>
        </div>

        {vista === 'historial' && isAdminRole() && (
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              <select
                value={sucursalFiltro}
                onChange={(e) => { setSucursalFiltro(e.target.value); }}
                className="pl-8 pr-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-800 dark:text-gray-100 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 appearance-none"
              >
                <option value="todas">Todas las sucursales</option>
                <option value="bot">Bot (sin sucursal asignada)</option>
                {sucursalesEnHistorial.map(s => (
                  <option key={s.id} value={s.id}>{s.nombre}</option>
                ))}
              </select>
              <Filter className="absolute left-2.5 top-2.5 text-gray-400 dark:text-gray-500 pointer-events-none" size={16} />
            </div>
          </div>
        )}

        {vista === 'lista' && (
          <div className="flex items-center gap-3">
            <div className="relative max-w-sm flex-1">
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); }}
                placeholder="Buscar por nombre o teléfono..."
                className="w-full pl-9 pr-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-800 dark:text-gray-100 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
              />
              <Search className="absolute left-3 top-2.5 text-gray-400 dark:text-gray-500" size={16} />
            </div>
            <div className="relative shrink-0">
              <select
                value={sortBy}
                onChange={(e) => { setSortBy(e.target.value); }}
                className="pl-8 pr-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-800 dark:text-gray-100 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 appearance-none"
              >
                {SORT_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              <ArrowUpDown className="absolute left-2.5 top-2.5 text-gray-400 dark:text-gray-500 pointer-events-none" size={16} />
            </div>
            <span className="text-xs font-semibold text-gray-600 dark:text-gray-300 tabular-nums whitespace-nowrap">
              {sortedClients.length.toLocaleString('es-AR')} {sortedClients.length === 1 ? 'cliente' : 'clientes'}
            </span>
          </div>
        )}
      </div>

      {/* Sin padding (p-0): las pestañas "Historial de Consultas" y "Lista de
          Clientes" aprovechan todo el ancho y alto disponible. */}
      <div ref={listaScrollRef} className="flex-1 overflow-y-auto scrollbar-thin p-0 flex flex-col">
        {(vista === 'historial' ? errors.conversations : errors.clients) && (
          <div className="m-3 flex items-start gap-2 p-3 rounded-lg bg-rose-50 dark:bg-rose-950 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 text-sm">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">No se pudo cargar esta sección.</p>
              <p className="text-xs opacity-90">{vista === 'historial' ? errors.conversations : errors.clients}</p>
            </div>
          </div>
        )}
        {vista === 'historial' ? (
          <ClientHistoryList
            conversations={historialFiltrado}
            loading={cargandoHistorial}
            fechas={fechas}
            onFechasChange={setFechas}
            searchQuery={busquedaHistorial}
            onSearchQueryChange={setBusquedaHistorial}
            onSelect={abrirConversacion}
            emptyMessage={sucursalFiltro !== 'todas' ? 'Ninguna consulta coincide con el filtro de sucursal.' : (fechas.desde || fechas.hasta) ? 'No hay consultas finalizadas en estas fechas. Cambiá las fechas de arriba para ver otros días.' : 'Todavía no hay consultas finalizadas.'}
            showClient
            paginar
            paginacionInicial={g.paginaHistorial}
            onPaginacionChange={(p) => { paginaHistorialRef.current = p; }}
          />
        ) : sortedClients.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-gray-400 dark:text-gray-500">
            <Users size={48} className="mb-3 text-gray-300" />
            <p className="text-sm">No se encontraron clientes.</p>
          </div>
        ) : (
          <div className="flex-1 flex flex-col bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg overflow-clip">
            <div className="flex-1 overflow-x-auto scrollbar-thin">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-left text-xs text-gray-500 dark:text-gray-400 uppercase">
                  <th className="px-4 py-3 font-medium">Cliente</th>
                  <th className="px-4 py-3 font-medium">Teléfono</th>
                  <th className="px-4 py-3 font-medium">Último contacto</th>
                  <th className="px-4 py-3 font-medium text-center">Interacciones</th>
                  <th className="px-4 py-3 font-medium text-center">Atención</th>
                  <th className="px-4 py-3 font-medium text-center">Producto</th>
                </tr>
              </thead>
              <tbody>
                {pagClientes.visibles.map(cl => (
                  <tr
                    key={cl.client_phone}
                    onClick={() => { setSelectedPhone(cl.client_phone); }}
                    tabIndex={0}
                    data-nav="directorio"
                    data-nav-id={cl.client_phone}
                    className="border-b border-gray-100 dark:border-gray-800 last:border-0 hover:bg-teal-50/40 dark:hover:bg-teal-950/40 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-100 whitespace-nowrap" title={cl.real_name || cl.client_name || undefined}>{recortarNombre(cl.real_name || cl.client_name) || '—'}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-400 whitespace-nowrap">{formatPhone(cl.client_phone)}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-400 whitespace-nowrap">{new Date(cl.lastContact).toLocaleDateString('es-AR')}</td>
                    <td className="px-4 py-3 text-center text-gray-700 dark:text-gray-300">{cl.total}</td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      {cl.avgRating != null ? (
                        <StarRating value={cl.avgRating.toFixed(1)} type="atencion" size={12} className="font-medium" />
                      ) : (
                        <span className="text-gray-400 dark:text-gray-500">Sin datos</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      {cl.avgProductRating != null ? (
                        <StarRating value={cl.avgProductRating.toFixed(1)} type="producto" size={12} className="font-medium" />
                      ) : (
                        <span className="text-gray-400 dark:text-gray-500">Sin datos</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <Paginador pag={pagClientes} className="sticky bottom-0 z-10 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700" />
          </div>
        )}
      </div>
    </div>
  );
}
