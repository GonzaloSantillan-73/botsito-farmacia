import React from 'react';

// Decoración de fiestas: activa del 10 de diciembre al 5 de enero (inclusive,
// sin importar el año). Se calcula con la fecha local del navegador.
export function esTemporadaFestiva(fecha = new Date()) {
  const m = fecha.getMonth(); // 0 = enero
  const d = fecha.getDate();
  return (m === 11 && d >= 10) || (m === 0 && d <= 5);
}

// Saludo según el día: Navidad (24 y 25/12), Año Nuevo (31/12 y 1/1), resto "Felices fiestas".
export function saludoFestivo(fecha = new Date()) {
  const m = fecha.getMonth();
  const d = fecha.getDate();
  if (m === 11 && (d === 24 || d === 25)) return { texto: 'Feliz Navidad', arbol: '🎄' };
  if ((m === 11 && d === 31) || (m === 0 && d === 1)) return { texto: 'Feliz Año Nuevo', arbol: '🎄' };
  return { texto: 'Felices fiestas', arbol: '🎄' };
}

const COLORES = ['#f43f5e', '#facc15', '#22c55e'];

// Guirnalda de luces: cable ondulado con foquitos rojo / amarillo / verde.
export function GuirnaldaFestiva() {
  const paso = 32; // ancho de cada tramo
  const foquitos = Array.from({ length: 12 }, (_, i) => i);
  return (
    <svg
      aria-hidden="true"
      className="block w-full h-4 pointer-events-none select-none"
      viewBox={`0 0 ${paso * 12} 16`}
      preserveAspectRatio="none"
    >
      <path
        d={`M0 3 ${foquitos.map((i) => `Q${i * paso + paso / 2} 15 ${(i + 1) * paso} 3`).join(' ')}`}
        fill="none"
        stroke="#334155"
        strokeWidth="1.5"
      />
      {foquitos.map((i) => (
        <circle
          key={i}
          cx={i * paso + paso / 2}
          cy={9.5}
          r={3.2}
          fill={COLORES[i % COLORES.length]}
          className="festivo-foco"
          style={{ animationDelay: `${(i % 3) * 0.5}s` }}
        />
      ))}
    </svg>
  );
}

// Mensaje abajo a la derecha del área vacía ("Selecciona una conversación").
export function SaludoFestivo() {
  const { texto, arbol } = saludoFestivo();
  return (
    <div className="absolute bottom-4 right-5 flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400 select-none pointer-events-none">
      <span className="text-xl">{arbol}</span>
      <span>{texto}</span>
      <span className="text-xl">{arbol}</span>
    </div>
  );
}
