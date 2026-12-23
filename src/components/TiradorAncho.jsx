import React, { useState } from 'react';

// Borde arrastrable para cambiar el ancho de un panel pegado a la derecha (sólo
// escritorio; en el celular el panel ocupa toda la pantalla). Sin nada elegido
// el panel conserva su ancho automático; lo elegido se recuerda en el navegador
// y con doble clic se vuelve al automático.

const MINIMO = 280;
const PASO_TECLADO = 24;

const acotar = (px) => Math.round(Math.min(Math.max(px, MINIMO), Math.max(MINIMO, window.innerWidth / 2)));

export function useAnchoPanel(clave) {
  const [ancho, setAncho] = useState(() => Number(localStorage.getItem(clave)) || null);

  const guardar = (px) => {
    const nuevo = px === null ? null : acotar(px);
    setAncho(nuevo);
    if (nuevo === null) localStorage.removeItem(clave);
    else localStorage.setItem(clave, String(nuevo));
  };

  return [ancho, guardar];
}

export default function TiradorAncho({ onCambiar }) {
  const [arrastrando, setArrastrando] = useState(false);
  // El ancho se mide desde el borde derecho del panel hasta el cursor.
  const anchoHasta = (e) => e.currentTarget.parentElement.getBoundingClientRect().right - e.clientX;

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Cambiar el ancho del panel"
      tabIndex={0}
      title="Arrastrá para cambiar el ancho (doble clic: automático)"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault(); // que al arrastrar no se seleccione texto
        e.currentTarget.setPointerCapture(e.pointerId);
        setArrastrando(true);
      }}
      onPointerMove={(e) => { if (arrastrando) onCambiar(anchoHasta(e)); }}
      onLostPointerCapture={() => setArrastrando(false)}
      onDoubleClick={() => onCambiar(null)}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const actual = e.currentTarget.parentElement.getBoundingClientRect().width;
        onCambiar(actual + (e.key === 'ArrowLeft' ? PASO_TECLADO : -PASO_TECLADO));
      }}
      className={`hidden md:block absolute inset-y-0 left-0 w-1.5 z-20 cursor-col-resize touch-none transition-colors hover:bg-teal-400/60 focus-visible:bg-teal-400/60 focus:outline-none ${arrastrando ? 'bg-teal-500/70' : ''}`}
    />
  );
}
