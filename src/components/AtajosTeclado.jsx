import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Keyboard, X } from 'lucide-react';
import { capaSuperior, ventanaSuperior, useCapaEsc, ABRIR_AYUDA_EVENT } from '../lib/teclado';

// Atajos Alt + tecla. Cada uno "aprieta" el botón marcado con ese data-atajo,
// así respeta lo mismo que el botón: si no está en pantalla (por permisos o
// porque el chat no lo admite) o está deshabilitado, la tecla no hace nada.
// Se evitan las combinaciones que ya usa el navegador (Alt+D, E, F, flechas
// izquierda/derecha) y las teclas F salvo F2.
const ATAJOS_ALT = {
  Digit1: 'tab-atendiendo',
  Digit2: 'tab-derivados',
  KeyC: 'directorio',
  KeyN: 'novedades',
  KeyO: 'configuracion',
  KeyM: 'mensaje',
  KeyB: 'carrito',
  KeyP: 'respuestas',
  KeyK: 'armador',
  KeyA: 'adjuntar',
  KeyG: 'galeria',
  KeyL: 'historial',
  KeyJ: 'pedidos',
  KeyW: 'ver-todo',
  KeyY: 'tomar',
  KeyU: 'derivar',
  KeyX: 'finalizar'
};

const AYUDA = [
  {
    titulo: 'Moverse',
    filas: [
      [['↑', '↓'], 'Recorrer la lista de chats o del directorio'],
      [['Enter'], 'Abrir lo que está marcado'],
      [['Esc'], 'Cerrar la ventana, el menú o el chat abierto'],
      [['←', '→'], 'Cambiar entre "En espera" y "Mis chats"'],
      [['Alt + ↑', 'Alt + ↓'], 'Pasar al chat anterior o siguiente (también mientras escribís)'],
      [['RePág', 'AvPág'], 'Subir o bajar en los mensajes'],
      [['Inicio', 'Fin'], 'Ir al primer o al último mensaje (fuera del cuadro de texto)'],
      [['Tab', 'Shift + Tab'], 'Saltar entre botones y campos']
    ]
  },
  {
    titulo: 'Secciones',
    filas: [
      [['Alt + 1'], 'En espera'],
      [['Alt + 2'], 'Mis chats / Global'],
      [['Alt + C'], 'Directorio de clientes'],
      [['Alt + N'], 'Novedades'],
      [['Alt + O'], 'Configuración'],
      [['F2'], 'Mostrar u ocultar esta ayuda']
    ]
  },
  {
    titulo: 'Escribir',
    filas: [
      [['Alt + M'], 'Ir al cuadro de mensaje'],
      [['Ctrl + Enter'], 'Enviar'],
      [['Enter'], 'Nueva línea'],
      [['/', 'Alt + P'], 'Respuestas rápidas (↑ ↓ para elegir, Enter para insertar)'],
      [['Alt + K'], 'Armador de mensaje (agregar un producto)'],
      [['Alt + A'], 'Adjuntar un archivo']
    ]
  },
  {
    titulo: 'Con un chat abierto',
    filas: [
      [['Alt + B'], 'Ir al Carrito a buscar un producto'],
      [['Alt + Y'], 'Tomar la consulta'],
      [['Alt + U'], 'Derivar o devolver a la espera'],
      [['Alt + X'], 'Finalizar la consulta'],
      [['Alt + W'], 'Ver todo el chat'],
      [['Alt + G'], 'Archivos y enlaces compartidos'],
      [['Alt + L'], 'Historial de consultas del cliente'],
      [['Alt + J'], 'Historial de pedidos del cliente']
    ]
  },
  {
    titulo: 'Imagen ampliada',
    filas: [
      [['+', '−'], 'Acercar y alejar'],
      [['R'], 'Rotar'],
      [['↑', '↓', '←', '→'], 'Mover la imagen']
    ]
  }
];

const visible = (el) => el.getClientRects().length > 0;
const todos = (selector, raiz = document) => [...raiz.querySelectorAll(selector)].filter(visible);
const porAtajo = (nombre) => todos(`[data-atajo="${nombre}"]`).find(el => !el.disabled);

const esCampo = (el) => !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

const enfocables = (raiz) => todos('button, a[href], input, select, textarea, [tabindex="0"]', raiz)
  .filter(el => !el.disabled && el.type !== 'hidden');

// La ventana que se ve arriba de todo (todas usan "fixed inset-0").
const nodoVentana = () => todos('.fixed.inset-0').reduce((arriba, el) => (
  !arriba || (Number(getComputedStyle(el).zIndex) || 0) >= (Number(getComputedStyle(arriba).zIndex) || 0) ? el : arriba
), null);

const hayDesplegableAbierto = () => {
  try {
    return !!document.querySelector('select:open');
  } catch {
    return false; // navegador sin :open
  }
};

const enfocarMensaje = () => setTimeout(() => porAtajo('mensaje')?.focus(), 60);

export default function AtajosTeclado() {
  const [abierta, setAbierta] = useState(false);
  useCapaEsc(abierta, () => setAbierta(false), { nivel: 4 });
  // Último chat o fila por donde se pasó, para seguir desde ahí.
  const ultimoRef = useRef(null);

  useEffect(() => {
    const abrir = () => setAbierta(true);
    window.addEventListener(ABRIR_AYUDA_EVENT, abrir);
    return () => window.removeEventListener(ABRIR_AYUDA_EVENT, abrir);
  }, []);

  useEffect(() => {
    const recordar = (e) => {
      if (e.target.dataset?.nav) ultimoRef.current = e.target.dataset.navId;
    };

    // Mueve el foco por la lista de chats / directorio / historial.
    const moverEnLista = (paso, raiz) => {
      const items = todos('[data-nav]', raiz);
      if (items.length === 0) return false;
      const actual = document.activeElement?.dataset?.nav ? document.activeElement : null;
      const grupo = actual?.dataset.nav || (items.some(i => i.dataset.nav === 'directorio') ? 'directorio' : 'chat');
      const lista = items.filter(i => i.dataset.nav === grupo);
      if (lista.length === 0) return false;
      let indice = lista.indexOf(actual);
      if (indice >= 0) indice = Math.min(lista.length - 1, Math.max(0, indice + paso));
      else {
        indice = lista.findIndex(i => i.dataset.navId === ultimoRef.current || i.dataset.activa === 'true');
        if (indice < 0) indice = 0;
      }
      lista[indice].focus();
      lista[indice].scrollIntoView({ block: 'nearest' });
      return true;
    };

    const alTeclear = (e) => {
      if (e.isComposing) return;

      if (e.key === 'F2') {
        e.preventDefault();
        setAbierta(v => !v);
        return;
      }
      if (e.defaultPrevented) return;

      if (e.key === 'Escape') {
        // Con un desplegable abierto, Esc lo cierra a él y no a la ventana.
        if (hayDesplegableAbierto()) return;
        const capa = capaSuperior();
        if (capa) {
          e.preventDefault();
          capa.cerrar();
        }
        return;
      }

      const foco = document.activeElement;
      const escribiendo = esCampo(foco);
      const sinModificadores = !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;
      const ventana = ventanaSuperior();
      const esFlecha = e.key.startsWith('Arrow');

      if (ventana) {
        const nodo = nodoVentana();
        if (!nodo) return;
        const elementos = enfocables(nodo);
        // Tab no se escapa a lo que quedó tapado atrás.
        if (e.key === 'Tab' && elementos.length > 0) {
          const borde = e.shiftKey ? elementos[0] : elementos[elementos.length - 1];
          if (!nodo.contains(foco) || foco === borde) {
            e.preventDefault();
            (e.shiftKey ? elementos[elementos.length - 1] : elementos[0]).focus();
          }
          return;
        }
        // En una casilla las flechas no hacen nada propio: siguen recorriendo.
        if (!sinModificadores || (escribiendo && foco.type !== 'checkbox')) return;
        if (ventana.flechas && esFlecha && elementos.length > 0) {
          e.preventDefault();
          const paso = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
          const indice = elementos.indexOf(foco);
          const siguiente = indice < 0 ? (paso > 0 ? 0 : elementos.length - 1) : (indice + paso + elementos.length) % elementos.length;
          elementos[siguiente].focus();
          return;
        }
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && moverEnLista(e.key === 'ArrowDown' ? 1 : -1, nodo)) {
          e.preventDefault();
        }
        if (e.key === 'Enter' && foco?.dataset?.nav && foco.tagName !== 'BUTTON') {
          e.preventDefault();
          foco.click();
        }
        return;
      }

      // Alt + ↑ / ↓: chat anterior o siguiente.
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        const chats = todos('[data-nav="chat"]');
        if (chats.length === 0) return;
        e.preventDefault();
        const paso = e.key === 'ArrowDown' ? 1 : -1;
        const actual = chats.findIndex(c => c.dataset.activa === 'true');
        const destino = actual < 0
          ? chats[paso > 0 ? 0 : chats.length - 1]
          : chats[Math.min(chats.length - 1, Math.max(0, actual + paso))];
        ultimoRef.current = destino.dataset.navId;
        destino.click();
        destino.scrollIntoView({ block: 'nearest' });
        enfocarMensaje();
        return;
      }

      // Alt + tecla. Con Ctrl no: en teclados en español AltGr es Ctrl+Alt.
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        const nombre = ATAJOS_ALT[e.code];
        if (!nombre) return;
        e.preventDefault();
        if (e.repeat) return;
        const elemento = porAtajo(nombre);
        if (!elemento) return;
        // Los campos de texto se enfocan; el resto son botones.
        if (nombre === 'mensaje' || nombre === 'carrito') {
          elemento.focus();
          return;
        }
        elemento.click();
        if (nombre === 'respuestas') enfocarMensaje();
        return;
      }

      if (!sinModificadores) return;

      // Re Pág / Av Pág sirven también con el cuadro de mensaje de una sola línea.
      const mensajeCorto = foco?.dataset?.atajo === 'mensaje' && !foco.value.includes('\n');
      if (['PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) {
        const paginar = e.key === 'PageUp' || e.key === 'PageDown';
        if (escribiendo && !(paginar && mensajeCorto)) return;
        const mensajes = todos('[data-mensajes]')[0];
        if (!mensajes) return;
        e.preventDefault();
        if (e.key === 'Home') mensajes.scrollTo({ top: 0 });
        else if (e.key === 'End') mensajes.scrollTo({ top: mensajes.scrollHeight });
        else mensajes.scrollBy({ top: mensajes.clientHeight * (e.key === 'PageUp' ? -0.8 : 0.8) });
        return;
      }

      if (escribiendo || foco?.getAttribute('role') === 'separator') return;

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (moverEnLista(e.key === 'ArrowDown' ? 1 : -1)) e.preventDefault();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const pestana = porAtajo(e.key === 'ArrowLeft' ? 'tab-atendiendo' : 'tab-derivados');
        if (pestana) {
          e.preventDefault();
          pestana.click();
          pestana.focus();
        }
      } else if (e.key === 'Enter' && foco?.dataset?.nav && foco.tagName !== 'BUTTON') {
        e.preventDefault();
        const esChat = foco.dataset.nav === 'chat';
        foco.click();
        if (esChat) enfocarMensaje();
      }
    };

    window.addEventListener('keydown', alTeclear);
    window.addEventListener('focusin', recordar);
    return () => {
      window.removeEventListener('keydown', alTeclear);
      window.removeEventListener('focusin', recordar);
    };
  }, []);

  if (!abierta) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] bg-black/50 flex items-center justify-center p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) setAbierta(false); }}
    >
      <div role="dialog" aria-modal="true" aria-label="Atajos de teclado" className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden animate-fade-in-up">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-200 dark:border-gray-800 shrink-0">
          <h2 className="font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <Keyboard size={20} className="text-teal-600 dark:text-teal-400" />
            Atajos de teclado
          </h2>
          <button onClick={() => setAbierta(false)} title="Cerrar (Esc)" autoFocus className="p-2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto scrollbar-thin p-5">
          <div className="md:columns-2 gap-6">
            {AYUDA.map(grupo => (
              <section key={grupo.titulo} className="break-inside-avoid mb-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">{grupo.titulo}</h3>
                <dl className="space-y-1.5">
                  {grupo.filas.map(([teclas, detalle]) => (
                    <div key={detalle} className="flex items-start justify-between gap-3 text-sm">
                      <dt className="text-gray-700 dark:text-gray-300">{detalle}</dt>
                      <dd className="flex flex-wrap justify-end gap-1 shrink-0 max-w-[45%]">
                        {teclas.map(t => (
                          <kbd key={t} className="px-1.5 py-0.5 rounded border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">{t}</kbd>
                        ))}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Si una acción no está disponible en ese momento, la tecla no hace nada. En algunas notebooks F2 se usa junto con la tecla Fn.
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}
