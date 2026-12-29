import React, { useEffect, useState } from 'react';
import { adminFetch } from '../lib/adminAuth';
import { pedidoPorProducto, alcanza, textoHay } from './stockSucursales';

// Debajo de la cantidad, antes de agregar: avisa si la sucursal que atiende no
// tiene lo pedido y cuánto tiene. No impide agregarlo (se puede derivar).
// `producto`: { plexId, porCaja } del elegido en la lista, o null.
// `enCarrito`: renglones ya cargados, que también gastan stock.
export default function AvisoStock({ producto, sucursalId, cantidad, unidad, enCarrito = [] }) {
  const plexId = producto?.plexId;
  const [respuesta, setRespuesta] = useState(null);

  useEffect(() => {
    if (!plexId || !sucursalId) return undefined;
    let vigente = true;
    (async () => {
      try {
        const res = await adminFetch('/api/productos/stock', { method: 'POST', body: JSON.stringify({ ids: [plexId] }) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        if (vigente) setRespuesta({ plexId, sucursales: data.sucursales });
      } catch (err) {
        console.error('No se pudo consultar el stock del producto:', err.message);
      }
    })();
    return () => { vigente = false; };
  }, [plexId, sucursalId]);

  // Sin dato (cargado a mano, sucursal sin ID de Plex o sin respuesta): no se avisa.
  const hay = respuesta && respuesta.plexId === plexId
    ? respuesta.sucursales.find(s => s.id === sucursalId)?.stock[plexId]
    : null;
  if (!hay || !(cantidad > 0)) return null;
  const pedido = pedidoPorProducto([...enCarrito, { plexId, porCaja: producto.porCaja, quantity: cantidad, unidad }])
    .find(p => p.plexId === plexId);
  if (alcanza(pedido, hay)) return null;
  return (
    <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
      Falta stock: en la sucursal {hay.cajas > 0 || hay.sueltas > 0 ? `hay ${textoHay(hay, producto.porCaja)}` : 'no hay'}
      {enCarrito.some(i => i.plexId === plexId) && ' (contando lo que ya está en el carrito)'}.
    </p>
  );
}
