import React from 'react';

// Iconos propios del panel (no usar emojis): trazo simple, del color del texto.
const Icono = ({ children, className = '' }) => (
  <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`inline-block shrink-0 align-[-0.125em] ${className}`}>
    {children}
  </svg>
);

// Alcanza: tilde.
export const IconoAlcanza = (props) => <Icono {...props}><path d="M3 8.5 6.5 12 13 4.5" /></Icono>;
// Alcanza en parte: círculo lleno a la mitad.
export const IconoParte = (props) => <Icono {...props}><circle cx="8" cy="8" r="5.5" /><path d="M8 2.5a5.5 5.5 0 0 0 0 11z" fill="currentColor" /></Icono>;
// No hay: cruz.
export const IconoNada = (props) => <Icono {...props}><path d="m4 4 8 8M12 4l-8 8" /></Icono>;
// Comprobante: ticket con el borde de abajo cortado.
export const IconoComprobante = (props) => <Icono {...props}><path d="M4 2.5h8v11l-2-1.3-2 1.3-2-1.3-2 1.3zM6.5 6h3M6.5 8.5h3" /></Icono>;
// Receta: hoja con una cruz.
export const IconoReceta = (props) => <Icono {...props}><path d="M3.5 2.5h9v11h-9zM8 5.5v5M5.5 8h5" /></Icono>;
// Ubicación: punto en el mapa.
export const IconoUbicacion = (props) => <Icono {...props}><path d="M8 14s4.5-4.2 4.5-7.5a4.5 4.5 0 0 0-9 0C3.500 9.800 8 14 8 14z" /><circle cx="8" cy="6.500" r="1" /></Icono>;
