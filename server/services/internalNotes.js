// Formatea el texto de la nota interna (sender_type 'system', ver
// derivacionSucursal.js / devolucionCola.js) que queda en el timeline del
// chat, visible sólo para operadores/sucursales — nunca se envía al cliente
// por WhatsApp. Siempre genera el texto completo, incluso si el operador
// dejó el motivo en blanco: cae en "sin especificar" en vez de omitir la
// nota, para que la estructura sea siempre la misma independientemente de
// si se cargó un motivo o no.
export const formatInternalReason = (action, usuario, razon, destino) => {
  if (action === 'take') {
    // "Mi Farma V" -> "Sucursal Mi Farma V" (si ya empieza con "Sucursal", queda igual).
    const nombre = (usuario || '').trim();
    const conPrefijo = !nombre ? 'Una sucursal' : /^sucursal\b/i.test(nombre) ? nombre : `Sucursal ${nombre}`;
    return `${conPrefijo} tomó la consulta`;
  }
  const origenTexto = usuario || 'Una sucursal';
  const razonLimpia = razon?.trim() ? razon.trim() : 'sin especificar';
  if (action === 'transfer') {
    // Texto neutro (lo leen la sucursal que lo recibe y el admin, que ve
    // todos los chats): nombra a quién se lo pasó, si se conoce.
    const aQuien = destino ? ` a ${destino}` : '';
    return `${origenTexto} le pasó el chat${aQuien} por: ${razonLimpia}`;
  }
  if (action === 'auto_return') {
    // Devolución automática (ver devolucionAutomatica.js).
    return `Devuelto a espera automáticamente: ${origenTexto} ${razonLimpia}`;
  }
  if (action === 'return') {
    return `${origenTexto} devolvió este chat por: ${razonLimpia}`;
  }
  return null;
};
