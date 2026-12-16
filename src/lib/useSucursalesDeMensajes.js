import { useState, useEffect } from 'react';
import { adminFetch } from './adminAuth';

// Qué sucursal mandó cada mensaje de una consulta y cuántos mandó cada una
// (GET /api/admin/client-directory/consulta-sucursales). `refresco` es un valor
// que cambia cuando llegan mensajes nuevos de sucursales (para volver a pedir).
// Si falla, devuelve vacío: el chat se ve igual, sólo sin el nombre.
export function useSucursalesDeMensajes(conversationId, refresco = 0) {
  const [datos, setDatos] = useState({ id: null, porMensaje: {}, conteo: [] });
  useEffect(() => {
    if (!conversationId) return undefined;
    let cancelado = false;
    adminFetch(`/api/admin/client-directory/consulta-sucursales?id=${encodeURIComponent(conversationId)}`)
      .then(async (res) => {
        if (!res.ok) return;
        const body = await res.json().catch(() => null);
        if (!cancelado && body) setDatos({ id: conversationId, porMensaje: body.porMensaje || {}, conteo: body.conteo || [] });
      })
      .catch(() => {});
    return () => { cancelado = true; };
  }, [conversationId, refresco]);
  return datos.id === conversationId ? datos : { id: conversationId, porMensaje: {}, conteo: [] };
}
