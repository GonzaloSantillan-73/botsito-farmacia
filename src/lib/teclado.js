import { useEffect, useRef } from 'react';

// Pila de "capas" abiertas (ventanas, menús, chat, ficha): Esc cierra siempre
// la de arriba de todo. El manejo central del teclado está en
// components/AtajosTeclado.jsx.
const capas = [];
let orden = 0;

// Gana la de mayor nivel; a igual nivel, la última que se abrió.
const primera = (lista) => lista.reduce(
  (arriba, c) => (!arriba || c.nivel > arriba.nivel || (c.nivel === arriba.nivel && c.orden > arriba.orden) ? c : arriba),
  null
);

export const capaSuperior = () => primera(capas);
export const ventanaSuperior = () => primera(capas.filter(c => c.modal));

// activo: si la capa está abierta. cerrar: qué hace Esc.
// - modal: es una ventana que tapa el panel (bloquea los atajos).
// - flechas: las flechas recorren sus botones (diálogos cortos).
// - nivel: 0 pantalla (chat, directorio), 1 ficha, 2 algo abierto dentro del
//   chat, 3 ventanas.
export function useCapaEsc(activo, cerrar, { modal = true, flechas = false, nivel = modal ? 3 : 2 } = {}) {
  const cerrarRef = useRef(cerrar);
  cerrarRef.current = cerrar;
  useEffect(() => {
    if (!activo) return undefined;
    const capa = { modal, flechas, nivel, orden: ++orden, cerrar: () => cerrarRef.current?.() };
    capas.push(capa);
    // Que lo que se teclee con la ventana abierta no caiga en el mensaje de atrás.
    if (modal && document.activeElement?.dataset?.atajo === 'mensaje') document.activeElement.blur();
    return () => { capas.splice(capas.indexOf(capa), 1); };
  }, [activo, modal, flechas, nivel]);
}

export const ABRIR_AYUDA_EVENT = 'crm:ayuda-teclado';
export const abrirAyudaTeclado = () => window.dispatchEvent(new Event(ABRIR_AYUDA_EVENT));
