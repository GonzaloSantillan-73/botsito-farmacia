// Contador sobre el icono de la app instalada (PWA) en la barra de tareas,
// usando la Badging API. Sólo funciona con la app instalada (Chrome/Edge);
// en una pestaña común no hace nada. No existe API web para hacer parpadear
// el icono de la barra de tareas.
export const setAppBadgeCount = (count) => {
  try {
    if (!('setAppBadge' in navigator)) return;
    if (count > 0) {
      navigator.setAppBadge(count).catch(() => {});
    } else {
      navigator.clearAppBadge().catch(() => {});
    }
  } catch (err) {
    console.error('❌ [DEBUG-LIB-APPBADGE] No se pudo actualizar el contador del icono:', err);
  }
};
