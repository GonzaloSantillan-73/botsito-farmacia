import React, { useState, useEffect, useRef } from 'react';

export const OPCIONES_POR_PAGINA = [10, 20, 30, 40, 50, 100];

// Paginación del lado del cliente para listas ya cargadas. `items` debe venir
// ya filtrado y ordenado: acá sólo se corta la página. Vuelve a la página 1
// cuando cambia la cantidad de resultados o la cantidad por página (no en el
// primer render, para poder restaurar una página guardada al volver de un
// chat). `onChange({ page, pageSize })` avisa al padre para que la recuerde.
export function usePaginacion(items, { inicial, onChange, pausado = false } = {}) {
  const [pageSize, setPageSize] = useState(inicial?.pageSize || 10);
  const [page, setPage] = useState(inicial?.page || 0);
  const primera = useRef(true);

  // `pausado`: mientras la lista todavía está cargando no se resetea nada (ni
  // se gasta el "primer render"), así la página restaurada sobrevive a la carga.
  useEffect(() => {
    if (pausado) return;
    if (primera.current) { primera.current = false; return; }
    setPage(0);
  }, [items.length, pageSize, pausado]);

  const totalPaginas = Math.max(1, Math.ceil(items.length / pageSize));
  const paginaActual = Math.min(page, totalPaginas - 1);

  useEffect(() => {
    if (onChange) onChange({ page: paginaActual, pageSize });
  }, [paginaActual, pageSize]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    visibles: items.slice(paginaActual * pageSize, (paginaActual + 1) * pageSize),
    indiceBase: paginaActual * pageSize,
    total: items.length,
    pageSize, setPageSize,
    paginaActual, setPage, totalPaginas
  };
}

const btn = 'px-3 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:hover:bg-transparent';

export default function Paginador({ pag, className = '' }) {
  const { total, pageSize, setPageSize, paginaActual, setPage, totalPaginas } = pag;
  if (total === 0) return null;
  const desde = paginaActual * pageSize + 1;
  const hasta = Math.min((paginaActual + 1) * pageSize, total);
  return (
    <div className={`flex flex-wrap items-center justify-center gap-x-6 gap-y-2 px-3 py-2 text-xs text-gray-500 dark:text-gray-400 ${className}`}>
      <div className="flex items-center gap-2">
        <select
          value={pageSize}
          onChange={(e) => setPageSize(Number(e.target.value))}
          title="Filas por página"
          className="px-2 py-1 border border-gray-300 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 rounded-lg text-xs focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
        >
          {OPCIONES_POR_PAGINA.map(n => <option key={n} value={n}>{n} por página</option>)}
        </select>
        <span className="tabular-nums">{desde}–{hasta} de {total.toLocaleString('es-AR')}</span>
      </div>
      <div className="flex items-center gap-2">
        <button className={btn} disabled={paginaActual === 0} onClick={() => setPage(paginaActual - 1)}>Anterior</button>
        <span className="tabular-nums">Página {paginaActual + 1} de {totalPaginas}</span>
        <button className={btn} disabled={paginaActual >= totalPaginas - 1} onClick={() => setPage(paginaActual + 1)}>Siguiente</button>
      </div>
    </div>
  );
}
