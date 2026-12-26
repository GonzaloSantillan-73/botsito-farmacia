// Lo que se guarda del cotizador en conversations.cotizador_draft: los
// productos y, dentro del primero, el costo de envío con la sucursal que lo
// cargó. Sigue siendo una lista de productos, así no hace falta migrar la base.

export const armarBorrador = (items, envio, sucursalId) => items.map((item, i) => (
  i === 0 && envio !== '' ? { ...item, envio: { monto: envio, sucursalId: sucursalId || null } } : item
));

// Si el chat pasó a otra sucursal, el envío arranca vacío: su tarifa puede ser otra.
export const leerBorrador = (borrador, sucursalId) => {
  const guardado = borrador?.[0]?.envio;
  return {
    items: (borrador || []).map(({ envio: _envio, ...item }) => item),
    envio: guardado && guardado.sucursalId === (sucursalId || null) ? guardado.monto : ''
  };
};
