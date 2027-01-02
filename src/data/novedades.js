// Buzón de novedades: lo nuevo, lo mejorado y lo corregido del CRM, contado
// para las sucursales. Se agrega una entrada por cada cambio que se despliega
// (las más nuevas arriba). Ver INSTRUCCIONES_PARA_CLAUDE.md.
//
// Campos:
// - id: único y fijo (no cambiarlo nunca: con él se recuerda qué ya leyó cada usuario).
// - fecha: 'AAAA-MM-DD' del cambio.
// - tipo: 'nuevo' | 'mejora' | 'correccion'.
// - para: 'todos' (sucursales y administración) | 'admin' (sólo administración).
// - titulo: corto.
// - detalle: lista de párrafos cortos, en lenguaje simple (admite *negrita* como en WhatsApp).
export const NOVEDADES = [
  {
    id: '2027-01-02-estadisticas-de-anuncios',
    fecha: '2027-01-02',
    tipo: 'nuevo',
    para: 'admin',
    titulo: 'Estadísticas de los clientes que vienen de anuncios',
    detalle: [
      'En *Métricas* hay una sección nueva: cuántas consultas llegan por anuncios, si las respondieron, cuánto tardaron, cuántas compraron y cuánto vendió cada anuncio, comparado con el resto.',
      'Con *Ver* se abren esos chats. El Excel de métricas también lo incluye.'
    ]
  },
  {
    id: '2027-01-02-marca-de-anuncio',
    fecha: '2027-01-02',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Se ve qué clientes vienen de un anuncio',
    detalle: [
      'Los chats de clientes que tocaron un anuncio de Facebook o Instagram llevan la marca *Anuncio*, y en la barra de la derecha se ve cuál fue.'
    ]
  },
  {
    id: '2027-01-02-venta-no-concretada-editor',
    fecha: '2027-01-02',
    tipo: 'correccion',
    para: 'admin',
    titulo: 'Se quitó "Venta No Concretada" al corregir una venta',
    detalle: [
      'Al editar el resultado de una consulta solo se puede elegir *Venta Concretada* u *Otra Razón*.'
    ]
  },
  {
    id: '2026-12-30-devolucion-antes-o-despues-del-cierre',
    fecha: '2026-12-30',
    tipo: 'mejora',
    para: 'admin',
    titulo: 'Devolución por cierre: antes o después',
    detalle: [
      'En *Ajustes de Chat* podés elegir si los chats vuelven a *En espera* *antes* o *después* del cierre de la sucursal, y cargar el tiempo en horas y minutos (hasta 4 horas).',
      'Con *antes*, lo que la sucursal tome pasada esa hora se lo queda.'
    ]
  },
  {
    id: '2026-12-30-precio-editable-obra-social',
    fecha: '2026-12-30',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Con obra social se puede modificar el precio',
    detalle: [
      'Al tildar *OB.SOC* el precio de un producto de la lista se puede corregir. Si sacás la tilde vuelve el precio original.'
    ]
  },
  {
    id: '2026-12-29-stock-solo-con-stock',
    fecha: '2026-12-29',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'El stock por sucursal muestra solo las que alcanzan',
    detalle: [
      'La lista muestra solo las sucursales que tienen la cantidad completa de lo que se está pidiendo.'
    ]
  },
  {
    id: '2026-12-29-iconos-propios',
    fecha: '2026-12-29',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Iconos más simples',
    detalle: [
      'Se reemplazaron los dibujos de colores del panel por iconos más simples, en el stock por sucursal y en las marcas de los archivos.'
    ]
  },
  {
    id: '2026-12-29-stock-en-columnas',
    fecha: '2026-12-29',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'El stock por sucursal se ve en columnas',
    detalle: [
      'Al consultar un producto, hay una columna *Cajas* y otra *Unidades*, con las unidades sueltas de cada sucursal.'
    ]
  },
  {
    id: '2026-12-29-aviso-falta-stock-al-cargar',
    fecha: '2026-12-29',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Aviso de falta de stock al cargar la cantidad',
    detalle: [
      'En el *Carrito* y el *Armador de mensaje*, si la cantidad supera lo que tiene la sucursal, aparece debajo un aviso en rojo con lo que hay. El producto se puede agregar igual.'
    ]
  },
  {
    id: '2026-12-29-mensaje-dice-carrito',
    fecha: '2026-12-29',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'El mensaje al cliente ahora dice Carrito',
    detalle: [
      'Al enviar desde el *Carrito*, el mensaje de WhatsApp empieza con *Carrito* en vez de *Cotización*.'
    ]
  },
  {
    id: '2026-12-29-armador-igual-que-carrito',
    fecha: '2026-12-29',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'El Armador de mensaje funciona como el Carrito',
    detalle: [
      'El precio cambia con la cantidad y el campo *Desc.* está bloqueado: para escribir un descuento, tildá *OB.SOC*.'
    ]
  },
  {
    id: '2026-12-29-estado-pedido-sin-etiquetas',
    fecha: '2026-12-29',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Estado del Pedido más limpio',
    detalle: [
      'Se quitaron las etiquetas de *Pago* y *Entrega*. El paso en el que está el pedido se sigue viendo en el botón pintado.'
    ]
  },
  {
    id: '2026-12-29-precio-segun-cantidad',
    fecha: '2026-12-29',
    tipo: 'correccion',
    para: 'todos',
    titulo: 'El precio del Carrito cambia con la cantidad',
    detalle: [
      'Al elegir un producto de la lista, el precio de arriba muestra el importe de lo que cargaste en *Cant.*, sean cajas o unidades.'
    ]
  },
  {
    id: '2026-12-29-descuento-solo-con-obra-social',
    fecha: '2026-12-29',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'El descuento del Carrito sólo se escribe con obra social',
    detalle: [
      'El campo *Desc.* aparece bloqueado. Para escribir un descuento, tildá *OB.SOC*. Las promos se siguen aplicando solas.'
    ]
  },
  {
    id: '2026-12-28-stock-compacto',
    fecha: '2026-12-28',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'La lista de stock por sucursal es más corta',
    detalle: [
      'La cantidad que tiene cada sucursal ahora aparece a la derecha del nombre, así entran más sucursales sin tener que bajar.'
    ]
  },
  {
    id: '2026-12-28-armador-en-el-cursor',
    fecha: '2026-12-28',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'El armador de mensaje agrega el producto donde está el cursor',
    detalle: [
      'Tocá en el mensaje el lugar donde querés el producto (donde parpadea el *palito*) y después usá el armador: se agrega ahí, no siempre al final.'
    ]
  },
  {
    id: '2026-12-28-motivo-con-flecha',
    fecha: '2026-12-28',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'El motivo al finalizar se ve como lista desplegable',
    detalle: [
      'Al finalizar por *Otra razón*, el campo *Motivo* ahora tiene una flecha: tocalo y se despliega la lista.'
    ]
  },
  {
    id: '2026-12-28-atajo-carrito',
    fecha: '2026-12-28',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Atajo para ir al Carrito',
    detalle: [
      'Con *Alt+B* vas directo a buscar un producto en el *Carrito*. Con *Alt+M* volvés al mensaje.'
    ]
  },
  {
    id: '2026-12-28-lista-productos-flechas',
    fecha: '2026-12-28',
    tipo: 'correccion',
    para: 'todos',
    titulo: 'La lista de productos acompaña a las flechas',
    detalle: [
      'Al buscar un producto y bajar con las flechas, la lista ahora se desplaza sola para que siempre se vea el marcado.'
    ]
  },
  {
    id: '2026-12-28-atajos-de-teclado',
    fecha: '2026-12-28',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Manejar el CRM con el teclado',
    detalle: [
      'Con las *flechas* recorrés los chats, con *Enter* abrís uno y con *Esc* cerrás lo que esté abierto.',
      'Hay atajos con *Alt* para escribir, finalizar, derivar, abrir el directorio y más. Apretá *F2* para ver la lista completa.'
    ]
  },
  {
    id: '2026-12-26-sucursal-plex-select',
    fecha: '2026-12-26',
    tipo: 'mejora',
    para: 'admin',
    titulo: 'La sucursal de Plex se elige de una lista',
    detalle: [
      'En la configuración de cada sucursal ya no hay que escribir el ID de Plex: se elige por nombre.'
    ]
  },
  {
    id: '2026-12-26-stock-por-sucursal',
    fecha: '2026-12-26',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Ver qué sucursales tienen el pedido',
    detalle: [
      'En el *Carrito*, el botón *¿Qué sucursales lo tienen?* muestra las sucursales que tienen la cantidad de todos los productos.',
      'El ícono de local al lado de cada producto muestra el stock de ese solo. Funciona con productos elegidos de la lista.'
    ]
  },
  {
    id: '2026-12-24-envio-gratis-en-titulo',
    fecha: '2026-12-24',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Envío gratis a la vista en el Carrito',
    detalle: [
      'El mínimo para envío gratis ahora está al lado del título del *Carrito* y ya no aparece el aviso de cuánto falta.'
    ]
  },
  {
    id: '2026-12-24-2x1-y-3x2',
    fecha: '2026-12-24',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Los 2x1 y 3x2 se calculan solos',
    detalle: [
      'En el *Carrito* y el *Armador de mensaje*, al cargar la cantidad de cajas que pide la promo se descuenta solo.',
      'Es por caja, no corre con obra social y no se suma a otro descuento: queda el que más conviene. Las cajas tienen que ir en el mismo renglón.'
    ]
  },
  {
    id: '2026-12-24-venta-por-unidad',
    fecha: '2026-12-24',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Venta por unidad: punto adelante de la cantidad',
    detalle: [
      'En el *Carrito* y el *Armador de mensaje*, *1* es una caja y *.1* es 1 unidad (se muestra *1 u*).',
      'Se cobra el *precio por unidad de Plex*, con el recargo incluido. Si la promo corre por unidad, también se aplica; los 2x1, 3x2 y precios fijos son sólo por caja.',
      'Funciona con productos elegidos de la lista que Plex permita dividir. Con *obra social* (OB.SOC) sólo se venden cajas. Un *0* pasa a *1* y no se admiten cantidades como *1.5*.'
    ]
  },
  {
    id: '2026-12-24-fecha-flotante-y-notas',
    fecha: '2026-12-24',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Fecha a la vista y avisos más discretos en el chat',
    detalle: [
      'Debajo del contador de mensajes se ve *la fecha* de lo que estás mirando, y cambia mientras subís.',
      'Los avisos de *tomó, devolvió o pasó el chat* ahora son más chicos y cada uno tiene su ícono y color.'
    ]
  },
  {
    id: '2026-12-24-devolucion-automatica-a-espera',
    fecha: '2026-12-24',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Chats que vuelven solos a "En espera"',
    detalle: [
      'Si la sucursal *no le responde al cliente* a tiempo (60 minutos, se puede cambiar), o si *cierra* y le quedó un chat tomado (con 15 minutos de margen), el chat vuelve a *En espera* para que lo tome otra. El cliente no recibe ningún aviso.',
      'Los chats con pago confirmado o venta concretada *no se devuelven*. La administración lo configura en *Ajustes de Chat*.'
    ]
  },
  {
    id: '2026-12-24-barra-sin-cortar-numeros',
    fecha: '2026-12-24',
    tipo: 'correccion',
    para: 'todos',
    titulo: 'La barra derecha ya no corta los números',
    detalle: [
      'Al angostar la barra derecha, ahora *se frena* antes de que se corte el precio, la cantidad o el descuento. El nombre del producto sí puede verse recortado.'
    ]
  },
  {
    id: '2026-12-23-precio-con-descuento',
    fecha: '2026-12-23',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Precio original y con descuento a la vista',
    detalle: [
      'En el *Carrito* y el *Armador de mensaje*, al cargar un descuento se ven el *precio original* y el *precio con descuento*. Los campos dicen *Cant.* y *Desc.*, y el de cantidad ahora es más chico.'
    ]
  },
  {
    id: '2026-12-23-ancho-panel-derecho',
    fecha: '2026-12-23',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Ancho ajustable del panel derecho',
    detalle: [
      'En la computadora podés *arrastrar el borde izquierdo* del panel del Carrito para hacerlo más ancho o más angosto. Queda guardado; con *doble clic* vuelve al tamaño automático.'
    ]
  },
  {
    id: '2026-12-23-precio-plex-fijo',
    fecha: '2026-12-23',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'El precio de Plex no se modifica',
    detalle: [
      'Cuando elegís un producto de la lista, su *precio queda bloqueado*. Los productos que cargás a mano se siguen editando como siempre.'
    ]
  },
  {
    id: '2026-12-23-promo-automatica',
    fecha: '2026-12-23',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'La promoción se aplica al elegir el producto',
    detalle: [
      'Al elegir un producto de la lista, si tiene *promoción* se carga el descuento solo y se muestran sus *condiciones*, que también van en el mensaje al cliente.',
      'Si no corresponde (por ejemplo, venta con obra social), poné *0* en el %.'
    ]
  },
  {
    id: '2026-12-23-armador-un-producto',
    fecha: '2026-12-23',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Armador de mensaje: un producto por vez',
    detalle: [
      'El *Armador de mensaje* ahora carga *un producto por vez*: completalo y tocá *Agregar al mensaje*. Para sumar otro, volvé a abrirlo.'
    ]
  },
  {
    id: '2026-12-23-buscador-productos',
    fecha: '2026-12-23',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Buscador de productos en el Carrito',
    detalle: [
      'Al escribir 3 letras o más en *Medicamento / Producto* (Carrito y Armador de mensaje) aparece la lista de productos de Plex con *precio, stock y promociones*. Al elegir uno se completan el nombre y el precio.',
      'Revisá siempre las condiciones de la promoción antes de enviar.'
    ]
  },
  {
    id: '2026-12-23-sucursal-plex',
    fecha: '2026-12-23',
    tipo: 'nuevo',
    para: 'admin',
    titulo: 'Vincular cada sucursal con Plex',
    detalle: [
      'En *Configuración > Administración > Sucursales > Configurar* se puede cargar el *ID de sucursal en Plex* y usar *Probar conexión* para ver a qué sucursal corresponde.'
    ]
  },
  {
    id: '2026-12-23-contador-sin-respuesta',
    fecha: '2026-12-23',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Contador de espera en tus chats',
    detalle: [
      'En *Mis chats*, cada tarjeta con un cliente sin contestar muestra *cuánto tiempo lleva esperando tu respuesta*. El contador desaparece cuando le respondés.',
      'También se corrigió que la tarjeta no se ponía roja en esa pestaña.'
    ]
  },
  {
    id: '2026-12-22-aviso-sin-respuesta',
    fecha: '2026-12-22',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Aviso cuando una consulta tomada queda sin respuesta',
    detalle: [
      'Si una sucursal tomó una consulta y pasan *5 minutos* sin responderle al cliente, la tarjeta se pone de un *rojo muy claro* y *suena el aviso*, que se repite hasta que respondan.',
      'La administración puede cambiar ese tiempo en *Configuración > Ajustes de Chat > Notificaciones*.'
    ]
  },
  {
    id: '2026-12-22-sonido-doble',
    fecha: '2026-12-22',
    tipo: 'correccion',
    para: 'todos',
    titulo: 'El aviso ya no suena dos veces',
    detalle: [
      'Al entrar un mensaje, el CRM a veces avisaba *dos veces* por el mismo chat. Ahora un chat nuevo avisa una sola vez, y cada mensaje del cliente sigue sonando.'
    ]
  },
  {
    id: '2026-12-22-alertas-de-espera',
    fecha: '2026-12-22',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Avisos más fuertes para las consultas en espera',
    detalle: [
      'El sonido de notificación ahora es *más fuerte y largo*.',
      'Si una consulta sigue en *En espera* sin que nadie la tome, a los *5 minutos* su tarjeta se pone *rojiza* y el sonido *se repite cada 5 minutos*.',
      'La administración puede cambiar ese tiempo y el sonido en *Configuración > Ajustes de Chat > Notificaciones*.'
    ]
  },
  {
    id: '2026-12-22-ventas-para-revisar-sin-comprobante',
    fecha: '2026-12-22',
    tipo: 'mejora',
    para: 'admin',
    titulo: 'Ventas para revisar: ya no se pide el comprobante',
    detalle: [
      'Una venta concretada sin el comprobante marcado *ya no aparece como error*. La lista (y la hoja del Excel) solo muestra las que no tienen *subtotal o total*.'
    ]
  },
  {
    id: '2026-12-19-pestana-auditoria',
    fecha: '2026-12-19',
    tipo: 'nuevo',
    para: 'admin',
    titulo: 'Nueva pestaña Auditoría',
    detalle: [
      'En *Configuración* hay una pestaña nueva, *Auditoría*, con las listas para revisar caso por caso: *Detalle de consultas* y *Ventas para revisar* (que antes estaban en Métricas) y una lista nueva, *Mensajes con problemas*.',
      '*Mensajes con problemas* muestra las conversaciones donde el cliente mandó un *PDF bloqueado por seguridad* o algo que el CRM no puede leer (sticker con audio, encuesta, "ver una vez", mensaje editado o pedido de catálogo). Tocá una fila para abrir el chat.',
      '*Métricas y Estadísticas* quedó solo con los números y gráficos, con un único filtro de fechas.'
    ]
  },
  {
    id: '2026-12-18-seguridad-35-vulnerabilidades',
    fecha: '2026-12-18',
    tipo: 'correccion',
    para: 'admin',
    titulo: 'Se solucionaron las 35 vulnerabilidades de seguridad',
    detalle: [
      'Se actualizaron las librerías del sistema y *se solucionaron las 35 vulnerabilidades* de seguridad que estaban detectadas.',
      'No cambia nada en cómo se usa el CRM: es una mejora interna para que el sistema esté más protegido.'
    ]
  },
  {
    id: '2026-12-18-stickers-con-audio',
    fecha: '2026-12-18',
    tipo: 'correccion',
    para: 'todos',
    titulo: 'Stickers con audio y mensajes que no se veían',
    detalle: [
      'WhatsApp sacó *stickers animados con audio* y el CRM no los mostraba. Ahora se reciben y se ven en el chat.',
      'Cuando llega algo que WhatsApp no permite ver (una encuesta, un archivo de "ver una vez" o un mensaje editado), el aviso ahora explica mejor qué puede ser y pide al cliente que lo reenvíe como texto o foto.'
    ]
  },
  {
    id: '2026-12-18-festivo-y-novedades-desplegables',
    fecha: '2026-12-18',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Decoración festiva y Novedades desplegables',
    detalle: [
      'El panel se vistió para las fiestas: *guirnalda con luces* y una tarjeta de saludo, hasta el 5 de enero.',
      'Las tarjetas de *Novedades* ahora se pueden desplegar y plegar: quedan abiertas las que todavía no leíste.'
    ]
  },
  {
    id: '2026-12-17-borrador-por-chat',
    fecha: '2026-12-17',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Borrador por chat y cambio de nombre a "Carrito"',
    detalle: [
      'Lo que escribís en un chat y no enviás *se guarda como borrador* al salir, y se restaura al volver. En la lista de chats aparece *Borrador:* en verde con lo escrito, como en WhatsApp.',
      '*Cotizador / Preparación* ahora se llama *Carrito* y tiene un icono de carrito.'
    ]
  },
  {
    id: '2026-12-16-mejoras-chat-y-paginacion',
    fecha: '2026-12-16',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Sucursal en cada mensaje, paginación y más',
    detalle: [
      'Cada mensaje de sucursal muestra *qué sucursal lo envió*, y el panel lateral cuenta los mensajes por sucursal.',
      'La nota de derivación ahora nombra la *sucursal destino* (ya no dice solo "te pasó el chat").',
      'Las tablas (Directorio, Historial de consultas, Lista de clientes y Detalle de consultas) tienen *paginación* con selector de filas por página, y el paginador queda fijo abajo y centrado. Al volver de un chat se recuerda la página.',
      'El *Carrito* y el *Estado del Pedido* quedan siempre abiertos (sin botón de plegar). Siguen ocultos mientras el bot atiende solo el chat.',
      'Con *Esc* se cierra la conversación abierta y se vuelve a "Selecciona una conversación".',
      'Se quitaron las tarjetas de contadores del panel lateral: los números ya están en las pestañas *En espera* y *Mis chats*.',
      'El icono de la aplicación en la barra de tareas muestra el *contador de mensajes sin leer*.',
      'En *Ventas para revisar* hay un nuevo filtro *Resueltas*.'
    ]
  },
  {
    id: '2026-11-30-recetas-pdf-y-consultas-duplicadas',
    fecha: '2026-11-30',
    tipo: 'correccion',
    para: 'todos',
    titulo: 'Recetas en PDF que se bloqueaban por error',
    detalle: [
      'Algunas recetas en PDF aparecían como *PDF bloqueado por seguridad* sin tener nada peligroso. Se corrigió el análisis: ahora solo se bloquean los PDF que realmente traen acciones peligrosas.',
      'También se corrigió que, si el cliente mandaba varias cosas juntas (receta, audio, ubicación), a veces se le abrían *dos consultas a la vez* y los archivos quedaban repartidos entre ambas. Ahora todo llega a una sola consulta.'
    ]
  },
  {
    id: '2026-11-14-conversion-en-puntos',
    fecha: '2026-11-14',
    tipo: 'mejora',
    para: 'admin',
    titulo: 'La conversión se compara en puntos',
    detalle: [
      'En *Métricas y Estadísticas*, la flecha de *Conversión* ahora muestra la diferencia en puntos contra el período anterior (por ejemplo, de 28,5% a 23,5% se ve *↓ 5 pts*), en vez de un porcentaje que se podía confundir con el valor anterior.',
      'Lo mismo en la columna *Variación* del Excel de métricas.'
    ]
  },
  {
    id: '2026-11-12-exportacion-completa',
    fecha: '2026-11-12',
    tipo: 'mejora',
    para: 'admin',
    titulo: 'Exportación de datos mucho más completa',
    detalle: [
      '*Historial de Chats* ahora es un Excel con dos hojas: *Mensajes* (quién lo mandó, qué sucursal lo envió, tipo de mensaje, archivo con link, si fue marcado como comprobante o receta, estado del envío) y *Consultas* (sucursales que la atendieron, derivaciones, motivo de cierre, venta y calificaciones).',
      '*Métricas y Estadísticas* trae todo lo del panel en varias hojas: Resumen con comparación contra el período anterior, Detalle de consultas, Por sucursal, Por día, Mensajes, Días y horarios y Ventas para revisar.'
    ]
  },
  {
    id: '2026-11-12-saludo-bot',
    fecha: '2026-11-12',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'El bot ahora saluda al cliente',
    detalle: [
      'Cuando un cliente escribe para empezar una consulta, el bot le manda un saludo: *"¡Buenas! 🙌 Gracias por comunicarte con Mi Farma."*',
      'Desde su 3.ª consulta lo saluda como cliente que vuelve: *"¡Qué bueno verte de nuevo, Juan! 👋"* (o sin el nombre si todavía no lo dio).'
    ]
  },
  {
    id: '2026-11-12-saludo-bot-admin',
    fecha: '2026-11-12',
    tipo: 'nuevo',
    para: 'admin',
    titulo: 'Los saludos del bot se editan en Configuración',
    detalle: [
      'En *Configuración > Chat > Mensaje de saludo* podés cambiar los textos, desde qué consulta se usa el saludo de regreso, o apagar el saludo.'
    ]
  },
  {
    id: '2026-11-12-stickers-gifs',
    fecha: '2026-11-12',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Ahora se ven los stickers y los contactos que manda el cliente',
    detalle: [
      'Los *stickers* (también los animados) ahora se ven en el chat. Antes llegaba una burbuja vacía con sólo la hora.',
      'Si el cliente comparte un *contacto*, se ve el nombre y el teléfono.',
      'Si manda algo que WhatsApp no deja ver acá (una encuesta, una foto de "ver una vez"), aparece un aviso para pedirle que lo reenvíe como texto o foto.'
    ]
  },
  {
    id: '2026-11-11-imagen-encima-de-todo',
    fecha: '2026-11-11',
    tipo: 'correccion',
    para: 'todos',
    titulo: 'Las imágenes se abren por encima de todo',
    detalle: [
      'Al abrir una imagen desde *Archivos compartidos*, la imagen quedaba detrás de esa ventana. Ahora se ve siempre adelante.'
    ]
  },
  {
    id: '2026-11-11-marcar-ubicacion',
    fecha: '2026-11-11',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Ahora se puede guardar la ubicación del cliente',
    detalle: [
      'Cuando el cliente manda su ubicación por WhatsApp (o un link de Google Maps), tocá el ícono de etiqueta al lado del mensaje y elegí *"Marcar como ubicación"*.',
      'La ubicación queda guardada en la *Ficha del cliente* con el botón *"Ver en mapa"*. Así, en un próximo pedido con envío, le pueden preguntar si se lo mandan ahí.',
      'Se guarda una sola ubicación por cliente: si marcan otra, reemplaza a la anterior. Con "Quitar marca" se borra de la ficha.'
    ]
  },
  {
    id: '2026-11-11-ventas-para-revisar',
    fecha: '2026-11-11',
    tipo: 'nuevo',
    para: 'admin',
    titulo: 'Nueva sección "Ventas para revisar" en Métricas',
    detalle: [
      'Al final de *Métricas* aparece la lista de consultas marcadas como "Venta concretada" a las que les falta algo. Se filtra por *Sin comprobante* (nadie marcó el comprobante en el chat) o *Sin subtotal o total*.',
      'Tocá una consulta para abrir el chat: marcá la imagen como comprobante o cargá los montos con *Editar* en el bloque Venta. Cuando ya no le falta nada, sale sola de la lista.',
      'Los pedidos del Cotizador anteriores al desglose tienen el total pero no el subtotal, así que también aparecen en "Sin subtotal o total".'
    ]
  },
  {
    id: '2026-11-11-editar-venta-admin',
    fecha: '2026-11-11',
    tipo: 'nuevo',
    para: 'admin',
    titulo: 'Ahora se puede corregir la venta de una consulta',
    detalle: [
      'Al abrir un chat desde *Métricas* o desde el *Directorio de clientes*, en el bloque "Venta" de los datos de la consulta hay un botón *Editar*.',
      'Ahí se cambia el resultado (venta concretada, no concretada u otra razón), el subtotal y el envío. El total se calcula solo. El medio de pago queda el que cargó la sucursal. Sirve para las ventas en las que la sucursal no usó el Cotizador o marcó mal el resultado.',
      'Desde que se guarda, Métricas y el Excel usan esos datos en lugar de lo que se cargó en el Cotizador. En la tabla, el monto aparece con la marca *(editada)*.'
    ]
  },
  {
    id: '2026-11-11-config-bot-sin-menu',
    fecha: '2026-11-11',
    tipo: 'mejora',
    para: 'admin',
    titulo: 'Se quitaron ajustes del bot que ya no se usan',
    detalle: [
      'Como el bot ya no tiene menú, en *Configuración → Chat* se quitaron "Mensaje de bienvenida del bot", "Saludo para clientes frecuentes" y "Palabra clave del bot".',
      'En *Métricas* se quitó "Resueltas por el bot" (el bot ya no resuelve consultas solo). En "Mensajes del bot por tipo", los mensajes del menú y de la ubicación se muestran juntos en "Menú y ubicación (bot anterior)". En "Cómo se cerraron las consultas" ya no aparece "Sin dato (anteriores)". En la comparativa por sucursal, la fila "Sin sucursal" ahora se llama "Sin tomar (nadie la atendió)".',
      'La "Demora hasta la primera respuesta" ahora cuenta desde el primer mensaje del cliente (antes, desde que terminaba con el menú), así que puede verse más alta que antes.',
      'Revisen el "cierre por falta de respuesta" en "Tiempo de inactividad para cerrar un chat": las consultas que entran fuera de horario quedan en espera y se cierran solas si nadie responde en ese tiempo.'
    ]
  },
  {
    id: '2026-11-11-sin-menu-directo-a-espera',
    fecha: '2026-11-11',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'El bot ya no muestra el menú ni pide la ubicación',
    detalle: [
      'Cuando el cliente escribe, su consulta pasa directo a *"En espera"*. El bot no le contesta nada, así que el primer mensaje que recibe es el de ustedes: salúdenlo al tomar la consulta.',
      'Si es la primera vez que escribe, la consulta también aparece en "En espera" desde el primer mensaje, y mientras tanto el bot le pide el nombre. Si la toman antes de que lo dé, el bot deja de pedírselo.',
      'Ya no está la pestaña *"BOT"*: en el panel quedan solo "En espera" y "Mis chats".',
      'Ya no aparecen las *sucursales recomendadas*: todas las sucursales ven las mismas consultas. Tómenlas y, si la consulta es para otra sucursal, derívenla.',
      'Si escriben fuera de horario, el bot les avisa el horario y la consulta queda igual en "En espera", para que la vea la primera sucursal que abra.'
    ]
  },
  {
    id: '2026-10-26-menu-espera-15s',
    fecha: '2026-10-26',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'El menú del bot sale 15 segundos después del primer mensaje',
    detalle: [
      'Cuando un cliente ya registrado empieza una consulta nueva, el bot espera 15 segundos antes de mandar el saludo con los botones.',
      'Así, si el cliente manda "Hola" y enseguida escribe lo que necesita, ese mensaje no se toma como un error ni le llega el aviso de "tocá uno de estos botones". Lo que escriba queda en el chat.',
      'Si una sucursal toma el chat durante esos segundos, el bot no manda el menú.'
    ]
  },
  {
    id: '2026-10-26-aviso-tomo-consulta-y-hora',
    fecha: '2026-10-26',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Avisos azules con fecha y hora, y aviso de "tomó la consulta"',
    detalle: [
      'Los avisos azules del chat (cuando una sucursal te pasa un chat o lo devuelve a espera) ahora muestran debajo la fecha y la hora en que pasó.',
      'Cuando una sucursal toma una consulta aparece un aviso nuevo: *"Sucursal ... tomó la consulta"*. Igual que los otros, solo lo ven las sucursales y el admin, nunca el cliente.'
    ]
  },
  {
    id: '2026-10-26-ubicacion-mas-corto',
    fecha: '2026-10-26',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Mensaje para pedir la ubicación más corto',
    detalle: [
      'Cuando el cliente elige *Hablar con un asesor*, el bot ahora empieza directo con lo que tiene que hacer: "📍 *Mandanos tu ubicación* y te pasamos con la farmacia más cercana:" y los 3 pasos.',
      'El mensaje de "te estamos derivando con un asesor humano" también quedó más corto: sin la lista de ejemplos, solo pide que cuenten todo lo que necesitan mientras esperan.',
      'Además ya no agrega al final "¿No te funciona? También podés pegar acá el link de tu ubicación de Google Maps", para que el mensaje sea más corto y el cliente lo lea. Si el cliente igual manda un link de Google Maps, sigue funcionando.'
    ]
  },
  {
    id: '2026-10-26-datos-consulta-directorio',
    fecha: '2026-10-26',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Datos de la consulta al abrir un chat del Directorio',
    detalle: [
      'Cuando abrís un chat desde el *Directorio de Clientes*, en la columna del costado aparece arriba *Datos de la consulta*: inicio, demora en responder, duración, cantidad de mensajes, sucursales que la atendieron, calificaciones y la venta (resultado, subtotal, envío, total y medio de pago).',
      'Son los mismos datos que se ven al abrir un chat desde Métricas.'
    ]
  },
  {
    id: '2026-10-26-directorio-volver-donde-estabas',
    fecha: '2026-10-26',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Al salir de un chat del Directorio, volvés a donde estabas',
    detalle: [
      'Si abriste un chat desde el *Historial de Consultas*, al tocar la flecha ← (o al eliminarlo) volvés al Historial de Consultas, con las mismas fechas y filtros.',
      'Si lo abriste desde la ficha de un cliente (*Lista de Clientes*), volvés a esa ficha.',
      'Y quedás en la misma parte de la lista donde estabas: no hace falta volver a bajar.'
    ]
  },
  {
    id: '2026-10-26-calificaciones-por-sucursal',
    fecha: '2026-10-26',
    tipo: 'nuevo',
    para: 'admin',
    titulo: 'Quiénes calificaron a cada sucursal',
    detalle: [
      'En *Satisfacción por sucursal* (Métricas), tocá una sucursal para ver en pantalla completa a los clientes que la calificaron: fecha y hora, nombre, número, demora y estrellas. Arriba elegís si mirás la puntuación de atención o de producto, qué estrellas, las fechas y el orden (por fecha o por estrellas).',
      'El *Ver* de cada barra de Satisfacción con la atención y con el producto abre esa misma pantalla, con todas las sucursales y solo esas estrellas.',
      'Al tocar una consulta (en esta lista o en cualquier "Ver" de Métricas) se abre el chat completo con una columna al costado: inicio, demora, duración, sucursales que la atendieron, calificaciones, resultado de la venta, subtotal, envío, total y medio de pago.'
    ]
  },
  {
    id: '2026-10-26-resultado-total-ventas-montos',
    fecha: '2026-10-26',
    tipo: 'mejora',
    para: 'admin',
    titulo: 'Métricas: total de resultados y montos de las ventas',
    detalle: [
      '*Resultado de las consultas* muestra el total (concretadas + no concretadas + otra razón).',
      'Al tocar *Ver* en las ventas concretadas, la lista muestra subtotal, envío y total, sin las duraciones ni la cantidad de mensajes.'
    ]
  },
  {
    id: '2026-10-26-eliminar-vuelve-ficha',
    fecha: '2026-10-26',
    tipo: 'correccion',
    para: 'admin',
    titulo: 'Al eliminar una consulta, volvés a la ficha del cliente',
    detalle: [
      'Si abrís una consulta desde la ficha de un cliente (Directorio) y la eliminás, ahora volvés a esa ficha en vez de quedar en una pantalla vacía.',
      'La ficha de un cliente siempre muestra todas sus consultas, aunque el Historial de Consultas esté filtrado por fecha.'
    ]
  },
  {
    id: '2026-10-26-directorio-hoy',
    fecha: '2026-10-26',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'El Historial de Consultas carga más rápido',
    detalle: [
      'En el *Directorio de Clientes*, el Historial de Consultas ahora muestra por defecto solo las consultas de hoy. Para ver otros días, cambiá las fechas de arriba.',
      'Arriba de cada lista se ve cuántas consultas o clientes hay.'
    ]
  },
  {
    id: '2026-10-26-metricas-unificadas',
    fecha: '2026-10-26',
    tipo: 'mejora',
    para: 'admin',
    titulo: 'Métricas: todo en un solo panel',
    detalle: [
      'El resultado de las consultas, lo resuelto por el bot, la satisfacción (general y por sucursal) y el filtro de PDFs ahora están dentro del Panel general, con el mismo estilo y el mismo filtro de fechas. Ya no hay que desplegar nada.',
      'El Detalle de consultas sigue arriba de todo, y los botones "Ver" siguen abriendo los chats de cada barra.'
    ]
  },
  {
    id: '2026-10-22-panel-estadisticas',
    fecha: '2026-10-22',
    tipo: 'nuevo',
    para: 'admin',
    titulo: 'Panel general en Métricas y Estadísticas',
    detalle: [
      'Arriba de todo en *Métricas y Estadísticas*: consultas, clientes, pedidos, monto vendido, ticket promedio, mensajes enviados y conversión, con flechas que comparan contra el período anterior.',
      'Gráficos de mensajes (bot y sucursales), ventas y consultas por día, horarios y días con más consultas, envíos gratis, clientes nuevos y que vuelven, cómo se cerraron las consultas y una comparativa por sucursal que se puede exportar a Excel.',
      'No incluye el número de prueba.'
    ]
  },
  {
    id: '2026-10-22-aviso-pedido-no-guardado',
    fecha: '2026-10-22',
    tipo: 'correccion',
    para: 'todos',
    titulo: 'Aviso si un pedido no se pudo guardar',
    detalle: [
      'Al marcar *Pago confirmado*, si el pedido no se pudo guardar, ahora aparece un aviso y el Cotizador no se borra. Si te pasa, no borres los productos y avisale a Sistemas.'
    ]
  },
  {
    id: '2026-10-22-metricas-datos',
    fecha: '2026-10-22',
    tipo: 'mejora',
    para: 'admin',
    titulo: 'Métricas: empezamos a guardar más datos',
    detalle: [
      'Desde ahora se registra cada mensaje enviado (aunque después se elimine el chat), el tipo de cada mensaje del bot, el motivo de cierre de cada consulta y si el envío de cada pedido fue gratis.',
      'Al eliminar un chat se borran también sus pedidos y cotizaciones, para que las compras de prueba no sumen en Métricas.',
      'Con estos datos se van a armar las nuevas secciones de Métricas y Estadísticas.'
    ]
  },
  {
    id: '2026-10-19-sin-autocompletar',
    fecha: '2026-10-19',
    tipo: 'correccion',
    para: 'todos',
    titulo: 'El navegador ya no tapa los campos del armador y del cotizador',
    detalle: [
      'Al escribir un producto ya no aparece la ventanita de "Información guardada" del navegador encima de los campos.'
    ]
  },
  {
    id: '2026-10-19-cuadro-texto-crece',
    fecha: '2026-10-19',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'El cuadro para escribir crece con el mensaje',
    detalle: [
      'Como en WhatsApp: a medida que escribís, el cuadro se agranda línea por línea hasta 12 líneas. Recién ahí aparece la barra para desplazarte. Así ves el mensaje completo antes de enviarlo.'
    ]
  },
  {
    id: '2026-10-19-armador-mensaje',
    fecha: '2026-10-19',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Armador de mensaje: productos ordenados en un solo mensaje',
    detalle: [
      'Al lado del clip 📎 hay un botón nuevo con una bolsa 🛍️. Ahí cargás productos con precio, cantidad y % de descuento, y con *Agregar al mensaje* se suman ordenados al final de lo que estás escribiendo.',
      'Sirve para pasarle al cliente varias opciones o presentaciones juntas. No muestra envío ni total, y no reemplaza al cotizador.',
      'Es opcional. La lista queda guardada en ese chat por si la tenés que volver a mandar.'
    ]
  },
  {
    id: '2026-10-19-ubicacion-sin-menu',
    fecha: '2026-10-19',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'El bot ayuda mejor a quien no usa los botones',
    detalle: [
      'Si el cliente escribe dos veces en vez de tocar un botón, el bot ya no le dice "¡Perfecto!": le contesta "¡No hay problema! 😊 Te paso directo con nuestra farmacia más cercana a vos para que te atienda una persona" y le pide la ubicación.'
    ]
  },
  {
    id: '2026-10-19-buzon-novedades',
    fecha: '2026-10-19',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Buzón de novedades',
    detalle: [
      'Este buzón. Acá vas a ver cada cosa nueva, mejorada o corregida del CRM, con su fecha.',
      'Cuando haya novedades sin leer, el ícono del buzón 📫 de arriba muestra un número rojo.'
    ]
  },
  {
    id: '2026-10-19-menu-botones',
    fecha: '2026-10-19',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'El menú del bot ahora tiene botones',
    detalle: [
      'El cliente ya no tiene que escribir un número: toca *Hablar con un asesor*, *Horarios y locales* o *Cambiar mi nombre*.',
      'Si escribe en vez de tocar, el bot le recuerda que toque un botón. Si vuelve a escribir, le pide la ubicación para pasarlo con una farmacia.',
      'En el chat del panel vas a ver los botones debajo del mensaje del bot, y lo que tocó el cliente aparece como su mensaje.',
      'Cada botón sirve una sola vez: si el cliente toca uno viejo, queda en el chat pero el bot no responde.'
    ]
  },
  {
    id: '2026-10-19-casilla-encuesta',
    fecha: '2026-10-19',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Elegí si el cliente califica la atención',
    detalle: [
      'Al *Finalizar Consulta* hay una casilla nueva: *Pedirle al cliente que califique la atención*.',
      'Marcada (viene así siempre): el cliente recibe el mensaje de cierre y la encuesta. Desmarcada: la consulta se cierra sin mandarle nada.',
      'Desmarcala cuando la encuesta no tenga sentido, por ejemplo si el cliente solo escribió "gracias" o fue un mensaje equivocado.'
    ]
  },
  {
    id: '2026-10-19-encuesta-lista',
    fecha: '2026-10-19',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'La encuesta se responde con una lista',
    detalle: [
      'El cliente toca *Calificar* y elige de *5️⃣ Muy satisfecho* a *1️⃣ Muy insatisfecho*. Si escribe el número, también vale.'
    ]
  },
  {
    id: '2026-10-19-cierre-sin-respuesta',
    fecha: '2026-10-19',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Si no le respondés al cliente, la consulta se cierra sola',
    detalle: [
      'Cuando un cliente está esperando una respuesta de la farmacia y nadie le contesta, la consulta se cierra sola a las *12 horas* de su último mensaje.',
      'Si la consulta ya la había tomado una sucursal, al cliente se le pide que califique la atención.',
      'El reloj del chat se pone *en rojo* y muestra cuánto falta. ¡Respondé antes de que llegue a cero!',
      'Si solo habló con el bot, o nadie tomó la consulta, se cierra sin mandarle mensajes.'
    ]
  },
  {
    id: '2026-10-19-seguis-ahi',
    fecha: '2026-10-19',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'El aviso "¿Seguís necesitando ayuda?" es más claro',
    detalle: [
      'Se manda solo cuando le respondiste al cliente y él no contesta. Ahora le explica que, si ya terminó, no responda nada (ni "no" ni "nada"), así la consulta se cierra sola.'
    ]
  },
  {
    id: '2026-10-19-cambiar-nombre',
    fecha: '2026-10-19',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'El cliente cambia su nombre más fácil',
    detalle: [
      'La opción del menú ahora se llama *Cambiar mi nombre*: le muestra su nombre actual y le pide el nuevo directamente.'
    ]
  },
  {
    id: '2026-10-19-correccion-botones',
    fecha: '2026-10-19',
    tipo: 'correccion',
    para: 'todos',
    titulo: 'Botones viejos ya no causan respuestas equivocadas',
    detalle: [
      'Tocar un botón de un mensaje viejo ya no se guarda como una calificación ni hace que el bot responda algo que no corresponde.'
    ]
  },
  {
    id: '2026-10-19-numero-prueba',
    fecha: '2026-10-19',
    tipo: 'nuevo',
    para: 'admin',
    titulo: 'Número de prueba',
    detalle: [
      'En *Configuración → Ajustes de Chat* podés cargar un número con sus propios tiempos de cierre (por ejemplo, 2 minutos), para probar el bot sin afectar a los clientes reales.',
      'Los tiempos de cierre ahora se configuran en horas, minutos y segundos.'
    ]
  },
  {
    id: '2026-10-18-mensajes-bot',
    fecha: '2026-10-18',
    tipo: 'mejora',
    para: 'todos',
    titulo: 'Mensajes del bot más claros',
    detalle: [
      'El pedido de ubicación explica paso a paso cómo mandarla: clip 📎 → Ubicación → Enviar tu ubicación actual.',
      'Al pasar al cliente con un asesor, el bot le pide que vaya escribiendo *todo* lo que necesita mientras espera. Así, cuando abrís el chat, ya tenés la consulta completa.',
      'A los clientes nuevos el bot les pide nombre y apellido con un ejemplo, y espera 40 segundos antes de preguntar, para no cortarles lo que están escribiendo.'
    ]
  },
  {
    id: '2026-10-14-responder-citando',
    fecha: '2026-10-14',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Responder a un mensaje puntual',
    detalle: [
      'Pasá el mouse por un mensaje y tocá la flechita ↩ para responderlo citado, como en WhatsApp.',
      'Cuando el cliente responde citando un mensaje, en el panel ves la cita arriba. Tocándola, el chat salta al mensaje original.'
    ]
  },
  {
    id: '2026-10-14-ctrl-enter',
    fecha: '2026-10-14',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Ctrl + Enter para enviar, y mensajes agrupados',
    detalle: [
      '*Enter* ahora hace un salto de línea; para enviar usá *Ctrl + Enter* o el botón de enviar.',
      'Lo que enviás espera unos segundos en una burbuja punteada (podés *Editar* o *Enviar ya*). Si escribís algo más en ese tiempo, sale todo junto en un solo mensaje.',
      'Cada mensaje que se le manda al cliente tiene costo: escribí la respuesta completa en un solo mensaje en vez de varios cortos.'
    ]
  },
  {
    id: '2026-10-14-contador-mensajes',
    fecha: '2026-10-14',
    tipo: 'nuevo',
    para: 'todos',
    titulo: 'Contador de mensajes en cada chat',
    detalle: [
      'Arriba del chat, el contador verde muestra cuántos mensajes le mandó el bot 🤖 y cuántos la sucursal 🏪 en esa consulta.'
    ]
  },
  {
    id: '2026-10-14-metricas-mensajes',
    fecha: '2026-10-14',
    tipo: 'nuevo',
    para: 'admin',
    titulo: 'Mensajes del bot y de la sucursal en Métricas',
    detalle: [
      'En *Métricas → Detalle de consultas* (y en el Excel) hay dos columnas nuevas: *Msjs Bot* y *Msjs Sucursal*.'
    ]
  }
];
