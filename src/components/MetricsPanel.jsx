import React, { lazy, Suspense } from 'react';

// Pantalla de Métricas y Estadísticas (sólo administración): el Panel general
// con resumen, mensajes, ventas, clientes, atención, resultado de las
// consultas, resolución del bot, calificaciones y comparativa por sucursal,
// todo con un mismo filtro de fechas (ver PanelEstadisticas.jsx).
// El Detalle de consultas, Ventas para revisar y los mensajes con problemas
// (PDFs bloqueados, mensajes no legibles) viven en la pestaña Auditoría
// (ver AuditoriaPanel.jsx).

// Se carga recién al abrir Métricas: trae la librería de gráficos, que las
// sucursales nunca usan, así no la descargan con el resto del panel.
const PanelEstadisticas = lazy(() => import('./PanelEstadisticas'));

export default function MetricsPanel() {
  return (
    <div>
      <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100 mb-4">Panel general</h3>
      <Suspense fallback={<div className="text-sm text-gray-400 py-10 text-center">Cargando estadísticas...</div>}>
        <PanelEstadisticas />
      </Suspense>
    </div>
  );
}
