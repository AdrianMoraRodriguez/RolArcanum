-- 020 · Buzón de sugerencias y avisos de actualización
--
-- · users.is_dev: quién recibe las sugerencias (y las gestiona en /sugerencias).
-- · users.seen_version: última versión cuyas novedades ha visto el usuario
--     (al entrar tras una actualización le sale «Qué hay de nuevo»).
-- · suggestions: lo que envía cualquiera desde el menú de usuario.
--
-- Se puede ejecutar varias veces sin problema.

alter table users add column if not exists is_dev boolean not null default false;
alter table users add column if not exists seen_version text;

create table if not exists suggestions (
  id          uuid primary key default gen_random_uuid(),
  username    text not null references users(username) on delete cascade,
  campaign_id text references campaigns(id) on delete set null,
  kind        text not null default 'idea' check (kind in ('idea', 'bug', 'otro')),
  title       text not null check (char_length(title) between 1 and 120),
  body        text not null default '' check (char_length(body) <= 4000),
  page        text,                       -- dónde estaba al escribirla
  user_agent  text,
  status      text not null default 'nueva' check (status in ('nueva', 'vista', 'planeada', 'hecha', 'descartada')),
  reply       text,                       -- respuesta del dev (le llega al autor)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists suggestions_status on suggestions (status, created_at desc);
create index if not exists suggestions_user on suggestions (username, created_at desc);
alter table suggestions enable row level security;

-- El desarrollador (cámbialo si tu usuario no es este):
update users set is_dev = true where lower(username) = 'adri';
