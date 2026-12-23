import React, { useState } from 'react';
import { ShoppingBag, X, CornerDownLeft } from 'lucide-react';
import { CampoCantidad, PrecioConDescuento, hayDescuento } from './CamposProducto';
import BuscadorProducto, { AvisoPromo, mejorPromo, redondearPct } from './BuscadorProducto';

// Armador de mensajes: arma UN producto (nombre, precio, cantidad y % de
// descuento) con el mismo formato que el cotizador, pero SIN encabezado, envío
// ni totales generales, y lo agrega al final de lo que el operador esté
// escribiendo. Es opcional y no guarda nada (no es una cotización ni un
// pedido): sólo sirve para mandar un producto ordenado en un mensaje.

export const formatearProductoParaMensaje = (p) => {
  const bruto = p.precio * p.cantidad;
  const descuento = bruto * (p.descuento / 100);
  const lineas = [
    `- ${p.nombre} (x${p.cantidad}):`,
    `  Precio unitario: $${p.precio.toFixed(2)}`
  ];
  if (p.descuento > 0) lineas.push(`  ${p.promo === undefined ? 'Desc.' : 'Promo'} (${redondearPct(p.descuento)}%): -$${descuento.toFixed(2)}`);
  if (p.promo) lineas.push(`  _${p.promo}_`);
  lineas.push(`  Total: $${(bruto - descuento).toFixed(2)}`);
  return lineas.join('\n');
};

// El navegador (Edge/Chrome) ofrece "Información guardada" en estos campos
// cada vez que se escribe: se apaga el autocompletado y se evita que los
// gestores de contraseñas los tomen como datos personales.
const SIN_AUTOCOMPLETAR = { autoComplete: 'off', autoCorrect: 'off', spellCheck: false, 'data-lpignore': 'true', 'data-1p-ignore': 'true', 'data-form-type': 'other' };

const inputClase = 'w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 dark:text-gray-100 rounded-lg focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500';

export default function ArmadorMensaje({ onAgregarAlMensaje, onClose }) {
  const [nombre, setNombre] = useState('');
  const [precio, setPrecio] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [descuento, setDescuento] = useState('0');
  const [promo, setPromo] = useState(null);
  const [nombreDePlex, setNombreDePlex] = useState(null);

  const precioNum = parseFloat(precio);
  const cantidadNum = parseInt(cantidad, 10);
  const descuentoNum = Math.min(100, Math.max(0, parseFloat(descuento) || 0));
  const puedeAgregar = nombre.trim() && precioNum > 0 && cantidadNum > 0;
  // El precio de un producto elegido de la lista es el de Plex: no se edita.
  const precioFijo = nombreDePlex !== null && nombre === nombreDePlex;
  // Deja de ser "la promo" si el operador cambia el descuento a mano.
  const promoVigente = promo && descuentoNum === promo.pct ? promo : null;

  const elegirProducto = (p) => {
    const mejor = mejorPromo(p);
    setNombre(p.nombre);
    setPrecio(String(p.precio));
    setDescuento(String(mejor?.pct ?? 0));
    setPromo(mejor);
    setNombreDePlex(p.nombre);
  };

  const escribirNombre = (valor) => {
    setNombre(valor);
    // Al cambiar el nombre ya no es ese producto: se va también su precio.
    if (precioFijo) setPrecio('');
    setNombreDePlex(null);
    // Otro producto: la promo del anterior no corresponde.
    if (promoVigente) setDescuento('0');
    setPromo(null);
  };

  const agregarAlMensaje = (e) => {
    e.preventDefault();
    if (!puedeAgregar) return;
    onAgregarAlMensaje({ nombre: nombre.trim(), precio: precioNum, cantidad: cantidadNum, descuento: descuentoNum, promo: promoVigente?.texto });
  };

  return (
    <div className="absolute bottom-[100%] mb-2 left-4 right-4 md:right-auto bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-xl rounded-xl w-auto md:w-[380px] overflow-hidden z-20">
      <div className="bg-gray-50 dark:bg-gray-900 px-3 py-2 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShoppingBag size={16} className="text-teal-600 dark:text-teal-400" />
          <span className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">Armador de mensaje</span>
        </div>
        <button onClick={onClose} title="Cerrar" className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
          <X size={16} />
        </button>
      </div>

      <form onSubmit={agregarAlMensaje} autoComplete="off" className="p-3 space-y-2">
        <BuscadorProducto
          id="armador-producto"
          {...SIN_AUTOCOMPLETAR}
          value={nombre}
          onChange={escribirNombre}
          onElegir={elegirProducto}
          placeholder="Medicamento / Producto"
          className={inputClase}
          autoFocus
        />
        <div className="flex gap-2">
          <div className="flex-1 min-w-0">
          {hayDescuento(precio, descuento) && <span className="block text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-0.5">Precio original</span>}
          <div className="relative">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-gray-400">$</span>
            <input
              id="armador-precio"
          {...SIN_AUTOCOMPLETAR}
              type="number"
              min="0"
              step="0.01"
              value={precio}
              onChange={(e) => { setPrecio(e.target.value); }}
              placeholder="Precio"
              readOnly={precioFijo}
              title={precioFijo ? 'Precio de Plex: no se puede modificar' : undefined}
              className={`${inputClase} pl-6 ${precioFijo ? 'bg-gray-100! dark:bg-gray-800! cursor-not-allowed' : ''}`}
            />
          </div>
          </div>
          <PrecioConDescuento precio={precio} descuento={descuento} />
        </div>
        <div className="flex gap-2">
          <CampoCantidad id="armador-cant" value={cantidad} onChange={setCantidad} title="Cantidad" className="rounded-lg!" />
          <div className="flex-1 min-w-0 relative">
            <input
              id="armador-desc"
          {...SIN_AUTOCOMPLETAR}
              type="number"
              min="0"
              max="100"
              step="any"
              value={descuento}
              onChange={(e) => { setDescuento(e.target.value); }}
              title="% de descuento"
              className={`${inputClase} pr-6`}
            />
            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-gray-400">%</span>
          </div>
        </div>
        <AvisoPromo promo={promoVigente} />
        <button
          type="submit"
          disabled={!puedeAgregar}
          className="w-full flex items-center justify-center gap-2 py-2 bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-40"
        >
          <CornerDownLeft size={16} /> Agregar al mensaje
        </button>
      </form>
    </div>
  );
}
