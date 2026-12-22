import React, { useState, useEffect, useRef } from 'react';
import { adminFetch } from '../lib/adminAuth';
import { ALERTAS_EVENT, cargarAlertas, convertirAWav } from '../lib/alertas';
import { playAlertSound } from '../lib/notifications';

// Sólo administración: cada cuánto se avisa por las consultas en espera o sin
// respuesta y qué sonido usa el CRM. Vale para todas las sucursales.
export default function AlertasEsperaConfig() {
  const [config, setConfig] = useState(null);
  const [minutos, setMinutos] = useState('');
  const [minutosRespuesta, setMinutosRespuesta] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState({ texto: '', error: false });
  const archivoRef = useRef(null);

  useEffect(() => {
    cargarAlertas()
      .then((data) => { setConfig(data); setMinutos(String(data.intervaloMin)); setMinutosRespuesta(String(data.respuestaMin)); })
      .catch((err) => setMensaje({ texto: err.message, error: true }));
  }, []);

  const guardar = async (pedido, textoOk) => {
    setGuardando(true);
    setMensaje({ texto: '', error: false });
    try {
      const res = await pedido();
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar.');
      // Recarga el sonido en esta PC y avisa a App para que tome el cambio ya.
      await cargarAlertas();
      window.dispatchEvent(new Event(ALERTAS_EVENT));
      setConfig(data);
      setMensaje({ texto: textoOk, error: false });
    } catch (err) {
      setMensaje({ texto: err.message, error: true });
    } finally {
      setGuardando(false);
    }
  };

  const guardarTiempo = (campo, valor) => guardar(
    () => adminFetch('/api/alertas', { method: 'PUT', body: JSON.stringify({ [campo]: Number(valor) }) }),
    'Tiempo guardado.'
  );

  const subirSonido = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    guardar(async () => {
      const wav = await convertirAWav(file);
      return adminFetch(`/api/alertas/sonido?nombre=${encodeURIComponent(file.name)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'audio/wav' },
        body: wav
      });
    }, 'Sonido cambiado.');
  };

  const restaurarSonido = () => guardar(
    () => adminFetch('/api/alertas/sonido', { method: 'DELETE' }),
    'Se volvió al sonido original.'
  );

  const botonClass = 'text-xs font-medium text-teal-600 hover:text-teal-700 dark:text-teal-400 dark:hover:text-teal-300 disabled:opacity-50';

  return (
    <div className="space-y-4 p-4 border border-gray-200 dark:border-gray-700 rounded-lg">
      {[
        {
          campo: 'intervaloMin', titulo: 'Consultas en espera', valor: minutos, cambiar: setMinutos,
          ayuda: 'Si nadie toma una consulta en este tiempo, su tarjeta se pone rojiza y el sonido se repite con la misma frecuencia.'
        },
        {
          campo: 'respuestaMin', titulo: 'Consultas tomadas sin respuesta', valor: minutosRespuesta, cambiar: setMinutosRespuesta,
          ayuda: 'Si la sucursal tomó la consulta y no responde al cliente en este tiempo, la tarjeta se pone de un rojo muy claro y suena el aviso, que se repite con la misma frecuencia.'
        }
      ].map(({ campo, titulo, valor, cambiar, ayuda }) => (
        <div key={campo}>
          <div className="text-sm font-medium text-gray-800 dark:text-gray-100">{titulo}</div>
          <div className="text-xs text-gray-500 dark:text-gray-400">{ayuda} Con 0 se desactiva. Vale para todas las sucursales.</div>
          <div className="flex items-center gap-2 mt-2">
            <input
              type="number"
              min="0"
              max="120"
              value={valor}
              onChange={(e) => cambiar(e.target.value)}
              disabled={!config || guardando}
              className="w-20 px-2 py-1 text-sm rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100"
            />
            <span className="text-xs text-gray-500 dark:text-gray-400">minutos</span>
            <button onClick={() => guardarTiempo(campo, valor)} disabled={!config || guardando || valor === ''} className={botonClass}>Guardar</button>
          </div>
        </div>
      ))}

      <div>
        <div className="text-sm font-medium text-gray-800 dark:text-gray-100">Sonido de alerta</div>
        <div className="text-xs text-gray-500 dark:text-gray-400 break-all">
          {config?.sonidoNombre ? `Sonido propio: ${config.sonidoNombre}` : 'Sonido original (ding fuerte tres veces)'}
        </div>
        <div className="text-xs text-gray-500 dark:text-gray-400">
          Podés subir un MP3, WAV, OGG, M4A u otro audio. Se usan los primeros 10 segundos, al volumen máximo.
        </div>
        <div className="flex items-center gap-3 mt-2">
          <button onClick={() => archivoRef.current?.click()} disabled={!config || guardando} className={botonClass}>Cambiar sonido</button>
          <button onClick={() => { playAlertSound(); }} className={botonClass}>Probar</button>
          {config?.sonidoNombre && (
            <button onClick={restaurarSonido} disabled={guardando} className={botonClass}>Volver al original</button>
          )}
          <input ref={archivoRef} type="file" accept="audio/*,video/mp4" onChange={subirSonido} className="hidden" />
        </div>
      </div>

      {mensaje.texto && (
        <p className={`text-xs ${mensaje.error ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{mensaje.texto}</p>
      )}
    </div>
  );
}
