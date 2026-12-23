-- ID de la sucursal en Plex (el "sucursalId" de la API de precios), cargado a
-- mano desde Configuración > Administración > Sucursales > Configurar.
-- Se usa un nombre distinto del viejo plex_id_sucursal (integración anterior,
-- ver purga_plex.sql) para no chocar con su clave foránea si aún existe.
ALTER TABLE public.sucursales ADD COLUMN IF NOT EXISTS plex_sucursal_id INTEGER;

-- Una sucursal de Plex no puede quedar en dos sucursales del CRM.
CREATE UNIQUE INDEX IF NOT EXISTS sucursales_plex_sucursal_id_key
  ON public.sucursales(plex_sucursal_id) WHERE plex_sucursal_id IS NOT NULL;
