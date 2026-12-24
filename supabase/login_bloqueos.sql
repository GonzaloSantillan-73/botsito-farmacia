-- Intentos fallidos de inicio de sesión y bloqueos vigentes (ver
-- server/services/bloqueoLogin.js). La clave es "usuario|IP".
CREATE TABLE IF NOT EXISTS public.login_bloqueos (
    clave TEXT PRIMARY KEY,
    fallos INTEGER NOT NULL DEFAULT 0,
    bloqueos INTEGER NOT NULL DEFAULT 0,
    bloqueado_hasta TIMESTAMPTZ,
    ultimo_fallo TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sin políticas a propósito: sólo la ve el backend (service_role). Si el
-- navegador pudiera tocarla, cualquiera podría borrar su propio bloqueo.
ALTER TABLE public.login_bloqueos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.login_bloqueos FROM anon, authenticated;
GRANT ALL ON public.login_bloqueos TO service_role;

-- Para destrabar a alguien a mano:
--   DELETE FROM public.login_bloqueos WHERE clave LIKE 'nombredeusuario|%';
