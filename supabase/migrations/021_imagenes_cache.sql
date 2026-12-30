-- 021 · Imágenes con enlaces estables (gastan mucha menos transferencia)
--
-- · campaigns.media_rev: cambia al borrar o renombrar imágenes de la wiki,
--     para que los enlaces guardados en caché dejen de servir la vieja.
--
-- Se puede ejecutar varias veces sin problema.

alter table campaigns add column if not exists media_rev bigint not null default 0;

-- · campaigns.pages_rev: sube con cualquier cambio en las páginas de la
--     campaña (también icono, tipo, enemigo, conflictos…). El servidor guarda
--     las páginas en memoria y solo las vuelve a leer de Supabase si cambia.
alter table campaigns add column if not exists pages_rev bigint not null default 0;

create or replace function bump_pages_rev()
returns trigger
language plpgsql
as $$
begin
  update campaigns set pages_rev = pages_rev + 1
   where id = coalesce(new.campaign_id, old.campaign_id);
  if tg_op = 'UPDATE' and new.campaign_id is distinct from old.campaign_id then
    update campaigns set pages_rev = pages_rev + 1 where id = old.campaign_id;
  end if;
  return null;
end;
$$;

drop trigger if exists pages_bump_rev on pages;
create trigger pages_bump_rev
  after insert or update or delete on pages
  for each row execute function bump_pages_rev();
