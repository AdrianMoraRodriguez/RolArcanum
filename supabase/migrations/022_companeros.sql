-- 022 · Compañeros: familiares, mascotas, monturas, invocaciones…
--
-- · companions: van dentro de la ficha de un personaje (sheet_id). Su dueño
--     es el de la ficha; lo editan él y el DM. `data` sigue la plantilla de
--     compañero de la campaña; `conditions` son sus estados en combate.
-- · campaigns.companion_preset / companion_template: la plantilla que elige el
--     DM (si no, la del mismo sistema que la ficha de personaje).
-- · map_tokens: nueva clase de ficha 'companion' con companion_id.
--
-- Se puede ejecutar varias veces sin problema.

alter table campaigns add column if not exists companion_preset text;
alter table campaigns add column if not exists companion_template jsonb;

create table if not exists companions (
  id          uuid primary key default gen_random_uuid(),
  campaign    text not null references campaigns(id) on delete cascade,
  sheet_id    uuid not null references character_sheets(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  kind        text not null default '' check (char_length(kind) <= 40),
  data        jsonb not null default '{}',
  conditions  jsonb not null default '[]',
  image_url   text,
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists companions_sheet on companions (sheet_id, position);
create index if not exists companions_campaign on companions (campaign);
alter table companions enable row level security;

alter table map_tokens add column if not exists companion_id uuid references companions(id) on delete cascade;
alter table map_tokens drop constraint if exists map_tokens_kind_check;
alter table map_tokens add constraint map_tokens_kind_check check (kind in ('pc', 'enemy', 'npc', 'companion'));
