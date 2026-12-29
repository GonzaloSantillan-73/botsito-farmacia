// Cruza lo que pide el carrito con el stock de cada sucursal.

// Un mismo producto puede estar en dos renglones (cajas y unidades sueltas).
export const pedidoPorProducto = (items) => {
  const pedido = new Map();
  for (const item of items) {
    if (!item.plexId) continue;
    const p = pedido.get(item.plexId) || { plexId: item.plexId, nombre: item.name, porCaja: item.porCaja || null, cajas: 0, unidades: 0 };
    p[item.unidad ? 'unidades' : 'cajas'] += item.quantity;
    pedido.set(item.plexId, p);
  }
  return [...pedido.values()];
};

// Las unidades sueltas también salen de abrir una caja que sobre.
export const alcanza = (pedido, stock) => {
  const cajas = Math.max(0, stock?.cajas || 0);
  const sueltas = Math.max(0, stock?.sueltas || 0);
  if (cajas < pedido.cajas) return false;
  if (pedido.unidades <= sueltas) return true;
  const sobran = cajas - pedido.cajas;
  return pedido.porCaja ? sueltas + sobran * pedido.porCaja >= pedido.unidades : sobran > 0;
};

export const clasificar = (pedido, sucursales) => {
  const grupos = { todo: [], parte: [], nada: [] };
  for (const sucursal of sucursales) {
    const faltan = pedido.filter(p => !alcanza(p, sucursal.stock[p.plexId]));
    // "Nada": ni siquiera una caja o unidad de alguno de los productos.
    const hayAlgo = pedido.some(p => sucursal.stock[p.plexId]?.cajas > 0 || sucursal.stock[p.plexId]?.sueltas > 0);
    grupos[faltan.length === 0 ? 'todo' : hayAlgo ? 'parte' : 'nada'].push({ ...sucursal, faltan });
  }
  grupos.parte.sort((a, b) => a.faltan.length - b.faltan.length);
  return grupos;
};

export const textoPedido = ({ cajas, unidades }) => [
  cajas && `${cajas} ${cajas === 1 ? 'caja' : 'cajas'}`,
  unidades && `${unidades} u`
].filter(Boolean).join(' + ');

// Con `porCaja` se agrega el total en unidades (cajas enteras más las sueltas).
export const textoHay = (stock, porCaja) => {
  const cajas = Math.max(0, stock?.cajas || 0);
  const sueltas = Math.max(0, stock?.sueltas || 0);
  if (!cajas && !sueltas) return 'no hay';
  const texto = [cajas && `${cajas} ${cajas === 1 ? 'caja' : 'cajas'}`, sueltas && `${sueltas} sueltas`].filter(Boolean).join(' + ');
  return porCaja > 1 && cajas ? `${texto} (${cajas * porCaja + sueltas} u)` : texto;
};
