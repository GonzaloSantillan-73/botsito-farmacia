import React from 'react';
import { Megaphone } from 'lucide-react';

// Marca de las consultas que llegaron tocando un anuncio de Facebook o
// Instagram (conversations.anuncio, ver server/services/anuncios.js).
export default function MarcaAnuncio({ anuncio, className = '' }) {
  if (!anuncio) return null;
  return (
    <span
      title={`Llegó por un anuncio${anuncio.titulo ? `: ${anuncio.titulo}` : ''}`}
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap bg-fuchsia-100 dark:bg-fuchsia-950 text-fuchsia-800 dark:text-fuchsia-300 ${className}`}
    >
      <Megaphone size={10} className="shrink-0" /> Anuncio
    </span>
  );
}
