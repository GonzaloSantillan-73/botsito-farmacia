import React, { useState } from 'react';
import { useCapaEsc } from '../lib/teclado';
import { ShoppingBag, X, CornerDownLeft } from 'lucide-react';
import { CampoCantidad, CampoDescuento, PrecioConDescuento, hayDescuento, AvisoUnidades, AvisoCantidad } from './CamposProducto';
import BuscadorProducto, { AvisoPromo, mejorPromo, mejorPromoUnidad, mejorCombo, AvisoCombo, redondearPct } from './BuscadorProducto';
import AvisoStock from './AvisoStock';
import { leerCantidad, textoCantidad, descuentoDe, comboAplicado } from './unidades';

// Armador de mensajes: arma UN producto (nombre, precio, cantidad y % de
// descuento) con el mismo formato que el cotizador, pero SIN encabezado, envío
// ni totales generales, y lo agrega al final de lo que el operador esté
// escribiendo. Es opcional y no guarda nada (no es una cotización ni un
// pedido): sólo sirve para mandar un producto ordenado en un mensaje.

export const formatearProductoParaMensaje = (p) => {
  const bruto = p.precio * p.cantidad;
  const descuento = bruto * (p.descuento / 100);
  const lineas = [
    `- ${p.nombre} (x${textoCantidad(p.cantidad, p.unidad)}):`,
    `  Precio ${p.unidad ? 'por unidad' : 'unitario'}: $${p.precio.toFixed(2)}`
  ];
  const pct = p.etiqueta ? ` (${p.etiqueta})` : p.descuento > 0 ? ` (-${redondearPct(p.descuento)}%${p.obraSocial ? ' desc/cob' : ''})` : '';
  lineas.push(`  Total: $${(bruto - descuento).toFixed(2)}${pct}`);
  return lineas.join('\n');
};

// El navegador (Edge/Chrome) ofrece "Información guardada" en estos campos
// cada vez que se escribe: se apaga el autocompletado y se evita que los
// gestores de contraseñas los tomen como datos personales.
const SIN_AUTOCOMPLETAR = { autoComplete: 'off', autoCorrect: 'off', spellCheck: false, 'data-lpignore': 'true', 'data-1p-ignore': 'true', 'data-form-type': 'other' };

const inputClase = 'w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 dark:text-gray-100 rounded-lg focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500';

export default function ArmadorMensaje({ onAgregarAlMensaje, onClose, sucursalId }) {
  useCapaEsc(true, onClose, { modal: false });
  const [nombre, setNombre] = useState('');
  const [precio, setPrecio] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [descuento, setDescuento] = useState('0');
  const [promo, setPromo] = useState(null);
  const [nombreDePlex, setNombreDePlex] = useState(null);
  const [precioUnidadPlex, setPrecioUnidadPlex] = useState(null);
  const [promoUnidadPlex, setPromoUnidadPlex] = useState(null);
  const [comboPlex, setComboPlex] = useState(null);
  const [productoPlex, setProductoPlex] = useState(null);

  const { cantidad: cantidadNum, unidad } = leerCantidad(cantidad);
  const descuentoNum = Math.min(100, Math.max(0, parseFloat(descuento) || 0));
  // El precio de un producto elegido de la lista es el de Plex: sólo se edita con OB.SOC.
  const precioFijo = nombreDePlex !== null && nombre === nombreDePlex;
  const [esObraSocial, setEsObraSocial] = useState(false);
  // El descuento sólo se puede escribir con OB.SOC; sin la tilde es el de la promo, o 0.
  const descuentoFijo = !esObraSocial;
  // Con OB.SOC el precio de Plex se puede corregir. Se escribe el importe que
  // se ve (el de la cantidad cargada); si después cambia la cantidad, se
  // mantiene el precio por caja que salió de ahí.
  const [precioEditado, setPrecioEditado] = useState(null);
  const precioBloqueado = precioFijo && !esObraSocial;
  const editado = precioFijo && esObraSocial ? precioEditado : null;
  const precioCaja = editado ? (parseFloat(editado.texto) || 0) / editado.cantidad : parseFloat(precio);
  const promoVigente = descuentoFijo ? promo : null;
  const precioUnidad = precioFijo ? precioUnidadPlex : null;
  // Con la promo puesta, a las unidades les toca el % de la promo por unidad.
  const descuentoFinal = !promoVigente ? descuentoNum : unidad ? promoUnidadPlex?.pct ?? 0 : promoVigente.pct;
  // El combo no corre con obra social.
  const combo = precioFijo && !unidad && !esObraSocial ? comboPlex : null;
  const item = { combo, quantity: cantidadNum, discount: descuentoFinal };
  // Con un producto de Plex el campo muestra el importe de la
  // cantidad cargada; a mano muestra el precio que se está escribiendo.
  const precioMostrado = precioFijo
    ? editado && (editado.texto === '' || editado.cantidad === (cantidadNum || 1)) ? editado.texto
      : String(Math.round((unidad && precioUnidad > 0 ? precioUnidad : precioCaja) * (cantidadNum || 1) * 100) / 100)
    : precio;
  const pctMostrado = descuentoDe(item);
  const puedeAgregar = nombre.trim() && precioCaja > 0 && cantidadNum > 0 && (!unidad || precioUnidad > 0);

  const cambiarObraSocial = (tildado) => {
    setEsObraSocial(tildado);
    // Sin obra social vuelve el precio de Plex.
    setPrecioEditado(null);
    // Al tildar queda el mismo número que se venía viendo.
    if (tildado && promoVigente) setDescuento(String(redondearPct(descuentoFinal)));
    // Al destildar se va lo escrito a mano y vuelve el descuento de la promo.
    if (!tildado) setDescuento(String(promo?.pct ?? 0));
  };

  // Con obra social no se venden unidades: al cargarlas se destilda y se bloquea OB.SOC.
  // Se enciende al querer tildarlo con unidades; cualquier cambio de cantidad lo apaga.
  const [avisoObraSocial, setAvisoObraSocial] = useState(false);
  const cambiarCantidad = (texto) => {
    setAvisoObraSocial(false);
    setCantidad(texto);
    if (esObraSocial && leerCantidad(texto).unidad) cambiarObraSocial(false);
  };

  const elegirProducto = (p) => {
    const mejor = mejorPromo(p);
    setProductoPlex({ plexId: p.id, porCaja: p.unidadesPorCaja });
    setNombre(p.nombre);
    setPrecio(String(p.precio));
    setDescuento(String(mejor?.pct ?? 0));
    setPromo(mejor);
    setEsObraSocial(false);
    setPrecioEditado(null);
    setNombreDePlex(p.nombre);
    setPrecioUnidadPlex(p.precioUnidad);
    setPromoUnidadPlex(mejorPromoUnidad(p));
    setComboPlex(mejorCombo(p));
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
    onAgregarAlMensaje({ nombre: nombre.trim(), precio: unidad ? precioUnidad : precioCaja, cantidad: cantidadNum, unidad, descuento: descuentoDe(item), obraSocial: esObraSocial, etiqueta: comboAplicado(item) ? combo.etiqueta : undefined });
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
          {hayDescuento(precioMostrado, pctMostrado) && <span className="block text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-0.5">Precio original</span>}
          <div className="relative">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-gray-400">$</span>
            <input
              id="armador-precio"
          {...SIN_AUTOCOMPLETAR}
              type="number"
              min="0"
              step="0.01"
              value={precioMostrado}
              onChange={(e) => {
                const valor = e.target.value !== '' && Number(e.target.value) < 0 ? '0' : e.target.value;
                if (precioFijo) setPrecioEditado({ texto: valor, cantidad: cantidadNum || 1 });
                else setPrecio(valor);
              }}
              placeholder="Precio"
              readOnly={precioBloqueado}
              title={precioBloqueado ? 'Precio de Plex: sólo se puede modificar con obra social (OB.SOC)' : undefined}
              className={`${inputClase} pl-6 ${precioBloqueado ? 'bg-gray-100! dark:bg-gray-800! cursor-not-allowed' : ''}`}
            />
          </div>
          </div>
          <PrecioConDescuento precio={precioMostrado} descuento={pctMostrado} />
        </div>
        <div className="flex gap-2">
          <CampoCantidad id="armador-cant" value={cantidad} onChange={cambiarCantidad} title="Cantidad" className="rounded-lg!" />
          <CampoDescuento id="armador-desc" {...SIN_AUTOCOMPLETAR} readOnly={descuentoFijo} value={promoVigente ? redondearPct(descuentoFinal) : descuento} onChange={(e) => setDescuento(e.target.value && String(Math.min(100, Math.max(0, Math.trunc(Number(e.target.value))))))} title={descuentoFijo ? 'Sólo se puede cambiar con obra social: tildá OB.SOC' : '% de descuento'} className="rounded-lg!" />
          <label className={`shrink-0 flex items-center gap-1.5 px-1 text-xs text-gray-600 dark:text-gray-300 whitespace-nowrap select-none ${unidad ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`} title={unidad ? 'Con obra social no se venden unidades' : 'Descuento por obra social'}>
            <input type="checkbox" aria-disabled={unidad} checked={esObraSocial} onChange={(e) => (unidad ? setAvisoObraSocial(true) : cambiarObraSocial(e.target.checked))} className="w-4 h-4 accent-teal-600" />
            OB.SOC
          </label>
        </div>
        <AvisoCantidad texto={cantidad} />
        {avisoObraSocial && unidad && <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400">No se puede usar obra social con la cantidad en unidades: cargá cajas (sin el punto).</p>}
        <AvisoStock producto={precioFijo ? productoPlex : null} sucursalId={sucursalId} cantidad={cantidadNum} unidad={unidad} />
        {unidad
          ? <AvisoUnidades cantidad={cantidadNum} precioUnidad={precioUnidad} descuento={descuentoFinal} promo={promoVigente} promoUnidad={promoUnidadPlex} />
          : <><AvisoPromo promo={promoVigente} /><AvisoCombo combo={combo} cantidad={cantidadNum} /></>}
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
