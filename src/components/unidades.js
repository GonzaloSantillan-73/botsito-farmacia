// Cantidad en cajas o en unidades sueltas. En la farmacia un punto adelante
// significa unidades: "1" es una caja, ".1" (o "0.1") es 1 unidad.

export const limpiarCantidad = (texto) => {
  const t = texto.replace(/,/g, '.').replace(/[^\d.]/g, '');
  if (/^0?\./.test(t)) return `.${t.replace(/^0?\./, '').replace(/\./g, '').slice(0, 3)}`;
  // "1.5" no es ni cajas ni unidades: se deja a la vista (no se puede agregar)
  // en vez de borrar el punto y convertirlo en 15.
  return t.slice(0, 5);
};

export const leerCantidad = (texto) => {
  const unidad = texto.startsWith('.');
  const numero = unidad ? texto.slice(1) : texto;
  // Un cero cuenta como uno.
  return { cantidad: /^\d{1,3}$/.test(numero) ? Number(numero) || 1 : 0, unidad };
};

// Al salir del campo: cero o vacío quedan en 1 (".0" en ".1").
export const corregirCantidad = (texto) => (/^\.?0*$/.test(texto) && texto !== '.' ? `${texto.startsWith('.') ? '.' : ''}1` : texto);

// "1.5" y parecidos: el punto sólo vale adelante.
export const cantidadInvalida = (texto) => texto.indexOf('.') > 0;

export const textoCantidad = (cantidad, unidad) => (unidad ? `${cantidad} u` : String(cantidad));

// Ítems del carrito: la unidad suelta tiene su propio precio (el de Plex, con
// el recargo por fraccionar). Si el descuento es de una promo, a la unidad le
// corresponde el de la promo por unidad (o nada, si la promo es sólo por caja).
export const precioDe = (item) => (item.unidad ? item.unitPrice : item.price);
const descuentoBase = (item) => (item.unidad && item.promo !== undefined ? item.promoUnidad?.pct ?? 0 : item.discount);

// 2x1, 3x2: por cada grupo completo de cajas se regalan las que no se pagan.
export const pctCombo = (combo, cantidad) =>
  (combo && cantidad > 0 ? (Math.floor(cantidad / combo.lleva) * (combo.lleva - combo.paga) * 100) / cantidad : 0);

// El combo es por caja y no se suma a otro descuento: se usa el que más conviene.
export const comboAplicado = (item) =>
  !item.unidad && pctCombo(item.combo, item.quantity) > descuentoBase(item);

export const descuentoDe = (item) => (comboAplicado(item) ? pctCombo(item.combo, item.quantity) : descuentoBase(item));
