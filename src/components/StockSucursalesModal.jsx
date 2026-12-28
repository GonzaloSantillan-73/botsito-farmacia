import React, { useEffect, useState } from 'react';
import { useCapaEsc } from '../lib/teclado';
import { createPortal } from 'react-dom';
import { X, Loader2, Send } from 'lucide-react';
import { adminFetch } from '../lib/adminAuth';
import { confirmDialog } from '../lib/dialogService';
import { pedidoPorProducto, clasificar, textoPedido, textoHay } from './stockSucursales';

const GRUPOS = [
  { clave: 'todo', titulo: '✅ Tienen todo', tituloUno: '✅ Tienen la cantidad' },
  { clave: 'parte', titulo: '⚠️ Tienen una parte', tituloUno: '⚠️ No llegan a la cantidad' },
  { clave: 'nada', titulo: '❌ No tienen nada', tituloUno: '❌ No tienen' }
];

// Qué sucursales tienen los productos del carrito (o uno solo). Se consulta a
// Plex al abrir. Con onDerivar, cada sucursal se puede elegir como destino
// (la confirmación avisa qué le falta o no se pudo consultar).
export default function StockSucursalesModal({ items, miSucursalId, onDerivar, onClose }) {
  useCapaEsc(true, onClose, { flechas: true });
  const [pedido] = useState(() => pedidoPorProducto(items));
  const aMano = items.filter(i => !i.plexId).map(i => i.name);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [derivando, setDerivando] = useState(null);

  useEffect(() => {
    if (pedido.length === 0) return;
    let vigente = true;
    (async () => {
      try {
        const res = await adminFetch('/api/productos/stock', { method: 'POST', body: JSON.stringify({ ids: pedido.map(p => p.plexId) }) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        if (vigente) setDatos(data);
      } catch (err) {
        if (vigente) setError(err.message || 'No se pudo consultar el stock.');
      }
    })();
    return () => { vigente = false; };
  }, [pedido]);

  const derivar = async (sucursal) => {
    const avisos = [
      sucursal.faltan.length > 0 && `Le falta:\n${sucursal.faltan.map(p => `• ${p.nombre} (pide ${textoPedido(p)}, ${textoHay(sucursal.stock[p.plexId])})`).join('\n')}`,
      aMano.length > 0 && `No se verificó (cargado a mano):\n${aMano.map(n => `• ${n}`).join('\n')}`
    ].filter(Boolean);
    const mensaje = [`¿Derivar esta consulta a ${sucursal.nombre}?`, ...avisos].join('\n\n');
    if (!(await confirmDialog(mensaje, { confirmText: 'Derivar' }))) return;
    setDerivando(sucursal.id);
    setError('');
    try {
      await onDerivar(sucursal.id);
      onClose();
    } catch (err) {
      setError(err.message || 'No se pudo derivar la consulta.');
      setDerivando(null);
    }
  };

  const uno = pedido.length === 1;
  const grupos = datos && clasificar(pedido, datos.sucursales);
  // El portal evita que la ventana quede atrapada debajo de otros paneles.
  return createPortal(
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Stock por sucursal" className="bg-white dark:bg-gray-900 rounded-xl shadow-xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 p-4 border-b border-gray-100 dark:border-gray-800">
          <div className="min-w-0">
            <h3 className="font-bold text-gray-900 dark:text-gray-100">Stock por sucursal</h3>
            {pedido.map(p => <p key={p.plexId} className="text-xs text-gray-500 dark:text-gray-400">{textoPedido(p)} · {p.nombre}</p>)}
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"><X size={20} /></button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto scrollbar-thin">
          {aMano.length > 0 && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              No se consultan (cargados a mano o antes de esta función): {aMano.join(', ')}. Para verlos, volvé a cargarlos eligiéndolos de la lista.
            </p>
          )}
          {error && <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
          {!datos && !error && pedido.length > 0 && (
            <p className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Consultando Plex...</p>
          )}
          {datos && datos.sucursales.length === 0 && (
            <p className="text-sm text-gray-500 dark:text-gray-400">Ninguna sucursal tiene cargado su ID de Plex. Se carga en la configuración de cada sucursal.</p>
          )}
          {grupos && GRUPOS.filter(g => grupos[g.clave].length > 0).map(g => (
            <section key={g.clave} className="space-y-1.5">
              <h4 className="text-sm font-semibold text-gray-800 dark:text-gray-100">{uno ? g.tituloUno : g.titulo}</h4>
              {grupos[g.clave].map(s => (
                <div key={s.id} className="flex items-center gap-2 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-1.5">
                  <div className="flex-1 min-w-0 text-sm text-gray-800 dark:text-gray-200">
                    <span className="font-medium">{s.nombre}</span>
                    {s.id === miSucursalId && <span className="text-xs text-teal-600 dark:text-teal-400"> · tu sucursal</span>}
                    {!s.abierta_ahora && <span className="text-xs text-gray-400"> · cerrada ahora</span>}
                    {!uno && g.clave === 'parte' && s.faltan.map(p => (
                      <p key={p.plexId} className="text-xs text-gray-500 dark:text-gray-400">Falta: {p.nombre} ({textoHay(s.stock[p.plexId])})</p>
                    ))}
                  </div>
                  {/* Con un solo producto, la cantidad va a la derecha: una línea por sucursal. */}
                  {uno && <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400">{textoHay(s.stock[pedido[0].plexId])}</span>}
                  {onDerivar && g.clave !== 'nada' && s.id !== miSucursalId && s.abierta_ahora && (
                    <button type="button" onClick={() => derivar(s)} disabled={derivando !== null} className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-teal-600 hover:bg-teal-700 text-white disabled:opacity-50">
                      {derivando === s.id ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />} Derivar
                    </button>
                  )}
                </div>
              ))}
            </section>
          ))}
          {datos?.sinPlex.length > 0 && (
            <p className="text-xs text-gray-400">Sin ID de Plex cargado (no aparecen): {datos.sinPlex.join(', ')}.</p>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
