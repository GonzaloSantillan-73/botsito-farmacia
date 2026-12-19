import React from 'react';
import MetricsTable from './MetricsTable';
import VentasParaRevisar from './VentasParaRevisar';
import MensajesProblema from './MensajesProblema';

// Pestaña Auditoría (sólo administración): registros y listas para revisar
// caso por caso, a diferencia de "Métricas y Estadísticas", que son números
// agregados.
// 1. Detalle de consultas (tabla con su propio filtro de fechas).
// 2. Ventas para revisar: ventas concretadas sin comprobante marcado o sin
//    subtotal/total (ver VentasParaRevisar.jsx).
// 3. Mensajes con problemas: PDFs bloqueados por seguridad y mensajes que el
//    CRM no puede leer (ver MensajesProblema.jsx).
export default function AuditoriaPanel() {
  return (
    <div className="space-y-10">
      <div>
        <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100 mb-4">Detalle de consultas</h3>
        <MetricsTable />
      </div>

      <div>
        <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100 mb-2">Ventas para revisar</h3>
        <VentasParaRevisar />
      </div>

      <div>
        <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100 mb-2">Mensajes con problemas</h3>
        <MensajesProblema />
      </div>
    </div>
  );
}
