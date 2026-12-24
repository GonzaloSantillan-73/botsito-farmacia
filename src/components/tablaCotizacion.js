// Cotización en columnas para WhatsApp. No hay tablas de verdad: se usa texto de
// ancho fijo (entre ```) con renglones de 30 caracteres, para que no se partan en
// el celular.
const ANCHO = 30;
const RAYA = '-'.repeat(ANCHO);

const pesos = (n) => `$${n.toFixed(2)}`;

const renglon = (etiqueta, valor) => `${etiqueta} ${valor.padStart(ANCHO - etiqueta.length - 1)}`;

// items: [{ nombre, precio, cantidad, pct, total }]. envio: texto a mostrar
// ('GRATIS', un monto) o null si no corresponde el renglón. columnaDescuento:
// 'DESC', o 'DESC/COB' si hay un descuento de obra social.
export const tablaCotizacion = ({ items, subtotal, descuento, envio, total, columnaDescuento = 'DESC' }) => {
  const lineas = [`CANT  PRECIO ${columnaDescuento.padStart(columnaDescuento === 'DESC' ? 7 : 8).padEnd(12)}TOTAL`, RAYA];

  items.forEach((p, i) => {
    const pct = p.pct > 0 ? `${p.pct}%` : '-  ';
    if (i > 0) lineas.push('');
    lineas.push(p.nombre);
    lineas.push(`${String(p.cantidad).padStart(2)} ${pesos(p.precio).padStart(10)} ${pct.padStart(5)} ${pesos(p.total).padStart(10)}`);
  });

  lineas.push(RAYA, renglon('Subtotal', pesos(subtotal)));
  if (descuento > 0) lineas.push(renglon('Descuento', `-${pesos(descuento)}`));
  if (envio) lineas.push(renglon('Envío', envio));
  lineas.push(renglon('TOTAL', pesos(total)));

  // WhatsApp subraya los números que le parecen teléfonos (incluso el "100" de
  // "ALLOPURINOL 100"). Un WORD JOINER (U+2060, invisible y sin ancho) después
  // de cada dígito corta la detección sin mover las columnas.
  const texto = lineas.join('\n').replace(/\d/g, '$&\u2060');

  return ['```', texto, '```'].join('\n');
};
