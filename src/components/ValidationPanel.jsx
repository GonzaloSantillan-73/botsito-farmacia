import React, { useState, useRef, useLayoutEffect } from 'react';
import { useCapaEsc } from '../lib/teclado';
import { CheckCircle, XCircle, User, Phone, Info, Image as ImageIcon, Calculator, ShoppingCart, Trash2, Plus, Send, ChevronDown, ChevronUp, UserCircle, IdCard, HeartPulse, Pencil, Save, X, Loader2, CalendarClock, Eraser, MapPin, ExternalLink, Store } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { adminFetch, getStaffSucursalId } from '../lib/adminAuth';
import StockSucursalesModal from './StockSucursalesModal';
import { pedidoPorProducto, alcanza, textoHay } from './stockSucursales';
import AvisoStock from './AvisoStock';
import { armarBorrador, leerBorrador } from './borradorCotizador';
import { formatPhone } from '../lib/formatPhone';
import ClientNotesPanel from './ClientNotesPanel';
import { confirmDialog, alertDialog } from '../lib/dialogService';
import OrderStatusPanel from './OrderStatusPanel';
import { SALE_STATUS_BADGES } from './Sidebar';
import { recortarNombre } from '../lib/recortarNombre';
import DatosConsultaPanel, { BloqueAnuncio } from './DatosConsulta';
import { CampoCantidad, CampoDescuento, PrecioConDescuento, hayDescuento, anchoNumero, SIN_FLECHAS, CantidadItem, AvisoUnidades, AvisoCantidad } from './CamposProducto';
import { leerCantidad, textoCantidad, precioDe, descuentoDe, comboAplicado } from './unidades';
import TiradorAncho, { useAnchoPanel } from './TiradorAncho';
import { tablaCotizacion } from './tablaCotizacion';
import BuscadorProducto, { AvisoPromo, mejorPromo, mejorPromoUnidad, mejorCombo, AvisoCombo, redondearPct } from './BuscadorProducto';

// Estados en los que la conversación ya está cerrada (mismo criterio que en ChatArea/Sidebar).
const ESTADOS_CERRADOS = ['finalizada', 'resolved', 'rejected'];

// Umbral de envío gratis que usa el Cotizador manual del operador.
const FREE_SHIPPING_THRESHOLD = 20000;

export default function ValidationPanel({
  activeConversation,
  activePrescription,
  prescriptionObraSocial,
  setPrescriptionObraSocial,
  prescriptionNotes,
  setPrescriptionNotes,
  handleUpdatePrescription,
  setModalImage,
  handleSendMessage,
  isAdmin = true,
  showMobile = false,
  onCloseMobile,
  // true = el chat se abrió desde el Directorio de Clientes: arriba se
  // muestran los datos de la consulta (inicio, demora, venta, etc.).
  mostrarDatosConsulta = false
}) {
  // Renglones que se están consultando en la ventana de stock (null = cerrada).
  const [itemsStock, setItemsStock] = useState(null);
  const [showRejectOptions, setShowRejectOptions] = useState(false);
  const [rejectReason, setRejectReason] = useState('Ilegible');
  const [isClientDataOpen, setIsClientDataOpen] = useState(false);
  const [clienteData, setClienteData] = useState(null);

  React.useEffect(() => {
    if (!activeConversation?.client_phone) {
      setClienteData(null);
      return;
    }
    supabase
      .from('clientes')
      .select('*')
      .eq('client_phone', activeConversation.client_phone)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) console.error('❌ [DEBUG-COMPONENT-ValidationPanel] Error en SELECT clientes:', error);
        setClienteData(data);
      });
  }, [activeConversation?.client_phone]);

  // Si el nombre/DNI de ESTE cliente cambia mientras la ficha ya está
  // abierta (ej. el bot lo termina de registrar, o se edita desde otra
  // sesión del CRM) y no vino de handleSaveClient de acá abajo (que ya
  // actualiza clienteData al toque), esto lo refleja igual sin esperar a
  // que cambie activeConversation.client_phone.
  React.useEffect(() => {
    const phone = activeConversation?.client_phone;
    if (!phone) return;
    const channel = supabase.channel(`validation-panel-cliente-${phone}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'clientes', filter: `client_phone=eq.${phone}` },
        (payload) => {
          if (payload.eventType === 'DELETE') return;
          setClienteData(payload.new);
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [activeConversation?.client_phone]);

  // Edición de la ficha del cliente (nombre, DNI, obra social y, sólo para el
  // admin, el teléfono). Se guarda contra el backend (no directo a Supabase
  // como el resto del panel) porque ahí es donde se valida el permiso y se
  // re-vincula el historial si el teléfono cambia.
  const [isEditingClient, setIsEditingClient] = useState(false);
  const [editNombre, setEditNombre] = useState('');
  const [editDni, setEditDni] = useState('');
  const [editObraSocial, setEditObraSocial] = useState('');
  const [editTelefono, setEditTelefono] = useState('');
  const [savingClient, setSavingClient] = useState(false);
  const [clientError, setClientError] = useState('');

  // Esc: cierra la ficha en el celular o cancela lo que se estaba editando.
  useCapaEsc(showMobile, () => onCloseMobile?.(), { modal: false, nivel: 1 });
  useCapaEsc(isEditingClient, () => { if (!savingClient) setIsEditingClient(false); }, { modal: false });
  useCapaEsc(showRejectOptions, () => setShowRejectOptions(false), { modal: false });

  const handleStartEditClient = () => {
    setEditNombre(clienteData?.nombre_completo || activeConversation.real_name || activeConversation.client_name || '');
    setEditDni(clienteData?.dni || '');
    setEditObraSocial(clienteData?.obra_social || '');
    setEditTelefono(activeConversation.client_phone || '');
    setClientError('');
    setIsEditingClient(true);
  };

  const handleCancelEditClient = () => {
    setIsEditingClient(false);
    setClientError('');
  };

  const handleSaveClient = async () => {
    setSavingClient(true);
    setClientError('');
    try {
      const body = {
        nombreCompleto: editNombre,
        dni: editDni,
        obraSocial: editObraSocial
      };
      if (isAdmin && editTelefono.trim() !== activeConversation.client_phone) {
        body.nuevoTelefono = editTelefono;
      }

      const res = await adminFetch(`/api/admin/clientes/${encodeURIComponent(activeConversation.client_phone)}`, {
        method: 'PUT',
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudieron guardar los datos del cliente.');

      setClienteData(prev => ({
        ...prev,
        nombre_completo: data.cliente.nombre_completo,
        dni: data.cliente.dni,
        obra_social: data.cliente.obra_social
      }));
      setIsEditingClient(false);
      // Si cambió el teléfono, la conversación se actualiza sola vía Realtime
      // (App.jsx escucha UPDATE de `conversations`), no hace falta tocarla acá.
    } catch (err) {
      console.error('❌ [DEBUG-COMPONENT-ValidationPanel] handleSaveClient() — error:', err);
      setClientError(err.message || 'Error guardando los datos del cliente.');
    } finally {
      setSavingClient(false);
    }
  };

  // Quote State
  const [anchoPanel, setAnchoPanel] = useAnchoPanel('ancho_panel_derecho');
  // El panel no se puede angostar tanto que corte los números del formulario:
  // se mide cuánto necesitan esas filas y se usa como ancho mínimo.
  const panelRef = useRef(null);
  const filasRef = useRef(null);
  const [anchoMinimo, setAnchoMinimo] = useState(280);
  useLayoutEffect(() => {
    const filas = filasRef.current;
    const panel = panelRef.current;
    let minimo = 280;
    if (filas && panel && filas.offsetWidth) {
      const margenes = panel.getBoundingClientRect().width - filas.getBoundingClientRect().width;
      filas.style.width = 'min-content';
      minimo = Math.max(minimo, Math.ceil(filas.getBoundingClientRect().width + margenes) + 1);
      filas.style.width = '';
    }
    if (minimo !== anchoMinimo) setAnchoMinimo(minimo);
  });
  const [quoteItems, setQuoteItems] = useState([]);
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemQuantity, setNewItemQuantity] = useState('1');
  const [newItemDiscount, setNewItemDiscount] = useState('0');
  const [newItemPromo, setNewItemPromo] = useState(null);
  const [nombreDePlex, setNombreDePlex] = useState(null);
  const [precioUnidadPlex, setPrecioUnidadPlex] = useState(null);
  const [promoUnidadPlex, setPromoUnidadPlex] = useState(null);
  const [comboPlex, setComboPlex] = useState(null);
  // El precio de un producto elegido de la lista es el de Plex: no se edita.
  const precioFijo = nombreDePlex !== null && newItemName === nombreDePlex;
  // Con la tilde OB.SOC el descuento es de obra social, no la promo.
  const [esObraSocial, setEsObraSocial] = useState(false);
  // El descuento sólo se puede escribir con OB.SOC; sin la tilde es el de la promo, o 0.
  const descuentoFijo = !esObraSocial;
  const promoVigente = descuentoFijo ? newItemPromo : null;
  const precioUnidad = precioFijo ? precioUnidadPlex : null;
  // Campo vacío = 1 caja.
  const nueva = leerCantidad(newItemQuantity || '1');
  // Con OB.SOC el precio de Plex se puede corregir. Se escribe el importe que
  // se ve (el de la cantidad cargada); si después cambia la cantidad, se
  // mantiene el precio por caja que salió de ahí.
  const [precioEditado, setPrecioEditado] = useState(null);
  const precioBloqueado = precioFijo && !esObraSocial;
  const editado = precioFijo && esObraSocial ? precioEditado : null;
  const precioCaja = editado ? (parseFloat(editado.texto) || 0) / editado.cantidad : parseFloat(newItemPrice);
  // El % que se va a aplicar: con promo, el de caja o el de la unidad.
  const descuentoNuevo = !promoVigente ? parseFloat(newItemDiscount) || 0
    : nueva.unidad ? promoUnidadPlex?.pct ?? 0 : promoVigente.pct;
  // El combo no corre con obra social.
  const combo = precioFijo && !nueva.unidad && !esObraSocial ? comboPlex : null;
  // Con un producto de Plex el campo muestra el importe de la
  // cantidad cargada; a mano muestra el precio que se está escribiendo.
  const porUnidad = nueva.unidad && precioUnidad > 0;
  const precioMostrado = precioFijo
    ? editado && (editado.texto === '' || editado.cantidad === (nueva.cantidad || 1)) ? editado.texto
      : String(Math.round((porUnidad ? precioUnidad : precioCaja) * (nueva.cantidad || 1) * 100) / 100)
    : newItemPrice;
  const pctMostrado = descuentoDe({ combo, quantity: nueva.cantidad, unidad: nueva.unidad, discount: descuentoNuevo });
  const puedeAgregar = Boolean(newItemName.trim() && newItemPrice) && (!editado || precioCaja > 0) && nueva.cantidad > 0 && (!nueva.unidad || precioUnidad > 0);

  const cambiarObraSocial = (tildado) => {
    setEsObraSocial(tildado);
    // Sin obra social vuelve el precio de Plex.
    setPrecioEditado(null);
    // Al tildar queda el mismo número que se venía viendo.
    if (tildado && promoVigente) setNewItemDiscount(String(redondearPct(descuentoNuevo)));
    // Al destildar se va lo escrito a mano y vuelve el descuento de la promo.
    if (!tildado) setNewItemDiscount(String(newItemPromo?.pct ?? 0));
  };

  // Con obra social no se venden unidades: al cargarlas se destilda y se bloquea OB.SOC.
  // Se enciende al querer tildarlo con unidades; cualquier cambio de cantidad lo apaga.
  const [avisoObraSocial, setAvisoObraSocial] = useState(false);
  const cambiarCantidad = (texto) => {
    setAvisoObraSocial(false);
    setNewItemQuantity(texto);
    if (esObraSocial && leerCantidad(texto).unidad) cambiarObraSocial(false);
  };

  const [productoPlex, setProductoPlex] = useState(null);

  const elegirProducto = (p) => {
    setProductoPlex({ plexId: p.id, porCaja: p.unidadesPorCaja });
    const mejor = mejorPromo(p);
    setNewItemName(p.nombre);
    setNewItemPrice(String(p.precio));
    setNewItemDiscount(String(mejor?.pct ?? 0));
    setNewItemPromo(mejor);
    setEsObraSocial(false);
    setPrecioEditado(null);
    setNombreDePlex(p.nombre);
    setPrecioUnidadPlex(p.precioUnidad);
    setPromoUnidadPlex(mejorPromoUnidad(p));
    setComboPlex(mejorCombo(p));
  };

  const escribirNombre = (valor) => {
    setNewItemName(valor);
    // Al cambiar el nombre ya no es ese producto: se va también su precio.
    if (precioFijo) setNewItemPrice('');
    setNombreDePlex(null);
    // Otro producto: la promo del anterior no corresponde.
    if (promoVigente) setNewItemDiscount('0');
    setNewItemPromo(null);
  };
  const [shippingCost, setShippingCost] = useState('');
  const [enviandoCotizacion, setEnviandoCotizacion] = useState(false);
  const [errorCotizacion, setErrorCotizacion] = useState('');

  const rejectionReasons = [
    'Ilegible',
    'Vencida',
    'Falta firma/sello',
    'Obra social no adherida',
    'Otro (especificar en notas)'
  ];

  const handleRejectConfirm = () => {
    handleUpdatePrescription('rejected', rejectReason);
    setShowRejectOptions(false);
  };

  const handleAddQuoteItem = () => {
    if (!puedeAgregar) return;
    setQuoteItems([...quoteItems, {
      id: crypto.randomUUID(),
      name: newItemName,
      price: precioCaja,
      quantity: nueva.cantidad,
      unidad: nueva.unidad,
      unitPrice: precioUnidad,
      // Sólo si sigue siendo el producto de la lista: con él se consulta el stock.
      ...(precioFijo && productoPlex),
      ...(combo && { combo }),
      ...(esObraSocial && { soloCaja: true }),
      discount: Math.min(100, Math.max(0, parseFloat(newItemDiscount) || 0)),
      ...(promoVigente && { promo: promoVigente.texto, promoUnidad: promoUnidadPlex }),
      ...(esObraSocial && parseFloat(newItemDiscount) > 0 && { obraSocial: true })
    }]);
    setNewItemPromo(null);
    setEsObraSocial(false);
    setPrecioEditado(null);
    setNewItemName('');
    setNewItemPrice('');
    setNewItemQuantity('1');
    setNewItemDiscount('0');
  };

  const handleRemoveQuoteItem = (id) => {
    setQuoteItems(quoteItems.filter(item => item.id !== id));
  };

  const handleQuoteItemQuantityChange = (id, { cantidad, unidad }) => {
    setQuoteItems(quoteItems.map(item =>
      item.id === id ? { ...item, quantity: cantidad, unidad } : item
    ));
  };

  const resetCotizacion = () => {
    setQuoteItems([]);
    setShippingCost('');
    setNewItemName('');
    setNewItemPrice('');
    setNewItemQuantity('1');
    setNewItemDiscount('0');
    setNewItemPromo(null);
    setEsObraSocial(false);
  };

  // Evita que el efecto de "autoguardar" (más abajo) reguarde el mismo
  // borrador que el efecto de "cargar" acaba de leer para esta conversación.
  const skipNextDraftSaveRef = React.useRef(true);

  // Los ítems del cotizador y el costo de envío se guardan por conversación
  // (cotizador_draft, ver conversations_cotizador_draft.sql) y se recargan acá:
  // al cambiar de chat o recargar la página siguen como estaban. Si el chat lo
  // toma otra sucursal, los productos quedan pero el envío arranca vacío. El
  // resto del formulario es local a esta apertura.
  React.useEffect(() => {
    const borrador = leerBorrador(activeConversation?.cotizador_draft, activeConversation?.sucursal_id);
    setQuoteItems(borrador.items);
    setShippingCost(borrador.envio);
    setNewItemName('');
    setNewItemPrice('');
    setNewItemQuantity('1');
    setNewItemDiscount('0');
    setNewItemPromo(null);
    setEsObraSocial(false);
    skipNextDraftSaveRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConversation?.id, activeConversation?.sucursal_id]);

  // Autoguarda el borrador del cotizador cada vez que cambia (agregar/quitar/
  // editar cantidad o envío, o limpiarlo), sin depender de que alguien se
  // acuerde de guardarlo a mano.
  React.useEffect(() => {
    if (skipNextDraftSaveRef.current) {
      skipNextDraftSaveRef.current = false;
      return;
    }
    if (!activeConversation?.id) return;
    const borrador = armarBorrador(quoteItems, shippingCost, activeConversation.sucursal_id);
    supabase.from('conversations').update({ cotizador_draft: borrador }).eq('id', activeConversation.id)
      .then(({ error }) => {
        if (error) console.error('❌ [DEBUG-COMPONENT-ValidationPanel] Error guardando el borrador del cotizador:', error);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteItems, shippingCost]);

  // El cotizador NO se vacía solo al enviar (ver handleSendQuote): así el
  // operador puede seguir sumando o corrigiendo ítems del mismo pedido sin
  // rearmar el carrito de cero. Este botón es la forma explícita de arrancar
  // de nuevo cuando ya se terminó por completo con ese cliente.
  const handleLimpiarCotizacion = async () => {
    if (quoteItems.length > 0 && !(await confirmDialog('¿Vaciar el cotizador? Se van a borrar los productos cargados.', { danger: true, confirmText: 'Vaciar' }))) return;
    resetCotizacion();
  };

  // Stock de lo que hay en el carrito, para marcar en rojo lo que no tiene la
  // sucursal que atiende la consulta. La respuesta trae todas las sucursales,
  // así que al derivar el chat cambia solo, sin volver a consultar.
  const [stockCarrito, setStockCarrito] = useState([]);
  const idsCarrito = [...new Set(quoteItems.map(item => item.plexId).filter(Boolean))].sort().join(',');
  React.useEffect(() => {
    setStockCarrito([]);
    if (!idsCarrito) return undefined;
    let vigente = true;
    (async () => {
      try {
        // La API acepta hasta 20 productos por consulta.
        const res = await adminFetch('/api/productos/stock', { method: 'POST', body: JSON.stringify({ ids: idsCarrito.split(',').slice(0, 20) }) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        if (vigente) setStockCarrito(data.sucursales);
      } catch (err) {
        console.error('No se pudo consultar el stock del carrito:', err.message);
      }
    })();
    return () => { vigente = false; };
  }, [idsCarrito]);

  const sucursalQueAtiende = activeConversation?.sucursal_id || getStaffSucursalId();
  const stockPropio = stockCarrito.find(s => s.id === sucursalQueAtiende)?.stock;
  const pedidoCarrito = pedidoPorProducto(quoteItems);
  // Texto del aviso, o null si alcanza o no se sabe.
  const faltaStock = (item) => {
    const hay = stockPropio?.[item.plexId];
    // Sin dato (cargado a mano, sin respuesta o pasado el límite): no se marca.
    if (!hay || alcanza(pedidoCarrito.find(p => p.plexId === item.plexId), hay)) return null;
    return hay.cajas > 0 || hay.sueltas > 0 ? `No alcanza en la sucursal (hay ${textoHay(hay)})` : 'No hay en la sucursal';
  };

  const subtotal = quoteItems.reduce((acc, item) => acc + (precioDe(item) * item.quantity), 0);
  const totalDiscount = quoteItems.reduce((acc, item) => acc + (precioDe(item) * item.quantity * (descuentoDe(item) / 100)), 0);
  const totalItems = subtotal - totalDiscount;
  const envioGratis = totalItems >= FREE_SHIPPING_THRESHOLD;
  const finalShippingCost = envioGratis ? 0 : (parseFloat(shippingCost) || 0);
  const total = totalItems + finalShippingCost;

  // Con el pago ya confirmado no tiene sentido seguir cotizando en esta
  // misma conversación: si el cliente quiere algo más, es un pedido nuevo y
  // aparte (nueva conversación), no algo que se pueda sumar a lo ya cobrado.
  const pagoConfirmado = activeConversation?.payment_status === 'confirmado';

  const handleSendQuote = async () => {
    if (quoteItems.length === 0 || enviandoCotizacion) return;
    setEnviandoCotizacion(true);
    setErrorCotizacion('');

    let message = `📋 *Carrito*\n`;
    message += envioGratis
      ? `🎉 *¡Envío gratis!* (supera los $${FREE_SHIPPING_THRESHOLD.toLocaleString('es-AR')})\n\n`
      : `*Envío gratis* a partir de $${FREE_SHIPPING_THRESHOLD.toLocaleString('es-AR')} (faltan $${(FREE_SHIPPING_THRESHOLD - totalItems).toFixed(2)})\n\n`;

    const itemsParaGuardar = quoteItems.map(item => ({
      nombre: item.name,
      precio_unitario: precioDe(item),
      cantidad: item.quantity,
      ...(item.unidad && { unidad: true }),
      ...(comboAplicado(item) && { etiqueta: item.combo.etiqueta }),
      descuento_pct: descuentoDe(item),
      total_item: precioDe(item) * item.quantity * (1 - descuentoDe(item) / 100)
    }));

    message += tablaCotizacion({
      columnaDescuento: quoteItems.some(item => item.obraSocial) ? 'DESC/COB' : 'DESC',
      items: itemsParaGuardar.map(p => ({ nombre: p.nombre, precio: p.precio_unitario, cantidad: textoCantidad(p.cantidad, p.unidad), pct: redondearPct(p.descuento_pct), etiqueta: p.etiqueta, total: p.total_item })),
      subtotal,
      descuento: totalDiscount,
      envio: envioGratis ? 'GRATIS' : (finalShippingCost > 0 ? `$${finalShippingCost.toFixed(2)}` : null),
      total
    });

    try {
      if (handleSendMessage) {
        await handleSendMessage(message);
      }

      // Además del mensaje de texto al chat, guardamos la cotización de forma
      // estructurada para poder listarla después en el Historial de Pedidos.
      const { error } = await supabase.from('pedidos_cotizados').insert([{
        conversation_id: activeConversation?.id || null,
        client_phone: activeConversation?.client_phone,
        items: itemsParaGuardar,
        subtotal,
        descuento_total: totalDiscount,
        costo_envio: finalShippingCost,
        envio_gratis: envioGratis,
        total
      }]);
      if (error) throw error;
    } catch (err) {
      console.error('❌ [DEBUG-COMPONENT-ValidationPanel] Error enviando/guardando la cotización:', err);
      setErrorCotizacion(err.message || 'No se pudo guardar la cotización en el historial de pedidos.');
    } finally {
      setEnviandoCotizacion(false);
    }
  };

  // Se llama al marcar "Pago confirmado" en Estado del Pedido: deja una copia
  // permanente de ESTE pedido puntual (ítems + total actuales del Cotizador)
  // en pedidos_confirmados -para sumarlo en el Monto Total de Métricas- y
  // recién ahí vacía el Cotizador para que un pedido nuevo del mismo cliente
  // en la misma conversación no se mezcle con lo ya cobrado.
  const handlePagoConfirmado = async () => {
    if (quoteItems.length > 0) {
      const items = quoteItems.map(item => {
        const itemDiscount = precioDe(item) * item.quantity * (descuentoDe(item) / 100);
        return {
          nombre: item.name,
          precio_unitario: precioDe(item),
          cantidad: item.quantity,
          ...(item.unidad && { unidad: true }),
          descuento_pct: descuentoDe(item),
          subtotal: (precioDe(item) * item.quantity) - itemDiscount
        };
      });

      const pedido = {
        conversation_id: activeConversation?.id || null,
        client_phone: activeConversation?.client_phone,
        items,
        total,
        // Netos del descuento ya aplicado (subtotal + costo_envio = total),
        // para poder desglosarlos en la tabla de "Detalle de consultas" de
        // Métricas sin tener que recalcular nada ahí.
        subtotal: totalItems,
        costo_envio: finalShippingCost,
        // Se guarda explícito (no se deduce después del costo de envío): el
        // mínimo para envío gratis puede cambiar con el tiempo.
        envio_gratis: envioGratis,
        sucursal_id: activeConversation?.sucursal_id || null
      };
      let { error } = await supabase.from('pedidos_confirmados').insert([pedido]);
      // Sin la columna nueva (falta correr supabase/metricas_base.sql) se
      // guarda igual sin ese dato: el pedido no se pierde por esto.
      if (error && /envio_gratis/.test(error.message || '')) {
        const { envio_gratis: _envioGratis, ...pedidoSinEnvioGratis } = pedido;
        ({ error } = await supabase.from('pedidos_confirmados').insert([pedidoSinEnvioGratis]));
      }
      if (error) {
        console.error('❌ [DEBUG-COMPONENT-ValidationPanel] Error guardando el pedido confirmado en el historial:', error);
        // Antes esta falla pasaba en silencio y la venta quedaba fuera de
        // Métricas. Ahora se avisa y el Cotizador NO se vacía, para que no se
        // pierdan los productos de ese pedido.
        alertDialog('El pago quedó confirmado, pero no se pudo guardar el pedido en el historial ni en Métricas.\n\nNo borres el Cotizador y avisale a Sistemas para que lo carguen.', { danger: true });
        return;
      }
    }

    resetCotizacion();
  };

  return (
    <div ref={panelRef} className={`${showMobile ? 'fixed inset-0 z-40 flex' : 'hidden'} md:relative md:inset-auto md:z-10 md:flex w-full md:min-w-(--ancho-minimo) ${anchoPanel ? 'md:w-(--ancho-panel) md:max-w-[50vw] md:shrink-0' : 'md:w-1/4 md:max-w-sm'} @container bg-white dark:bg-gray-900 border-l border-gray-200 dark:border-gray-800 flex-col shadow-sm overflow-hidden`} style={{ '--ancho-minimo': `${anchoMinimo}px`, ...(anchoPanel && { '--ancho-panel': `${anchoPanel}px` }) }}>
      <TiradorAncho onCambiar={setAnchoPanel} />
      {itemsStock && (
        <StockSucursalesModal
          items={itemsStock}
          miSucursalId={getStaffSucursalId()}
          onClose={() => setItemsStock(null)}
        />
      )}
      <div className="md:hidden flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-800 shrink-0">
        <span className="text-sm font-bold text-gray-700 dark:text-gray-300">Ficha del cliente</span>
        <button onClick={() => { onCloseMobile && onCloseMobile(); }} className="p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors">
          <X size={18} />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {mostrarDatosConsulta && activeConversation && <DatosConsultaPanel conversation={activeConversation} />}
        {!mostrarDatosConsulta && activeConversation?.anuncio && (
          <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-800"><BloqueAnuncio anuncio={activeConversation.anuncio} /></div>
        )}
        {/* La validación de receta dispara un mensaje automático al cliente
            (aprobada/rechazada) por /api/messages/send, bloqueado para el
            admin en el backend: por eso queda fuera de su vista, igual que
            el resto de las acciones operativas de atención. */}
        {!isAdmin && activePrescription && activePrescription.status === 'pending' ? (
          <div className="p-6">
            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-4 border-b dark:border-gray-700 pb-2 flex items-center gap-2">
               <span className="w-2 h-6 bg-amber-400 rounded-full inline-block"></span>
               Validación de Receta
            </h3>

            <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-2 mb-6 border border-gray-100 dark:border-gray-700">
               <div
                 className="relative rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 min-h-[150px] flex items-center justify-center cursor-zoom-in group"
                 onClick={() => { setModalImage(activePrescription.image_url); }}
               >
                  <img
                    src={activePrescription.image_url}
                    alt="Receta Ampliada"
                    className="w-full h-auto object-contain max-h-64 transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute top-2 right-2 bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm p-1.5 rounded-md shadow-sm text-xs font-medium text-gray-600 dark:text-gray-300 flex items-center gap-1">
                     <ImageIcon size={14}/> Ampliar
                  </div>
               </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase mb-1">Obra Social / Prepaga</label>
                <input
                  type="text"
                  value={prescriptionObraSocial}
                  onChange={(e) => { setPrescriptionObraSocial(e.target.value); }}
                  className="w-full p-2.5 border border-gray-300 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 rounded-lg focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none text-sm"
                  placeholder="Ej: OSDE, IOMA..."
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase mb-1">Notas del Farmacéutico</label>
                <textarea
                  value={prescriptionNotes}
                  onChange={(e) => { setPrescriptionNotes(e.target.value); }}
                  className="w-full p-2.5 border border-gray-300 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 rounded-lg focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none h-24 resize-none text-sm"
                  placeholder="Anotaciones internas (si se rechaza por 'Otro', escribe aquí el motivo)..."
                ></textarea>
              </div>

              {!showRejectOptions ? (
                <div className="pt-4 grid grid-cols-2 gap-3">
                  <button
                    onClick={() => { handleUpdatePrescription('approved'); }}
                    className="flex items-center justify-center gap-2 py-2.5 px-4 bg-green-500 hover:bg-green-600 text-white rounded-lg font-medium shadow-sm transition-colors text-sm"
                  >
                    <CheckCircle size={18} /> Aprobar
                  </button>
                  <button
                    onClick={() => { setShowRejectOptions(true); }}
                    className="flex items-center justify-center gap-2 py-2.5 px-4 bg-red-500 hover:bg-red-600 text-white rounded-lg font-medium shadow-sm transition-colors text-sm"
                  >
                    <XCircle size={18} /> Rechazar
                  </button>
                </div>
              ) : (
                <div className="pt-4 p-3 border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950 rounded-lg space-y-3">
                  <label className="block text-xs font-semibold text-red-800 dark:text-red-400 uppercase">Motivo del rechazo</label>
                  <select
                    value={rejectReason}
                    onChange={(e) => { setRejectReason(e.target.value); }}
                    className="w-full p-2 border border-red-300 dark:border-red-800 dark:bg-gray-800 rounded text-sm text-gray-800 dark:text-gray-100 outline-none focus:border-red-500"
                  >
                    {rejectionReasons.map(reason => (
                      <option key={reason} value={reason}>{reason}</option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setShowRejectOptions(false); }}
                      className="flex-1 py-2 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 rounded font-medium transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={handleRejectConfirm}
                      className="flex-1 py-2 text-sm bg-red-600 hover:bg-red-700 text-white rounded font-medium transition-colors shadow-sm"
                    >
                      Confirmar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="p-6">
             <button
               onClick={() => { const nuevoValor = !isClientDataOpen; setIsClientDataOpen(nuevoValor); }}
               className="w-full flex items-center justify-between text-left mb-2 outline-none group"
             >
               <h3 className="text-md font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                 <UserCircle size={18} className="text-teal-600 dark:text-teal-400"/>
                 Datos del Cliente
               </h3>
               {isClientDataOpen ? (
                 <ChevronUp size={18} className="text-gray-400 group-hover:text-teal-600 transition-colors" />
               ) : (
                 <ChevronDown size={18} className="text-gray-400 group-hover:text-teal-600 transition-colors" />
               )}
             </button>

             {isClientDataOpen && (
               <div className="animate-fade-in-up mt-3">
                 {activeConversation ? (
                    <div className="space-y-4">
                        <div className="min-w-0">
                          {!isEditingClient && (
                            <div className="flex justify-end mb-1.5">
                              <button
                                onClick={handleStartEditClient}
                                className="flex items-center gap-1 text-xs font-medium text-teal-600 hover:text-teal-700 transition-colors"
                              >
                                <Pencil size={12} /> Editar datos
                              </button>
                            </div>
                          )}

                          {isEditingClient ? (
                            <div className="bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700 p-3 space-y-2.5 text-sm">
                              <div>
                                <label className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase mb-1">Nombre completo</label>
                                <input
                                  type="text"
                                  value={editNombre}
                                  onChange={(e) => { setEditNombre(e.target.value); }}
                                  className="w-full p-1.5 border border-gray-300 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 rounded text-sm focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase mb-1">Teléfono</label>
                                <input
                                  type="text"
                                  value={editTelefono}
                                  onChange={(e) => { setEditTelefono(e.target.value); }}
                                  disabled={!isAdmin}
                                  className="w-full p-1.5 border border-gray-300 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 rounded text-sm focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none disabled:bg-gray-100 dark:disabled:bg-gray-800 disabled:text-gray-400"
                                />
                                <p className="text-[10px] text-gray-400 mt-1">
                                  {isAdmin
                                    ? 'Corrige el dato guardado; no cambia el WhatsApp real del cliente.'
                                    : 'Sólo el administrador puede modificar el teléfono.'}
                                </p>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase mb-1">DNI</label>
                                <input
                                  type="text"
                                  value={editDni}
                                  onChange={(e) => { setEditDni(e.target.value); }}
                                  className="w-full p-1.5 border border-gray-300 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 rounded text-sm focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase mb-1">Obra social</label>
                                <input
                                  type="text"
                                  value={editObraSocial}
                                  onChange={(e) => { setEditObraSocial(e.target.value); }}
                                  className="w-full p-1.5 border border-gray-300 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 rounded text-sm focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none"
                                />
                              </div>

                              {clientError && <p className="text-xs text-rose-600">{clientError}</p>}

                              <div className="flex gap-2 pt-1">
                                <button
                                  onClick={handleCancelEditClient}
                                  disabled={savingClient}
                                  className="flex-1 flex items-center justify-center gap-1 py-1.5 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 rounded font-medium transition-colors disabled:opacity-50"
                                >
                                  <X size={14} /> Cancelar
                                </button>
                                <button
                                  onClick={handleSaveClient}
                                  disabled={savingClient}
                                  className="flex-1 flex items-center justify-center gap-1 py-1.5 text-xs bg-teal-600 hover:bg-teal-700 text-white rounded font-medium transition-colors disabled:opacity-50"
                                >
                                  {savingClient ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                                  {savingClient ? 'Guardando...' : 'Guardar'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700 p-3 space-y-2.5 text-sm">
                              <div className="flex justify-between items-center">
                                <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5"><User size={14} className="text-gray-400" /> Nombre</span>
                                <span className="font-medium text-gray-900 dark:text-gray-100 truncate max-w-[140px]" title={clienteData?.nombre_completo || activeConversation.real_name || activeConversation.client_name}>
                                  {recortarNombre(clienteData?.nombre_completo || activeConversation.real_name || activeConversation.client_name)}
                                </span>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5"><Phone size={14} className="text-gray-400" /> Número</span>
                                <span className="font-medium text-gray-800 dark:text-gray-200">{formatPhone(activeConversation.client_phone)}</span>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5"><IdCard size={14} className="text-gray-400" /> DNI</span>
                                <span className="font-medium text-gray-800 dark:text-gray-200">{clienteData?.dni || 'N/A'}</span>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5"><HeartPulse size={14} className="text-gray-400" /> Obra social</span>
                                <span className="font-medium text-gray-800 dark:text-gray-200 truncate max-w-[140px]" title={clienteData?.obra_social || 'Ninguna'}>
                                  {clienteData?.obra_social || 'Ninguna'}
                                </span>
                              </div>
                              {clienteData?.created_at && (
                                <div className="flex justify-between items-center">
                                  <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5"><CalendarClock size={14} className="text-gray-400" /> Cliente desde</span>
                                  <span className="font-medium text-gray-800 dark:text-gray-200">
                                    {new Date(clienteData.created_at).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                                  </span>
                                </div>
                              )}
                              {/* Ubicación marcada desde el chat ("Marcar como ubicación", ver supabase/ubicacion_cliente.sql). */}
                              <div className="flex justify-between items-start gap-2">
                                <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5 shrink-0"><MapPin size={14} className="text-gray-400" /> Ubicación</span>
                                {clienteData?.ubicacion_lat != null && clienteData?.ubicacion_lng != null ? (
                                  <span className="text-right min-w-0">
                                    <a
                                      href={`https://www.google.com/maps?q=${clienteData.ubicacion_lat},${clienteData.ubicacion_lng}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-medium text-teal-600 dark:text-teal-400 hover:underline"
                                    >
                                      Ver en mapa <ExternalLink size={12} />
                                    </a>
                                    {(clienteData.ubicacion_label || clienteData.ubicacion_at) && (
                                      <span className="block text-[11px] text-gray-400 dark:text-gray-500 truncate max-w-[160px]" title={clienteData.ubicacion_label || undefined}>
                                        {clienteData.ubicacion_label || `Marcada el ${new Date(clienteData.ubicacion_at).toLocaleDateString('es-AR')}`}
                                      </span>
                                    )}
                                  </span>
                                ) : (
                                  <span className="text-right text-xs text-gray-400 dark:text-gray-500">Sin marcar</span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                       {activePrescription && activePrescription.status !== 'pending' && (
                         <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-4 border border-gray-100 dark:border-gray-700">
                            <h5 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-3">Receta Actual</h5>
                            <div className="space-y-2 text-sm">
                               <div className="flex justify-between border-b border-gray-200 dark:border-gray-700 pb-2">
                                  <span className="text-gray-600 dark:text-gray-400">Estado</span>
                                  <span className={`font-medium ${activePrescription.status === 'approved' ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                                    {activePrescription.status === 'approved' ? 'Aprobada' : 'Rechazada'}
                                  </span>
                               </div>
                               <div className="flex justify-between pb-1">
                                  <span className="text-gray-600 dark:text-gray-400">Obra Social</span>
                                  <span className="font-medium text-teal-600 dark:text-teal-400">{activePrescription.obra_social || 'N/A'}</span>
                               </div>
                            </div>
                         </div>
                       )}
                    </div>
                 ) : (
                    <div className="flex flex-col items-center justify-center h-48 text-gray-400">
                       <User size={48} className="mb-2 text-gray-300 dark:text-gray-700" />
                       <p className="text-sm text-center">Selecciona un chat para ver los detalles del cliente</p>
                    </div>
                 )}
               </div>
             )}
          </div>
        )}

        {/* Cotizador / Preparación (oculto en conversaciones cerradas/Historial,
            y por completo para el admin: rol de solo supervisión, no cotiza).
            Bloqueado (no colapsable) mientras el bot todavía atiende solo el
            chat: mismo criterio que esModoBot en ChatArea.jsx. */}
        {!isAdmin && activeConversation && !ESTADOS_CERRADOS.includes(activeConversation.status) && (() => {
          const esModoBot = activeConversation.status !== 'esperando' && !activeConversation.sucursal_id;
          return (
          <div className={`p-6 border-t border-gray-200 dark:border-gray-800 bg-[#f8f9fa] dark:bg-gray-900 ${esModoBot ? 'opacity-60' : ''}`}>
            {/* Siempre abierto: no se puede plegar. Sólo queda oculto mientras
                el bot atiende solo el chat. */}
            <div
              title={esModoBot ? 'El bot todavía está atendiendo este chat: tomá la consulta para poder cotizar.' : undefined}
              className={`w-full flex items-center justify-between text-left mb-2 ${esModoBot ? 'cursor-not-allowed' : ''}`}
            >
              <h3 className="text-md font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                <ShoppingCart size={18} className="text-teal-600 dark:text-teal-400" />
                Carrito
              </h3>
              <span className="ml-auto text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">Envío gratis desde ${FREE_SHIPPING_THRESHOLD.toLocaleString('es-AR')}</span>
            </div>

            {!esModoBot && (
              <div className="space-y-3 bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm mt-3 animate-fade-in-up">
                {pagoConfirmado ? (
                  <div className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-3">
                    <Info size={16} className="shrink-0 mt-0.5 text-gray-400" />
                    <span>Ya se confirmó el pago de este pedido. Si el cliente quiere comprar algo más, iniciá una conversación nueva.</span>
                  </div>
                ) : (
                <>
                {/* Formulario para agregar item */}
                <div className="grid grid-cols-12 gap-2">
                  <div className="col-span-12 relative">
                    <BuscadorProducto
                      placeholder="Medicamento / Producto"
                      title="Buscar un producto (Alt+B)"
                      data-atajo="carrito"
                      className="w-full text-sm p-2 border border-gray-300 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 rounded focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none"
                      value={newItemName}
                      onChange={escribirNombre}
                      onElegir={elegirProducto}
                    />
                  </div>
                  <div ref={filasRef} className="col-span-12 min-w-0 space-y-2">
                  <div className="flex gap-2">
                  <div className="flex-1">
                    {hayDescuento(precioMostrado, pctMostrado) && <span className="block text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-0.5">Precio original</span>}
                    <div className="relative">
                      <span className="absolute left-2 top-2 text-gray-500 text-sm">$</span>
                      <input
                        type="number"
                        min="0"
                        placeholder="Precio" autoComplete="off" data-lpignore="true" data-1p-ignore="true" data-form-type="other"
                        style={anchoNumero(precioMostrado || 'Precio', '2.25rem')}
                        className={`w-full text-sm pl-6 p-2 ${SIN_FLECHAS} border border-gray-300 dark:border-gray-600 dark:text-gray-100 rounded focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none ${precioBloqueado ? 'bg-gray-100 dark:bg-gray-800 cursor-not-allowed' : 'dark:bg-gray-900'}`}
                        readOnly={precioBloqueado}
                        title={precioBloqueado ? 'Precio de Plex: sólo se puede modificar con obra social (OB.SOC)' : undefined}
                        value={precioMostrado}
                        onKeyDown={e => { if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault(); }}
                        onChange={e => {
                          const raw = e.target.value;
                          // Sólo se toca el valor si efectivamente quedó negativo (ej.
                          // pegado con Ctrl+V, que el onKeyDown no filtra): así no se
                          // rompe el tipeo normal de decimales ("12." mientras se
                          // termina de escribir "12.50").
                          const valor = raw !== '' && Number(raw) < 0 ? String(Math.max(0, Number(raw))) : raw;
                          if (precioFijo) setPrecioEditado({ texto: valor, cantidad: nueva.cantidad || 1 });
                          else setNewItemPrice(valor);
                        }}
                      />
                    </div>
                  </div>
                  <PrecioConDescuento precio={precioMostrado} descuento={pctMostrado} />
                  </div>
                  <div className="flex gap-2">
                  <CampoCantidad value={newItemQuantity} onChange={cambiarCantidad} title="Cantidad" />
                  <CampoDescuento
                    angosto
                    title={descuentoFijo ? 'Sólo se puede cambiar con obra social: tildá OB.SOC' : 'Descuento (%)'}
                    readOnly={descuentoFijo}
                    value={promoVigente ? redondearPct(descuentoNuevo) : newItemDiscount}
                    onChange={e => {
                      const raw = e.target.value;
                      if (raw === '') { setNewItemDiscount(''); return; }
                      const clamped = Math.min(100, Math.max(0, Math.trunc(Number(raw))));
                      setNewItemDiscount(String(clamped));
                    }}
                  />
                  <label className={`flex-1 flex items-center justify-center gap-1.5 text-xs text-gray-600 dark:text-gray-300 whitespace-nowrap select-none ${nueva.unidad ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`} title={nueva.unidad ? 'Con obra social no se venden unidades' : 'Descuento por obra social'}>
                    <input type="checkbox" aria-disabled={nueva.unidad} checked={esObraSocial} onChange={e => (nueva.unidad ? setAvisoObraSocial(true) : cambiarObraSocial(e.target.checked))} className="w-4 h-4 accent-teal-600" />
                    OB.SOC
                  </label>
                  <div className="w-11 shrink-0">
                    <button
                      onClick={handleAddQuoteItem}
                      disabled={!puedeAgregar}
                      className="w-full h-full flex items-center justify-center bg-teal-100 hover:bg-teal-200 text-teal-700 rounded transition-colors disabled:opacity-50"
                    >
                      <Plus size={18} />
                    </button>
                  </div>
                  </div>
                  </div>
                  <div className="col-span-12 empty:hidden"><AvisoCantidad texto={newItemQuantity} /></div>
                  {avisoObraSocial && nueva.unidad && <p role="alert" className="col-span-12 text-[11px] text-rose-600 dark:text-rose-400">No se puede usar obra social con la cantidad en unidades: cargá cajas (sin el punto).</p>}
                  <div className="col-span-12 empty:hidden"><AvisoStock producto={precioFijo ? productoPlex : null} sucursalId={sucursalQueAtiende} cantidad={nueva.cantidad} unidad={nueva.unidad} enCarrito={quoteItems} /></div>
                  {nueva.unidad ? (
                    <div className="col-span-12"><AvisoUnidades cantidad={nueva.cantidad} precioUnidad={precioUnidad} descuento={descuentoNuevo} promo={promoVigente} promoUnidad={promoUnidadPlex} /></div>
                  ) : (promoVigente || combo) && (
                    <div className="col-span-12"><AvisoPromo promo={promoVigente} /><AvisoCombo combo={combo} cantidad={nueva.cantidad} /></div>
                  )}
                </div>

                {/* Lista de Items */}
                {quoteItems.length > 0 && (
                  <div className="mt-4 space-y-2 max-h-48 overflow-y-auto pr-1 scrollbar-thin">
                    {quoteItems.map(item => {
                      const falta = faltaStock(item);
                      return (
                      <div key={item.id} className="bg-gray-50 dark:bg-gray-900 p-2 rounded border border-gray-100 dark:border-gray-700 text-sm">
                        <span className={`font-medium block truncate ${falta ? 'text-rose-600 dark:text-rose-400' : 'text-gray-800 dark:text-gray-200'}`}>{item.name}</span>
                        {falta && <span className="block text-xs font-semibold text-rose-600 dark:text-rose-400">{falta}</span>}
                        {/* El nombre puede cortarse; los números no: si no
                            entran al lado, bajan de renglón. */}
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                          <span className="text-xs text-gray-500 dark:text-gray-400">${precioDe(item).toFixed(2)} {item.unidad ? 'por unidad' : 'c/u'}{comboAplicado(item) ? ` - ${item.combo.etiqueta}` : descuentoDe(item) > 0 ? ` - ${redondearPct(descuentoDe(item))}% ${item.obraSocial ? 'desc/cob' : item.promo === undefined ? 'desc' : 'promo'}` : ''}</span>
                          <div className="flex items-center gap-2 ml-auto">
                            <CantidadItem cantidad={item.quantity} unidad={item.unidad} permiteUnidad={item.unitPrice > 0 && !item.soloCaja && !item.obraSocial} onCambiar={n => handleQuoteItemQuantityChange(item.id, n)} />
                            <span className="font-bold text-gray-900 dark:text-gray-100 whitespace-nowrap">
                              ${(precioDe(item) * item.quantity * (1 - descuentoDe(item) / 100)).toFixed(2)}
                            </span>
                            {item.plexId && (
                              <button onClick={() => setItemsStock([item])} title="Ver qué sucursales lo tienen" className="text-teal-600 hover:text-teal-700 dark:text-teal-400 transition-colors">
                                <Store size={16} />
                              </button>
                            )}
                            <button onClick={() => handleRemoveQuoteItem(item.id)} className="text-red-400 hover:text-red-600 transition-colors">
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}

                {quoteItems.some(item => item.plexId) && (
                  <button
                    type="button"
                    onClick={() => setItemsStock(quoteItems)}
                    className="w-full flex items-center justify-center gap-2 p-2 rounded-lg text-sm font-medium border border-teal-600 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950 transition-colors"
                  >
                    <Store size={16} /> ¿Qué sucursales lo tienen?
                  </button>
                )}

                {/* Totales */}
                {quoteItems.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-gray-200 dark:border-gray-700 text-sm space-y-1">
                    <div className="flex justify-between text-gray-600 dark:text-gray-400">
                      <span>Subtotal:</span>
                      <span>${subtotal.toFixed(2)}</span>
                    </div>
                    {totalDiscount > 0 && (
                      <div className="flex justify-between text-green-600 dark:text-green-400">
                        <span>Descuento:</span>
                        <span>-${totalDiscount.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center text-gray-600 dark:text-gray-400 py-1">
                      <span>Costo de Envío:</span>
                      {envioGratis ? (
                        <span className="text-green-600 dark:text-green-400 font-medium">Envío gratis</span>
                      ) : (
                        <div className="flex items-center gap-1 w-24">
                          <span className="text-gray-500">$</span>
                          <input
                            type="number"
                            min="0"
                            className="w-full p-1 text-right text-sm border border-gray-300 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 rounded focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none"
                            value={shippingCost}
                            onKeyDown={e => { if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault(); }}
                            onChange={e => {
                              const raw = e.target.value;
                              setShippingCost(raw !== '' && Number(raw) < 0 ? String(Math.max(0, Number(raw))) : raw);
                            }}
                            placeholder="0.00"
                          />
                        </div>
                      )}
                    </div>
                    <div className="flex justify-between font-bold text-lg text-gray-900 dark:text-gray-100 pt-1 border-t border-gray-100 dark:border-gray-800">
                      <span>Total:</span>
                      <span>${total.toFixed(2)}</span>
                    </div>

                    {errorCotizacion && <p className="text-xs text-rose-600 dark:text-rose-400 mt-2">{errorCotizacion}</p>}

                    <div className="flex gap-2 mt-3">
                      <button
                        onClick={handleSendQuote}
                        disabled={enviandoCotizacion}
                        className="flex-1 flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 text-white p-2 rounded-lg font-medium transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {enviandoCotizacion ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                        {enviandoCotizacion ? 'Enviando...' : 'Enviar Cotización al Chat'}
                      </button>
                      <button
                        onClick={handleLimpiarCotizacion}
                        disabled={enviandoCotizacion}
                        title="Limpiar / Nuevo presupuesto"
                        className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Eraser size={16} />
                      </button>
                    </div>
                  </div>
                )}
                </>
                )}
              </div>
            )}


          </div>
          );
        })()}

        {/* Estado del Pedido: seguimiento manual de pago/entrega que lleva el
            vendedor sobre lo cotizado a mano (oculto en conversaciones
            cerradas/Historial, igual que el Cotizador; y por completo para
            el admin, que no controla pagos ni envíos). */}
        {!isAdmin && (
          <OrderStatusPanel activeConversation={activeConversation} handleSendMessage={handleSendMessage} onPaymentConfirmed={handlePagoConfirmado} />
        )}

        {/* Observaciones del cliente: notas internas del operador + su ficha
            de datos (nombre/DNI/obra social) cargada por el bot. Persiste
            por cliente (no por conversación), así que se muestra siempre que
            haya un chat abierto, incluso en el Historial. */}
        {activeConversation && (
          <ClientNotesPanel conversationId={activeConversation.id} />
        )}

        {/* Muestra el motivo de cierre debajo de las observaciones si la conversación finalizó */}
        {activeConversation && activeConversation.sale_status && ESTADOS_CERRADOS.includes(activeConversation.status) && (
          <div className="p-6 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900">
            <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 mb-3">Resultado de la Gestión</h3>
            <div className={`p-3 rounded-lg border dark:text-gray-100 ${SALE_STATUS_BADGES[activeConversation.sale_status]?.className.replace('bg-', 'border-').replace('text-', '')}`}>
              <div className="font-semibold text-sm mb-1">{SALE_STATUS_BADGES[activeConversation.sale_status]?.label}</div>
              {(activeConversation.sale_status === 'otra' || activeConversation.sale_reason) && (
                <div className="text-xs text-gray-700 dark:text-gray-400 italic border-t border-black/10 dark:border-white/10 mt-2 pt-2">
                  "{activeConversation.sale_reason}"
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
