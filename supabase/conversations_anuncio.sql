-- Anuncio de Meta (click a WhatsApp) por el que llegó una consulta. Lo guarda
-- el webhook cuando el mensaje del cliente trae los datos del anuncio (ver
-- server/services/anuncios.js) y lo usan los datos de la consulta, la marca
-- "Anuncio" de los chats y las estadísticas de anuncios de Métricas.
--
-- Forma: { id, titulo, texto, url, tipo, fecha }
--   id = ID del anuncio en Meta; fecha = cuándo llegó ese mensaje.
-- NULL = no llegó por un anuncio, o es anterior a esta columna (para esas no
-- hay forma de saberlo: Meta manda el dato una sola vez, junto al mensaje).
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS anuncio JSONB;
