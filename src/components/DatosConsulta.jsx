import React, { useState, useEffect } from 'react';
import { FileText, ExternalLink, ClipboardList, ChevronDown, ChevronUp, Loader2, Pencil } from 'lucide-react';
import { adminFetch, isAdminRole } from '../lib/adminAuth';
import { withSucursalesHistorial } from '../lib/clientUtils';
import { SALE_STATUS_BADGES } from './Sidebar';
import StarRating from './StarRating';
import MarcaAnuncio from './MarcaAnuncio';
import { useSucursalesDeMensajes } from '../lib/useSucursalesDeMensajes';
import { formatMoney, formatEnvio, formatDuracion } from './SortableDetailTable';

// Una fila de datos (etiqueta a la izquierda, valor a la derecha).
function Dato({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 border-b border-gray-100 dark:border-gray-800 last:border-0 text-sm">
      <span className="text-gray-500 dark:text-gray-400 shrink-0">{label}</span>
      <span className="text-right font-medium text-gray-900 dark:text-gray-100 min-w-0">{children}</span>
    </div>
  );
}

function Bloque({ titulo, accion = null, children }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">{titulo}</h4>
        {accion}
      </div>
      <div>{children}</div>
    </div>
  );
}

// Anuncio de Facebook o Instagram por el que llegó la consulta. Lo usan los
// datos de la consulta (abajo) y la columna derecha de un chat en curso
// (ValidationPanel.jsx).
export function BloqueAnuncio({ anuncio }) {
  return (
    <Bloque titulo="Anuncio por el que llegó" accion={<MarcaAnuncio anuncio={anuncio} />}>
      <p className="pt-1 text-sm font-medium text-gray-900 dark:text-gray-100 wrap-break-word">{anuncio.titulo || 'Sin título'}</p>
      {anuncio.texto && <p className="pt-1 pb-2 text-xs text-gray-500 dark:text-gray-400 whitespace-pre-line wrap-break-word line-clamp-4" title={anuncio.texto}>{anuncio.texto}</p>}
      {anuncio.id && <Dato label="ID del anuncio"><span className="break-all">{anuncio.id}</span></Dato>}
      {anuncio.url && (
        <Dato label="Publicación"><a href={anuncio.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 hover:underline">Ver <ExternalLink size={12} /></a></Dato>
      )}
    </Bloque>
  );
}

// Resultados que el admin puede elegir al corregir una venta. "Venta No
// Concretada" ya no se usa: queda en SALE_STATUS_BADGES sólo para que se lean
// las consultas viejas que la tienen.
const RESULTADOS_ELEGIBLES = ['concretada', 'otra'];

// Todo lo que no se ve en el chat de una consulta: inicio, demora, duración,
// mensajes, sucursales que la atendieron, calificaciones y venta. `c` tiene
// la forma que devuelve server/services/metricsDetalle.js. Lo usan el visor
// de chat de Métricas (ChatTraceModal.jsx) y la columna lateral de un chat
// abierto desde el Directorio (DatosConsultaPanel, abajo).
// editable: el admin puede corregir la venta (EditorVenta, abajo);
// onActualizada recibe la consulta ya guardada.
export function DatosConsultaContenido({ c, editable = false, onActualizada }) {
  const [editandoVenta, setEditandoVenta] = useState(false);
  // Sucursales que la atendieron, en orden (tomada, derivada, devuelta...).
  const [sucursalesQueAtendieron, setSucursalesQueAtendieron] = useState(null);
  useEffect(() => {
    let cancelado = false;
    withSucursalesHistorial([{ id: c.id }]).then(res => {
      if (!cancelado) setSucursalesQueAtendieron((res?.[0]?.sucursales_historial || []).map(s => s.nombre).filter(Boolean));
    });
    return () => { cancelado = true; };
  }, [c.id]);
  const sucursalesMsj = useSucursalesDeMensajes(c.id, c.msjsSucursal);
  const fechaInicio = c.fecha ? new Date(c.fecha) : null;

  return (
    <div className="space-y-5">
      <Bloque titulo="Consulta">
        <Dato label="Inicio">{fechaInicio ? `${fechaInicio.toLocaleDateString('es-AR')} ${fechaInicio.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}` : '—'}</Dato>
        <Dato label="Demora en responder">{formatDuracion(c.demoraInicialMs)}</Dato>
        <Dato label="Duración">{formatDuracion(c.duracionTotalMs)}</Dato>
        <Dato label="Mensajes">{c.msjsCliente != null ? `${c.msjsCliente} cliente · ${c.msjsBot ?? 0} bot · ${c.msjsSucursal ?? 0} sucursal` : '—'}</Dato>
        {sucursalesMsj.conteo.map(s => (
          <Dato key={s.nombre} label={<span className="pl-3">· {s.nombre}</span>}>{s.cantidad} {s.cantidad === 1 ? 'mensaje' : 'mensajes'}</Dato>
        ))}
        {!c.anuncio && <Dato label="Origen">Sin anuncio registrado</Dato>}
      </Bloque>

      {c.anuncio && <BloqueAnuncio anuncio={c.anuncio} />}

      <Bloque titulo="Sucursales que la atendieron">
        {sucursalesQueAtendieron == null ? (
          <p className="text-xs text-gray-400 dark:text-gray-500 py-2">Cargando...</p>
        ) : sucursalesQueAtendieron.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400 py-2">{c.sucursal || 'Ninguna (solo el bot)'}</p>
        ) : (
          <ol className="py-1 space-y-1 text-sm text-gray-800 dark:text-gray-100">
            {sucursalesQueAtendieron.map((nombre, i) => (
              <li key={`${nombre}-${i}`} className="flex items-center gap-2">
                <span className="w-5 h-5 shrink-0 rounded-full bg-gray-100 dark:bg-gray-800 text-[11px] font-semibold text-gray-600 dark:text-gray-300 flex items-center justify-center">{i + 1}</span>
                {nombre}
              </li>
            ))}
          </ol>
        )}
      </Bloque>

      <Bloque titulo="Calificación">
        <Dato label="Atención">{c.rating != null ? <StarRating value={c.rating} type="atencion" size={13} className="font-semibold" /> : 'Sin calificar'}</Dato>
        <Dato label="Producto">{c.productRating != null ? <StarRating value={c.productRating} type="producto" size={13} className="font-semibold" /> : 'Sin calificar'}</Dato>
      </Bloque>

      {editandoVenta ? (
        <EditorVenta c={c} onCancelar={() => { setEditandoVenta(false); }} onGuardada={(nueva) => { setEditandoVenta(false); onActualizada?.(nueva); }} />
      ) : (
      <Bloque titulo="Venta" accion={editable ? (
        <button onClick={() => { setEditandoVenta(true); }} className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline">
          <Pencil size={11} /> Editar
        </button>
      ) : null}>
        {c.ventaEditadaAt && (
          <p className="text-[11px] text-amber-700 dark:text-amber-400 pb-1">Corregida por el administrador el {new Date(c.ventaEditadaAt).toLocaleDateString('es-AR')}</p>
        )}
        <Dato label="Resultado">{SALE_STATUS_BADGES[c.saleStatus]?.label || 'Sin marcar'}</Dato>
        <Dato label="Subtotal">{formatMoney(c.subtotal)}</Dato>
        <Dato label="Envío">{formatEnvio(c.costoEnvio)}</Dato>
        <Dato label="Total">{formatMoney(c.montoTotal)}</Dato>
        <Dato label="Medio de pago">{c.medioPago || '—'}</Dato>
        {c.comprobanteUrl && (
          <Dato label="Comprobante"><a href={c.comprobanteUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 hover:underline">Ver <ExternalLink size={12} /></a></Dato>
        )}
        {c.recetaUrl && (
          <Dato label="Receta"><a href={c.recetaUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 hover:underline"><FileText size={12} /> Ver</a></Dato>
        )}
      </Bloque>
      )}
    </div>
  );
}

const claseCampo = 'w-full px-2.5 py-1.5 text-sm rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-teal-500';

// Formulario del admin para corregir la venta de una consulta (resultado,
// subtotal y envío), ver PUT /api/conversations/:id/venta. El medio de pago
// no se edita: queda el que cargó la sucursal.
// Montos escritos como en Argentina: el punto separa los miles y la coma los
// decimales ("4.933" = 4933, "1.250,50" = 1250.5). Vacío = null; texto
// inválido = NaN.
const leerMonto = (texto) => {
  const limpio = String(texto ?? '').replace(/[\s$]/g, '');
  if (!limpio) return null;
  if (!/^\d[\d.]*(,\d+)?$/.test(limpio)) return NaN;
  return Number(limpio.replace(/\./g, '').replace(',', '.'));
};
const escribirMonto = (n) => (n == null ? '' : Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 }));

function EditorVenta({ c, onCancelar, onGuardada }) {
  const valorInicial = escribirMonto;
  // Una consulta vieja con un resultado que ya no se usa empieza sin elegir.
  const [resultado, setResultado] = useState(!c.saleStatus ? 'concretada' : RESULTADOS_ELEGIBLES.includes(c.saleStatus) ? c.saleStatus : '');
  // Si sólo hay total (venta cargada sin el Cotizador), se usa como subtotal.
  const [subtotal, setSubtotal] = useState(valorInicial(c.subtotal ?? (c.costoEnvio == null ? c.montoTotal : null)));
  const [envio, setEnvio] = useState(valorInicial(c.costoEnvio));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const esVenta = resultado === 'concretada';
  const subtotalNum = leerMonto(subtotal);
  const envioNum = leerMonto(envio);
  const total = (subtotalNum || 0) + (envioNum || 0);

  const guardar = async () => {
    setError('');
    if (!resultado) { setError('Elegí el resultado.'); return; }
    if (esVenta && subtotalNum == null) { setError('Completá el subtotal.'); return; }
    if (esVenta && Number.isNaN(subtotalNum)) { setError('El subtotal no es válido. Escribilo así: 4.933 o 4933.'); return; }
    if (esVenta && Number.isNaN(envioNum)) { setError('El envío no es válido. Escribilo así: 2.000 o 2000.'); return; }
    setGuardando(true);
    try {
      const res = await adminFetch(`/api/conversations/${encodeURIComponent(c.id)}/venta`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ saleStatus: resultado, subtotal: subtotalNum, envio: envioNum })
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'No se pudo guardar la venta.');
      onGuardada({ ...c, ...body.consulta });
    } catch (err) {
      console.error('❌ [DEBUG-COMPONENT-DatosConsulta] error guardando la venta:', err);
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Bloque titulo="Venta (editando)">
      <div className="space-y-3 pt-1">
        <label className="block text-xs text-gray-500 dark:text-gray-400">
          Resultado
          <select value={resultado} onChange={(e) => { setResultado(e.target.value); }} className={`${claseCampo} mt-1`}>
            {!resultado && <option value="">Elegí el resultado</option>}
            {RESULTADOS_ELEGIBLES.map(valor => <option key={valor} value={valor}>{SALE_STATUS_BADGES[valor].label}</option>)}
          </select>
        </label>
        {esVenta && (
          <>
            <label className="block text-xs text-gray-500 dark:text-gray-400">
              Subtotal ($)
              <input type="text" inputMode="decimal" placeholder="Ej: 4.933" value={subtotal} onChange={(e) => { setSubtotal(e.target.value); }} className={`${claseCampo} mt-1`} />
            </label>
            <label className="block text-xs text-gray-500 dark:text-gray-400">
              Envío ($) <span className="text-gray-400">— 0 o vacío = envío gratis</span>
              <input type="text" inputMode="decimal" value={envio} onChange={(e) => { setEnvio(e.target.value); }} placeholder="0" className={`${claseCampo} mt-1`} />
            </label>
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">Total</span>
              <span className="font-semibold text-gray-900 dark:text-gray-100">{formatMoney(total)}</span>
            </div>
          </>
        )}
        {resultado && !esVenta && (
          <p className="text-xs text-gray-500 dark:text-gray-400">Sin venta: se borran el subtotal, el envío y el total de esta consulta.</p>
        )}
        <p className="text-[11px] text-gray-400 dark:text-gray-500">Desde que se guarda, Métricas usa estos datos en lugar de lo que se cargó en el Cotizador.</p>
        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex gap-2 justify-end">
          <button onClick={() => { onCancelar(); }} disabled={guardando} className="px-3 py-1.5 text-xs font-semibold rounded-md text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800">Cancelar</button>
          <button onClick={() => { guardar(); }} disabled={guardando} className="px-3 py-1.5 text-xs font-semibold rounded-md bg-teal-600 hover:bg-teal-700 text-white disabled:opacity-60 inline-flex items-center gap-1">
            {guardando && <Loader2 size={12} className="animate-spin" />} Guardar
          </button>
        </div>
      </div>
    </Bloque>
  );
}

// Sección desplegable "Datos de la consulta" de la columna lateral
// (ValidationPanel.jsx) para un chat abierto desde el Directorio de
// Clientes. Trae los datos del servidor y los vuelve a pedir si cambia el
// estado, la venta o la calificación de la consulta.
export default function DatosConsultaPanel({ conversation }) {
  const [abierto, setAbierto] = useState(true);
  const [consulta, setConsulta] = useState(null);
  const [error, setError] = useState(null);
  const { id, status, sale_status, rating, product_rating } = conversation;

  useEffect(() => {
    let cancelado = false;
    setError(null);
    adminFetch(`/api/admin/client-directory/consulta-detalle?id=${encodeURIComponent(id)}`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (cancelado) return;
        if (!res.ok) throw new Error(body.error || 'No se pudieron cargar los datos de la consulta.');
        setConsulta(body.consulta);
      })
      .catch((err) => {
        console.error('❌ [DEBUG-COMPONENT-DatosConsulta] error cargando la consulta:', err);
        if (!cancelado) setError(err.message);
      });
    return () => { cancelado = true; };
  }, [id, status, sale_status, rating, product_rating]);

  const actual = consulta && consulta.id === id ? consulta : null;

  return (
    <div className="p-6 border-b border-gray-200 dark:border-gray-800">
      <button
        onClick={() => { setAbierto(!abierto); }}
        className="w-full flex items-center justify-between text-left outline-none group"
      >
        <h3 className="text-md font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
          <ClipboardList size={18} className="text-teal-600 dark:text-teal-400" />
          Datos de la consulta
        </h3>
        {abierto ? (
          <ChevronUp size={18} className="text-gray-400 group-hover:text-teal-600 transition-colors" />
        ) : (
          <ChevronDown size={18} className="text-gray-400 group-hover:text-teal-600 transition-colors" />
        )}
      </button>

      {abierto && (
        <div className="animate-fade-in-up mt-4">
          {error ? (
            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
          ) : !actual ? (
            <p className="text-sm text-gray-400 dark:text-gray-500 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Cargando...</p>
          ) : (
            <DatosConsultaContenido key={actual.id} c={actual} editable={isAdminRole()} onActualizada={setConsulta} />
          )}
        </div>
      )}
    </div>
  );
}
