-- 018 · Pantalla de inicio de la campaña, a gusto del DM
--
-- · campaigns.home: { blocks: [ { id, type, visibility, allowedUsers, ...opciones } ] }
--   Vacío = el inicio de siempre (próxima sesión, páginas índice y todas las
--   páginas). Las imágenes de los bloques van al bucket en <campaña>/home/.
--
-- Se puede ejecutar varias veces sin problema.

alter table campaigns add column if not exists home jsonb;
