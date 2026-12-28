import React, { useState } from 'react';
import { useCapaEsc } from '../lib/teclado';
import { X, Loader2, CheckCircle2, MessageSquare } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { alertDialog } from '../lib/dialogService';

// Motivos más repetidos en "Otra razón". "Otro" abre un campo para escribirlo.
const MOTIVOS = [
  'Consulta de precio',
  'Receta u obra social',
  'Sin stock / no lo trabajamos',
  'Horarios o ubicación',
  'Solo saludo, servicios, reclamos o pruebas',
  'Compra en la sucursal'
];
const MOTIVO_OTRO = 'Otro';

export default function CloseChatModal({
  isOpen,
  onClose,
  activeConversation,
  onConfirmClose
}) {

  const [selectedStatus, setSelectedStatus] = useState('');
  const [motivo, setMotivo] = useState('');
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Encuesta de calificación al cliente: marcada por defecto y vuelve a
  // marcarse cada vez que se abre el modal (aunque la última vez se haya
  // desmarcado). Desmarcada, la consulta se finaliza sin mandarle nada.
  const [pedirCalificacion, setPedirCalificacion] = useState(true);

  // Al abrir el modal, precargamos el monto con la última cotización enviada
  // desde el Cotizador para esta conversación (si existe), para que el
  // operador no tenga que volver a tipearlo. Sigue siendo editable.
  React.useEffect(() => {
    if (!isOpen || !activeConversation?.id) return;
    setAmount('');
    setMotivo('');
    setReason('');
    setPedirCalificacion(true);
    supabase
      .from('pedidos_cotizados')
      .select('total')
      .eq('conversation_id', activeConversation.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (data?.total != null) setAmount(String(data.total));
      });
  }, [isOpen, activeConversation?.id]);

  useCapaEsc(isOpen, () => { if (!isSubmitting) onClose(); }, { flechas: true });

  if (!isOpen) return null;

  // Lo que se guarda en sale_reason: el motivo elegido, o lo escrito en "Otro".
  const motivoFinal = motivo === MOTIVO_OTRO ? reason.trim() : motivo;

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!selectedStatus) return;
    if (selectedStatus === 'otra' && !motivoFinal) return;
    if (selectedStatus === 'concretada' && !amount.trim()) return;

    setIsSubmitting(true);

    try {
      // 1. Guardar resultado/motivo en la base de datos
      const updateData = {
        sale_status: selectedStatus === 'otra' ? 'otra' : selectedStatus,
        sale_amount: selectedStatus === 'concretada' ? (parseFloat(amount) || 0) : null,
        sale_reason: selectedStatus === 'otra' ? motivoFinal : null
      };

      const { error } = await supabase
        .from('conversations')
        .update(updateData)
        .eq('id', activeConversation.id);

      if (error) {
        console.error('❌ [DEBUG-COMPONENT-CloseChatModal] Error actualizando el resultado:', error);
        alertDialog('Hubo un error al guardar el resultado de la gestión.', { danger: true });
        return;
      }

      // 2. Finalizar la conversación (con o sin encuesta al cliente)
      await onConfirmClose({ pedirCalificacion });

      onClose();
    } catch (err) {
      console.error('❌ [DEBUG-COMPONENT-CloseChatModal] Error al confirmar cierre:', err);
      alertDialog('Hubo un error al finalizar la consulta.', { danger: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isFormValid = selectedStatus
    && (selectedStatus !== 'otra' || motivoFinal.length > 0)
    && (selectedStatus !== 'concretada' || amount.trim().length > 0);

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden animate-fade-in-up">
        <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/50 shrink-0">
          <h3 className="font-bold text-gray-900 dark:text-gray-100">Finalizar Consulta</h3>
          <button
            onClick={() => { onClose(); }}
            disabled={isSubmitting}
            className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto scrollbar-thin">
          <div className="text-sm text-gray-600 dark:text-gray-400 mb-2">
            Selecciona el resultado de esta gestión comercial antes de cerrar el chat:
          </div>

          <div className="space-y-3">
            <label className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${selectedStatus === 'concretada' ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950' : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
              <input
                type="radio"
                name="sale_status"
                value="concretada"
                checked={selectedStatus === 'concretada'}
                onChange={(e) => { setSelectedStatus(e.target.value); }}
                className="w-4 h-4 text-emerald-600 focus:ring-emerald-500"
              />
              <div className="flex items-center gap-2">
                <CheckCircle2 size={18} className={selectedStatus === 'concretada' ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-400'} />
                <span className={`font-medium ${selectedStatus === 'concretada' ? 'text-emerald-800 dark:text-emerald-400' : 'text-gray-700 dark:text-gray-300'}`}>Venta Concretada</span>
              </div>
            </label>

            {selectedStatus === 'concretada' && (
              <div className="pl-1 animate-fade-in-up">
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase mb-1">
                  Monto de la venta <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={amount}
                  onChange={(e) => { setAmount(e.target.value); }}
                  placeholder="0.00"
                  className="w-full p-3 text-sm border border-gray-300 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                  required
                />
              </div>
            )}

            <label className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${selectedStatus === 'otra' ? 'border-amber-500 bg-amber-50 dark:bg-amber-950' : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
              <input
                type="radio"
                name="sale_status"
                value="otra"
                checked={selectedStatus === 'otra'}
                onChange={(e) => { setSelectedStatus(e.target.value); }}
                className="w-4 h-4 text-amber-600 focus:ring-amber-500"
              />
              <div className="flex items-center gap-2">
                <MessageSquare size={18} className={selectedStatus === 'otra' ? 'text-amber-600 dark:text-amber-400' : 'text-gray-400'} />
                <span className={`font-medium ${selectedStatus === 'otra' ? 'text-amber-800 dark:text-amber-400' : 'text-gray-700 dark:text-gray-300'}`}>Otra razón</span>
              </div>
            </label>
          </div>

          {selectedStatus === 'otra' && (
            <div className="mt-4 animate-fade-in-up">
              <fieldset>
                <legend className="block text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase mb-2">
                  Elegí un motivo <span className="text-rose-500">*</span>
                </legend>
                <div className="grid grid-cols-2 gap-1.5">
                  {[...MOTIVOS, MOTIVO_OTRO].map((m) => (
                    <label key={m} className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border cursor-pointer text-sm transition-colors ${motivo === m ? 'border-amber-500 bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-400 font-semibold' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
                      <input
                        type="radio"
                        name="motivo"
                        value={m}
                        checked={motivo === m}
                        onChange={(e) => { setMotivo(e.target.value); }}
                        className="w-4 h-4 accent-amber-600 shrink-0"
                        required
                      />
                      {m}
                    </label>
                  ))}
                </div>
              </fieldset>
              {motivo === MOTIVO_OTRO && (
                <textarea
                  value={reason}
                  onChange={(e) => { setReason(e.target.value); }}
                  placeholder="Escribe el motivo por el cual estás cerrando la consulta..."
                  className="mt-2 w-full p-3 text-sm border border-gray-300 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none resize-none h-24"
                  autoFocus
                  required
                />
              )}
            </div>
          )}

          <label className="flex items-start gap-3 p-3 rounded-lg bg-gray-50 dark:bg-gray-800/60 cursor-pointer">
            <input
              type="checkbox"
              checked={pedirCalificacion}
              onChange={(e) => { setPedirCalificacion(e.target.checked); }}
              className="mt-0.5 w-4 h-4 accent-teal-600 shrink-0"
            />
            <span className="text-sm">
              <span className="block font-medium text-gray-800 dark:text-gray-200">Pedirle al cliente que califique la atención</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400">
                {pedirCalificacion
                  ? 'Se le envía el mensaje de cierre con la encuesta.'
                  : 'La consulta se finaliza sin enviarle ningún mensaje al cliente.'}
              </span>
            </span>
          </label>

          <div className="mt-6 flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-800">
            <button
              type="button"
              onClick={() => { onClose(); }}
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!isFormValid || isSubmitting}
              className="flex items-center gap-2 px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium rounded-lg transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Guardando...
                </>
              ) : (
                'Finalizar Consulta'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
