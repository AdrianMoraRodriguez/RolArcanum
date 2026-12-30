-- 019 · Combate: zonas (hechizos, humo, fuego…) y contador de rondas
--
-- · battle_maps.zones: [ { id, name, owner, effect, shape, x, y, size, dir,
--     angle, width, rounds, attach, clip, hidden, opaque, light } ]
-- · battle_maps.round: ronda actual del combate (las zonas con duración se
--     quitan solas al pasar rondas).
-- · campaigns.zone_effects: efectos propios de la campaña (aspecto de las
--     zonas). Los que propone un jugador quedan pendientes hasta que el DM
--     los acepta.
--
-- Se puede ejecutar varias veces sin problema.

alter table battle_maps add column if not exists zones jsonb not null default '[]';
alter table battle_maps add column if not exists round integer not null default 1;
alter table campaigns add column if not exists zone_effects jsonb not null default '[]';
