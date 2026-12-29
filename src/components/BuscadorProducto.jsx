import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { adminFetch } from '../lib/adminAuth';

// Campo "Medicamento / Producto" con sugerencias en vivo desde Plex (ver
// /api/productos/buscar). Elegir una es opcional: se puede seguir escribiendo
// el nombre y el precio a mano, también si la búsqueda falla.
//
// La lista va en el flujo (no flotando) para que no la recorte el contenedor
// del Armador de mensaje, que tiene overflow-hidden.

const MINIMO_LETRAS = 3; // con menos, la API responde error sin buscar
const ESPERA_MS = 400;

const pesos = (n) => `$ ${Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const textoStock = (stock) => {
  const cajas = stock?.cajas || 0;
  const sueltas = stock?.unidadesSueltas || 0;
  if (!cajas && !sueltas) return 'Sin stock en sucursales';
  const cantidad = `${cajas} ${cajas === 1 ? 'caja' : 'cajas'}${sueltas ? ` + ${sueltas} u` : ''}`;
  const n = stock.sucursalesConStock;
  return `${cantidad} en ${n} ${n === 1 ? 'sucursal' : 'sucursales'}`;
};

const textoPromo = (promo) => {
  const valor = promo.precioPromo != null ? pesos(promo.precioPromo) : promo.etiqueta;
  const hasta = promo.vigenteHasta ? ` · hasta el ${promo.vigenteHasta.split('-').reverse().slice(0, 2).join('/')}` : '';
  const condiciones = promo.condiciones?.length ? ` · ${promo.condiciones.join(' · ')}` : '';
  const porUnidad = promo.precioPromoUnidad > 0 ? ` · por unidad ${pesos(promo.precioPromoUnidad)}` : '';
  return `Promo ${valor || promo.nombre}${porUnidad}${condiciones}${hasta}`;
};

// Los descuentos se muestran siempre enteros (el precio se calcula con el % exacto).
export const redondearPct = (pct) => Math.round(pct);

// La promo más barata con precio propio (las combinadas, tipo 3x2, no traen
// precio y no se aplican solas). Se expresa como % de descuento sobre el PVP,
// con 6 decimales para que el total dé el precio promo al centavo.
export const mejorPromo = (producto) => {
  const [promo] = (producto.promociones || [])
    .filter(p => p.precioPromo > 0 && p.precioPromo < producto.precio)
    .sort((a, b) => a.precioPromo - b.precioPromo);
  if (!promo) return null;
  const hasta = promo.vigenteHasta ? `Vigente hasta el ${promo.vigenteHasta.split('-').reverse().slice(0, 2).join('/')}` : '';
  return {
    pct: Math.round((1 - promo.precioPromo / producto.precio) * 1e8) / 1e6,
    texto: [...(promo.condiciones || []), hasta].filter(Boolean).join(' · ')
  };
};

// Igual que mejorPromo pero para la unidad suelta (puede ser otra promo: los
// precios fijos y los 2x1 son sólo por caja).
export const mejorPromoUnidad = (producto) => {
  const [promo] = (producto.promociones || [])
    .filter(p => p.precioPromoUnidad > 0 && p.precioPromoUnidad < producto.precioUnidad)
    .sort((a, b) => a.precioPromoUnidad - b.precioPromoUnidad);
  if (!promo) return null;
  const hasta = promo.vigenteHasta ? `Vigente hasta el ${promo.vigenteHasta.split('-').reverse().slice(0, 2).join('/')}` : '';
  return {
    pct: Math.round((1 - promo.precioPromoUnidad / producto.precioUnidad) * 1e8) / 1e6,
    texto: [...(promo.condiciones || []), hasta].filter(Boolean).join(' · ')
  };
};

// El 2x1 / 3x2 del producto (las promos combinadas sólo traen la etiqueta).
export const mejorCombo = (producto) => {
  const [mejor] = (producto.promociones || [])
    .map(p => {
      const [, lleva, paga] = /^\s*(\d+)\s*x\s*(\d+)\s*$/i.exec(p.etiqueta || '') || [];
      const hasta = p.vigenteHasta ? `Vigente hasta el ${p.vigenteHasta.split('-').reverse().slice(0, 2).join('/')}` : '';
      return {
        lleva: Number(lleva), paga: Number(paga), etiqueta: `${lleva}x${paga}`,
        texto: [...(p.condiciones || []), hasta].filter(Boolean).join(' · ')
      };
    })
    .filter(c => c.paga > 0 && c.lleva > c.paga)
    .sort((a, b) => a.paga / a.lleva - b.paga / b.lleva);
  return mejor || null;
};

export function AvisoCombo({ combo, cantidad }) {
  if (!combo) return null;
  return (
    <p className="text-[11px] text-amber-700 dark:text-amber-400">
      {cantidad >= combo.lleva ? `Promo ${combo.etiqueta} aplicada` : `Tiene ${combo.etiqueta}: cargá ${combo.lleva} para aplicarlo`}{combo.texto ? `: ${combo.texto}` : ''}.
    </p>
  );
}

export function AvisoPromo({ promo }) {
  if (!promo) return null;
  return (
    <p className="text-[11px] text-amber-700 dark:text-amber-400">
      Promo aplicada ({redondearPct(promo.pct)}%){promo.texto ? `: ${promo.texto}` : ''}. Si no corresponde, poné 0 en %.
    </p>
  );
}

export default function BuscadorProducto({ value, onChange, onElegir, className, ...props }) {
  // Sólo se busca mientras el usuario escribe: un nombre ya elegido (o que
  // vino cargado de antes) no vuelve a abrir la lista.
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState({ texto: '', resultados: [], hayMas: false, error: '' });
  const [marcado, setMarcado] = useState(-1);
  const listaRef = useRef(null);

  // Al bajar o subir con las flechas, la lista (y el panel que la contiene)
  // acompaña a la opción marcada.
  useEffect(() => {
    listaRef.current?.children[marcado]?.scrollIntoView({ block: 'nearest' });
  }, [marcado]);

  const texto = value.trim().slice(0, 80);
  const activo = abierto && texto.length >= MINIMO_LETRAS;
  const buscando = activo && busqueda.texto !== texto;
  const resultados = activo && !buscando ? busqueda.resultados : [];

  useEffect(() => {
    if (!activo) return undefined;
    let vigente = true; // descarta respuestas de un texto que ya cambió
    const espera = setTimeout(async () => {
      let nueva = { texto, resultados: [], hayMas: false, error: '' };
      try {
        const res = await adminFetch(`/api/productos/buscar?q=${encodeURIComponent(texto)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        nueva = { ...nueva, resultados: data.resultados || [], hayMas: Boolean(data.hayMas) };
      } catch (err) {
        nueva.error = err.message || 'No se pudo buscar en Plex.';
      }
      if (!vigente) return;
      setBusqueda(nueva);
      setMarcado(-1);
    }, ESPERA_MS);
    return () => { vigente = false; clearTimeout(espera); };
  }, [activo, texto]);

  const elegir = (producto) => {
    setAbierto(false);
    onElegir(producto);
  };

  const alTeclear = (e) => {
    if (e.key === 'Escape' && activo) {
      e.preventDefault();
      e.stopPropagation();
      setAbierto(false);
      return;
    }
    if (resultados.length === 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const paso = e.key === 'ArrowDown' ? 1 : -1;
      const siguiente = marcado < 0 && paso < 0 ? resultados.length - 1 : (marcado + paso + resultados.length) % resultados.length;
      setMarcado(siguiente);
    } else if (e.key === 'Enter' && resultados[marcado]) {
      e.preventDefault(); // que no envíe el formulario: Enter acá sólo elige
      elegir(resultados[marcado]);
    }
  };

  return (
    <div>
      <div className="relative">
        <input
          type="text"
          {...props}
          autoComplete="off"
          data-lpignore="true"
          data-1p-ignore="true"
          data-form-type="other"
          value={value}
          onChange={(e) => { onChange(e.target.value); setAbierto(true); setMarcado(-1); }}
          onKeyDown={alTeclear}
          onBlur={() => setAbierto(false)}
          role="combobox"
          aria-expanded={activo}
          aria-autocomplete="list"
          className={className}
        />
        {buscando && <Loader2 size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 animate-spin text-teal-600" />}
      </div>

      {activo && !buscando && (
        // preventDefault: tocar la lista (o su barra) no le saca el foco al campo.
        <div onMouseDown={(e) => e.preventDefault()} className="mt-1 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 overflow-hidden">
          {busqueda.error ? (
            <p className="px-2.5 py-2 text-xs text-rose-600 dark:text-rose-400">{busqueda.error} Podés cargarlo a mano.</p>
          ) : resultados.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-gray-500 dark:text-gray-400">No hay productos con ese nombre.</p>
          ) : (
            <ul ref={listaRef} role="listbox" className="max-h-60 overflow-y-auto scrollbar-thin divide-y divide-gray-100 dark:divide-gray-800">
              {resultados.map((p, i) => (
                <li
                  key={p.id}
                  role="option"
                  aria-selected={i === marcado}
                  onClick={() => elegir(p)}
                  className={`px-2.5 py-2 cursor-pointer hover:bg-teal-50 dark:hover:bg-teal-950 ${i === marcado ? 'bg-teal-50 dark:bg-teal-950' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className={`text-xs font-semibold ${p.enMiSucursal === false ? 'text-rose-600 dark:text-rose-400' : 'text-gray-800 dark:text-gray-100'}`}>{p.nombre}</span>
                    <span className="text-xs font-bold text-teal-700 dark:text-teal-400 whitespace-nowrap tabular-nums">{pesos(p.precio)}</span>
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {p.enMiSucursal === false && <span className="font-semibold text-rose-600 dark:text-rose-400">No hay en tu sucursal · </span>}
                    {[p.laboratorio, textoStock(p.stock)].filter(Boolean).join(' · ')}
                  </p>
                  {p.promociones?.map((promo, j) => (
                    <p key={j} className="text-[11px] text-amber-700 dark:text-amber-400">{textoPromo(promo)}</p>
                  ))}
                </li>
              ))}
            </ul>
          )}
          {!busqueda.error && busqueda.hayMas && (
            <p className="px-2.5 py-1.5 text-[11px] text-gray-400 border-t border-gray-100 dark:border-gray-800">Hay más resultados: escribí algo más para afinar.</p>
          )}
        </div>
      )}
    </div>
  );
}
