import React, { useState } from 'react';

// Campos compartidos por el Carrito y el Armador de mensaje.

// Los números no se deben cortar: cada campo declara como mínimo el ancho de
// su valor (en "ch" = ancho de un dígito) y no muestra las flechitas, que le
// tapaban la última cifra.
export const SIN_FLECHAS = '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none';
export const anchoNumero = (valor, extra = '0px', minimo = 2) =>
  ({ minWidth: `calc(${Math.max(minimo, String(valor ?? '').length)}ch + ${extra})` });

// La cantidad puede ser una fracción de caja (0.5 = media caja). Acepta punto
// o coma, hasta 3 enteros y 3 decimales.
export const limpiarCantidad = (texto) => {
  const [entero, ...resto] = texto.replace(/,/g, '.').replace(/[^\d.]/g, '').split('.');
  return entero.slice(0, 3) + (resto.length ? `.${resto.join('').slice(0, 3)}` : '');
};

// Cantidad ya cargada en el carrito: mientras se escribe guarda el texto tal
// cual ("0." todavía no es un número) y al salir vuelve a la última válida.
export function CantidadItem({ valor, onCambiar }) {
  const [texto, setTexto] = useState(null);
  return (
    <input
      type="text"
      inputMode="decimal"
      title="Cantidad"
      autoComplete="off"
      className="w-14 text-sm text-center p-1 border border-gray-300 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 rounded focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none"
      value={texto ?? String(valor)}
      onChange={(e) => {
        const limpio = limpiarCantidad(e.target.value);
        setTexto(limpio);
        if (parseFloat(limpio) > 0) onCambiar(parseFloat(limpio));
      }}
      onBlur={() => setTexto(null)}
    />
  );
}

// Cantidad: angosto, con el rótulo adentro.
export function CampoCantidad({ value, onChange, className = '', ...props }) {
  return (
    <label className={`flex items-center gap-1.5 shrink-0 px-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 rounded focus-within:border-teal-500 focus-within:ring-1 focus-within:ring-teal-500 ${className}`}>
      <span className="text-xs text-gray-500 dark:text-gray-400">Cant.</span>
      <input
        type="text"
        inputMode="decimal"
        {...props}
        autoComplete="off"
        data-lpignore="true"
        data-1p-ignore="true"
        data-form-type="other"
        value={value}
        onChange={(e) => onChange(limpiarCantidad(e.target.value))}
        className="w-[5ch] py-2 text-sm text-center bg-transparent dark:text-gray-100 outline-none"
      />
    </label>
  );
}

// % de descuento, con el rótulo adentro. Ocupa el resto de la fila, o con
// `angosto` sólo el lugar para 3 números.
export function CampoDescuento({ value, onChange, className = '', angosto = false, ...props }) {
  return (
    <label className={`${angosto ? 'shrink-0' : 'flex-1'} flex items-center gap-1.5 px-2 border border-gray-300 dark:border-gray-600 ${props.readOnly ? 'bg-gray-100 dark:bg-gray-800' : 'bg-white dark:bg-gray-900'} rounded focus-within:border-teal-500 focus-within:ring-1 focus-within:ring-teal-500 ${className}`}>
      <span className="text-xs text-gray-500 dark:text-gray-400">Desc.</span>
      <input
        type="number"
        min="0"
        max="100"
        step="any"
        placeholder="0"
        {...props}
        autoComplete="off"
        data-lpignore="true"
        data-1p-ignore="true"
        data-form-type="other"
        value={value}
        onChange={onChange}
        style={angosto ? undefined : anchoNumero(value, '2px')}
        className={`${angosto ? 'w-[4ch] text-center' : 'w-full'} ${props.readOnly ? 'cursor-not-allowed' : ''} py-2 text-sm bg-transparent dark:text-gray-100 outline-none ${SIN_FLECHAS}`}
      />
      <span className="text-sm text-gray-400">%</span>
    </label>
  );
}

// Precio ya con el descuento aplicado (sólo lectura). No aparece si no hay
// precio o descuento.
export function PrecioConDescuento({ precio, descuento }) {
  const base = parseFloat(precio);
  const pct = Math.min(100, parseFloat(descuento) || 0);
  if (!(base > 0) || !(pct > 0)) return null;
  const final = (base * (1 - pct / 100)).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <label className="flex-1 block">
      <span className="block text-[11px] font-medium text-teal-700 dark:text-teal-400 mb-0.5">Con descuento</span>
      <input
        type="text"
        readOnly
        value={`$ ${final}`}
        style={anchoNumero(`$ ${final}`, '1.25rem')}
        className="w-full text-sm font-bold p-2 border border-teal-300 dark:border-teal-800 bg-teal-50 dark:bg-teal-950 text-teal-800 dark:text-teal-300 rounded outline-none"
      />
    </label>
  );
}

export const hayDescuento = (precio, descuento) => parseFloat(precio) > 0 && parseFloat(descuento) > 0;
