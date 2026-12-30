import React, { useState, useEffect } from 'react';
import { adminFetch } from '../lib/adminAuth';
import Toggle from './Toggle';

const selectClass = 'px-2 py-1 text-sm rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100';
const inputClass = `w-20 ${selectClass}`;

// Sólo administración: cuándo un chat tomado vuelve solo a "En espera" (ver
// server/services/devolucionAutomatica.js).
export default function DevolucionAutoPanel() {
  const [demora, setDemora] = useState('');
  const [cierreActivo, setCierreActivo] = useState(false);
  const [momento, setMomento] = useState('despues');
  const [horas, setHoras] = useState('');
  const [minutos, setMinutos] = useState('');
  const [cargado, setCargado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState({ texto: '', error: false });

  const pedir = async (opciones) => {
    const res = await adminFetch('/api/devolucion-automatica', opciones);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'No se pudo leer o guardar la configuración.');
    setDemora(String(data.demoraMin));
    setCierreActivo(data.cierreActivo);
    setMomento(data.cierreMomento || 'despues');
    setHoras(String(Math.floor(data.cierreMargenMin / 60)));
    setMinutos(String(data.cierreMargenMin % 60));
    setCargado(true);
  };

  useEffect(() => {
    pedir().catch((err) => setMensaje({ texto: err.message, error: true }));
  }, []);

  const guardar = async () => {
    setGuardando(true);
    setMensaje({ texto: '', error: false });
    try {
      await pedir({ method: 'PUT', body: JSON.stringify({ demoraMin: Number(demora), cierreActivo, cierreMargenMin: Number(horas) * 60 + Number(minutos), cierreMomento: momento }) });
      setMensaje({ texto: 'Guardado.', error: false });
    } catch (err) {
      setMensaje({ texto: err.message, error: true });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        El cliente no recibe ningún aviso. Los chats con pago confirmado o venta concretada no se devuelven.
      </p>

      <div>
        <div className="text-sm text-gray-700 dark:text-gray-300">Si la sucursal no le responde al cliente en:</div>
        <div className="flex items-center gap-2 mt-1">
          <input type="number" min="0" max="720" value={demora} onChange={(e) => setDemora(e.target.value)} disabled={!cargado || guardando} className={inputClass} />
          <span className="text-xs text-gray-500 dark:text-gray-400">minutos (0 = desactivado)</span>
        </div>
      </div>

      <label className="flex items-center justify-between gap-3 cursor-pointer">
        <span className="text-sm text-gray-700 dark:text-gray-300">Cuando la sucursal cierra (incluye el corte del mediodía)</span>
        <Toggle checked={cierreActivo} onChange={setCierreActivo} disabled={!cargado || guardando} />
      </label>

      {cierreActivo && (
        <div className="flex flex-wrap items-center gap-2 pl-1">
          <span className="text-xs text-gray-500 dark:text-gray-400">Volver a En espera</span>
          <select value={momento} onChange={(e) => setMomento(e.target.value)} disabled={guardando} aria-label="Antes o después del cierre" className={selectClass}>
            <option value="antes">antes del cierre</option>
            <option value="despues">después del cierre</option>
          </select>
          <input type="number" min="0" max="4" value={horas} onChange={(e) => setHoras(e.target.value)} disabled={guardando} aria-label="Horas" className={inputClass} />
          <span className="text-xs text-gray-500 dark:text-gray-400">h</span>
          <input type="number" min="0" max="59" value={minutos} onChange={(e) => setMinutos(e.target.value)} disabled={guardando} aria-label="Minutos" className={inputClass} />
          <span className="text-xs text-gray-500 dark:text-gray-400">min</span>
        </div>
      )}

      <div className="flex items-center gap-3">
        <button
          onClick={guardar}
          disabled={!cargado || guardando || demora === '' || horas === '' || minutos === ''}
          className="bg-teal-600 hover:bg-teal-700 text-white px-5 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
        >
          {guardando ? 'Guardando...' : 'Guardar devolución'}
        </button>
        {mensaje.texto && (
          <span className={`text-xs ${mensaje.error ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{mensaje.texto}</span>
        )}
      </div>
    </div>
  );
}
