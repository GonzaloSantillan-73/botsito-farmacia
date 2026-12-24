import React from 'react';
import { Hand, Undo2, Send, TimerReset, Info } from 'lucide-react';

// Ícono y color según qué pasó (textos de server/services/internalNotes.js).
const TIPOS = [
  { patron: /^Devuelto a espera automáticamente/, Icono: TimerReset, color: 'text-rose-600 dark:text-rose-400' },
  { patron: /devolvió este chat/, Icono: Undo2, color: 'text-amber-600 dark:text-amber-400' },
  { patron: /le pasó el chat/, Icono: Send, color: 'text-violet-600 dark:text-violet-400' },
  { patron: /tomó la consulta$/, Icono: Hand, color: 'text-teal-600 dark:text-teal-400' }
];

// Nota interna del timeline (sender_type 'system': derivación, devolución a
// la cola o "tomó la consulta"). Sólo la ven las sucursales y el admin en el
// CRM, nunca se le manda al cliente, así que no usa MessageBubble: es un
// renglón discreto para no competir con los mensajes de la conversación.
export default function NotaInterna({ msg }) {
  const fecha = msg.created_at ? new Date(msg.created_at) : null;
  const { Icono, color } = TIPOS.find(t => t.patron.test(msg.message_text || '')) || { Icono: Info, color: 'text-gray-500 dark:text-gray-400' };
  return (
    <div className="flex justify-center w-full">
      <div className="inline-flex items-start gap-2 max-w-[90%] px-3 py-1.5 rounded-lg bg-white/80 dark:bg-gray-800/80 shadow-sm text-xs text-gray-600 dark:text-gray-300">
        <Icono size={14} className={`shrink-0 mt-px ${color}`} />
        <span>
          {msg.message_text}
          {fecha && (
            <span className="ml-2 text-[10px] text-gray-400 dark:text-gray-500 tabular-nums whitespace-nowrap">
              {fecha.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })} · {fecha.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </span>
      </div>
    </div>
  );
}
