import React from 'react';

// Decoración de fiestas: activa del 10 de diciembre al 5 de enero (inclusive,
// sin importar el año). Se calcula con la fecha local del navegador.
// Interruptor manual: ponelo en true para volver a activar la decoración.
const DECORACION_ACTIVA = false;

export function esTemporadaFestiva(fecha = new Date()) {
  if (!DECORACION_ACTIVA) return false;
  const m = fecha.getMonth(); // 0 = enero
  const d = fecha.getDate();
  return (m === 11 && d >= 10) || (m === 0 && d <= 5);
}

// Saludo según el día: Navidad (24 y 25/12), Año Nuevo (31/12 y 1/1), resto "Felices Fiestas".
export function saludoFestivo(fecha = new Date()) {
  const m = fecha.getMonth();
  const d = fecha.getDate();
  if (m === 11 && (d === 24 || d === 25)) return { texto: 'Feliz Navidad' };
  if ((m === 11 && d === 31) || (m === 0 && d === 1)) return { texto: 'Feliz Año Nuevo' };
  return { texto: 'Felices Fiestas' };
}

// Guirnalda de luces: cable en arcos, con 3 foquitos (rojo, amarillo, verde) por arco.
// Es un patrón que se repite, así que ocupa todo el ancho sin deformarse.
export function GuirnaldaFestiva() {
  return (
    <svg aria-hidden="true" className="block w-full h-5 pointer-events-none select-none">
      <defs>
        <pattern id="festivo-arco" width="64" height="20" patternUnits="userSpaceOnUse">
          <path d="M0 3 Q32 16 64 3" fill="none" stroke="#334155" strokeWidth="1.5" />
          <circle cx="16" cy="10" r="3.2" fill="#f43f5e" className="festivo-foco" />
          <circle cx="32" cy="12" r="3.2" fill="#facc15" className="festivo-foco" style={{ animationDelay: '0.5s' }} />
          <circle cx="48" cy="10" r="3.2" fill="#22c55e" className="festivo-foco" style={{ animationDelay: '1s' }} />
        </pattern>
      </defs>
      <rect width="100%" height="20" fill="url(#festivo-arco)" />
    </svg>
  );
}

function Arbolito() {
  return (
    <svg viewBox="0 0 48 56" className="w-12 h-14 shrink-0" aria-hidden="true">
      <polygon points="24,1 26,7 32,7 27,11 29,17 24,13.5 19,17 21,11 16,7 22,7" fill="#facc15" />
      <polygon points="24,8 36,24 12,24" fill="#2f7d3b" />
      <polygon points="24,16 40,36 8,36" fill="#2a6f35" />
      <polygon points="24,26 44,49 4,49" fill="#256330" />
      <rect x="20" y="49" width="8" height="7" fill="#7c4a21" />
      <circle cx="22" cy="22" r="1.8" fill="#f43f5e" />
      <circle cx="30" cy="30" r="1.8" fill="#facc15" />
      <circle cx="17" cy="34" r="1.8" fill="#f43f5e" />
      <circle cx="28" cy="42" r="1.8" fill="#38bdf8" />
      <circle cx="14" cy="44" r="1.8" fill="#38bdf8" />
      <circle cx="36" cy="44" r="1.8" fill="#facc15" />
    </svg>
  );
}

// Tarjeta abajo a la derecha del área vacía ("Selecciona una conversación").
export function SaludoFestivo() {
  const { texto } = saludoFestivo();
  return (
    <div className="absolute bottom-5 right-5 flex items-center gap-3 rounded-2xl bg-white dark:bg-gray-800 shadow-lg px-5 py-3 select-none pointer-events-none">
      <Arbolito />
      <div className="leading-tight text-left">
        <p className="text-lg font-bold text-rose-600">¡{texto}!</p>
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Te desea el equipo de Mi Farma</p>
      </div>
    </div>
  );
}
