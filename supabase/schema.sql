-- Amigo Secreto · esquema y funciones (Postgres / Supabase)
-- Las tablas viven en el esquema "secreto", que la API de Supabase NO expone.
-- El navegador solo puede llamar a las funciones public.* de abajo, que validan PIN o clave.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists secreto;
revoke all on schema secreto from public;

create table if not exists secreto.participantes (
  id            int primary key,
  nombre        text not null,          -- "Nombre Apellido" que se muestra en la lista
  nombre_completo text not null,
  pin           text not null unique,
  entro_at      timestamptz,
  sorteo_at     timestamptz,
  le_regala_a   int unique references secreto.participantes(id),
  idea1 text, idea2 text, idea3 text, nota text,
  check (le_regala_a is null or le_regala_a <> id)
);

create table if not exists secreto.config (
  id int primary key default 1 check (id = 1),
  admin_hash text not null
);

alter table secreto.participantes enable row level security;
alter table secreto.config enable row level security;

-- ───────────── utilidades internas ─────────────

-- Entero aleatorio criptográfico en [0, n) sin sesgo (muestreo por rechazo).
create or replace function secreto.rand_int(n int) returns int
language plpgsql volatile set search_path = '' as $$
declare v bigint; lim bigint;
begin
  if n < 1 then raise exception 'n debe ser >= 1'; end if;
  lim := 4294967296 - (4294967296 % n);
  loop
    v := ('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint;
    if v < lim then return (v % n)::int; end if;
  end loop;
end $$;

-- PIN de 6 caracteres sin letras/números ambiguos (sin 0/O, 1/I/L).
create or replace function secreto.nuevo_pin() returns text
language plpgsql volatile set search_path = '' as $$
declare a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; p text;
begin
  loop
    p := '';
    for i in 1..6 loop p := p || substr(a, 1 + secreto.rand_int(length(a)), 1); end loop;
    exit when not exists (select 1 from secreto.participantes where pin = p);
  end loop;
  return p;
end $$;

create or replace function secreto.es_admin(p_clave text) returns boolean
language plpgsql volatile set search_path = '' as $$
declare h text;
begin
  select admin_hash into h from secreto.config where id = 1;
  if h is not null and p_clave is not null and extensions.crypt(p_clave, h) = h then return true; end if;
  perform pg_sleep(1);  -- frena intentos de adivinar la clave
  return false;
end $$;

create or replace function secreto.auth(p_id int, p_pin text) returns secreto.participantes
language plpgsql volatile set search_path = '' as $$
declare v secreto.participantes;
begin
  select * into v from secreto.participantes
   where id = p_id and pin = upper(trim(coalesce(p_pin, '')));
  if not found then perform pg_sleep(0.5); end if;
  return v;
end $$;

-- Lo único que un participante puede ver: sus datos, sus deseos y, si ya sorteó, a quién le regala + sus deseos.
-- Nunca incluye quién le regala a él.
create or replace function secreto.estado(p_id int) returns json
language sql stable set search_path = '' as $$
  select json_build_object(
    'ok', true,
    'id', p.id, 'nombre', p.nombre,
    'deseos', json_build_object('idea1', p.idea1, 'idea2', p.idea2, 'idea3', p.idea3, 'nota', p.nota),
    'sorteo', case when r.id is null then null else json_build_object(
      'nombre', r.nombre, 'nombre_completo', r.nombre_completo,
      'deseos', json_build_object('idea1', r.idea1, 'idea2', r.idea2, 'idea3', r.idea3, 'nota', r.nota)) end)
  from secreto.participantes p
  left join secreto.participantes r on r.id = p.le_regala_a
  where p.id = p_id
$$;

-- ───────────── API pública (lo que llama el navegador) ─────────────

-- Lista de nombres para el selector. Solo id y nombre.
create or replace function public.participantes() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', id, 'nombre', nombre) order by nombre), '[]'::json)
  from secreto.participantes
$$;

create or replace function public.entrar(p_id int, p_pin text) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare v secreto.participantes;
begin
  v := secreto.auth(p_id, p_pin);
  if v.id is null then return json_build_object('ok', false, 'error', 'PIN incorrecto'); end if;
  update secreto.participantes set entro_at = coalesce(entro_at, now()) where id = v.id;
  return secreto.estado(v.id);
end $$;

-- El sorteo. Todo ocurre aquí, dentro de una transacción con lock exclusivo:
-- dos personas que sortean a la vez se ejecutan una detrás de la otra.
create or replace function public.sortear(p_id int, p_pin text) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  v secreto.participantes;
  givers int[]; receivers int[]; g_rest int[]; r_rest int[]; cands int[] := '{}';
  r int; elegido int;
begin
  v := secreto.auth(p_id, p_pin);
  if v.id is null then return json_build_object('ok', false, 'error', 'PIN incorrecto'); end if;

  lock table secreto.participantes in share row exclusive mode;

  select * into v from secreto.participantes where id = v.id;   -- releer tras el lock
  if v.le_regala_a is not null then return secreto.estado(v.id); end if;  -- ya sorteó: no se repite

  -- givers: aún no sortearon (incluyéndome). receivers: aún nadie les regala.
  select coalesce(array_agg(id), '{}') into givers from secreto.participantes where le_regala_a is null;
  select coalesce(array_agg(p.id), '{}') into receivers from secreto.participantes p
   where not exists (select 1 from secreto.participantes q where q.le_regala_a = p.id);

  g_rest := array_remove(givers, v.id);
  foreach r in array receivers loop
    continue when r = v.id;                                   -- nadie se saca a sí mismo
    r_rest := array_remove(receivers, r);
    -- descartar r si deja exactamente 1 giver y 1 receiver y son la misma persona
    continue when cardinality(g_rest) = 1 and cardinality(r_rest) = 1 and g_rest[1] = r_rest[1];
    cands := cands || r;
  end loop;

  if cardinality(cands) = 0 then
    return json_build_object('ok', false, 'error', 'No hay nombres disponibles. Avisa al organizador.');
  end if;

  elegido := cands[1 + secreto.rand_int(cardinality(cands))];
  update secreto.participantes
     set le_regala_a = elegido, sorteo_at = now(), entro_at = coalesce(entro_at, now())
   where id = v.id;
  return secreto.estado(v.id);
end $$;

create or replace function public.guardar_deseos(p_id int, p_pin text, p_idea1 text, p_idea2 text, p_idea3 text, p_nota text)
returns json language plpgsql volatile security definer set search_path = '' as $$
declare v secreto.participantes;
begin
  v := secreto.auth(p_id, p_pin);
  if v.id is null then return json_build_object('ok', false, 'error', 'PIN incorrecto'); end if;
  update secreto.participantes set
    idea1 = nullif(left(trim(p_idea1), 600), ''),
    idea2 = nullif(left(trim(p_idea2), 600), ''),
    idea3 = nullif(left(trim(p_idea3), 600), ''),
    nota  = nullif(left(trim(p_nota), 1000), ''),
    entro_at = coalesce(entro_at, now())
  where id = v.id;
  return secreto.estado(v.id);
end $$;

-- ───────────── API del organizador ─────────────

create or replace function public.admin_panel(p_clave text) returns json
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not secreto.es_admin(p_clave) then return json_build_object('ok', false, 'error', 'Clave incorrecta'); end if;
  return json_build_object('ok', true, 'participantes', (
    select coalesce(json_agg(json_build_object(
      'id', p.id, 'nombre', p.nombre, 'nombre_completo', p.nombre_completo, 'pin', p.pin,
      'entro_at', p.entro_at, 'sorteo_at', p.sorteo_at,
      'le_regala_a', r.nombre, 'le_regala_a_id', r.id,
      'deseos', json_build_object('idea1', p.idea1, 'idea2', p.idea2, 'idea3', p.idea3, 'nota', p.nota)
    ) order by p.id), '[]'::json)
    from secreto.participantes p left join secreto.participantes r on r.id = p.le_regala_a));
end $$;

-- Libera el nombre de la persona (vuelve a "no ha entrado") y a quien le había tocado.
-- Sus deseos se conservan.
create or replace function public.admin_reiniciar(p_clave text, p_id int) returns json
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not secreto.es_admin(p_clave) then return json_build_object('ok', false, 'error', 'Clave incorrecta'); end if;
  lock table secreto.participantes in share row exclusive mode;
  update secreto.participantes set le_regala_a = null, sorteo_at = null, entro_at = null where id = p_id;
  return public.admin_panel(p_clave);
end $$;

create or replace function public.admin_cambiar_clave(p_clave text, p_nueva text) returns json
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not secreto.es_admin(p_clave) then return json_build_object('ok', false, 'error', 'Clave incorrecta'); end if;
  if length(coalesce(p_nueva, '')) < 8 then return json_build_object('ok', false, 'error', 'La nueva clave debe tener al menos 8 caracteres'); end if;
  update secreto.config set admin_hash = extensions.crypt(p_nueva, extensions.gen_salt('bf')) where id = 1;
  return json_build_object('ok', true);
end $$;

-- Permisos: el navegador (rol anon) solo puede ejecutar la API pública.
revoke all on all functions in schema secreto from public, anon, authenticated;
revoke all on all tables in schema secreto from public, anon, authenticated;
revoke execute on all functions in schema public from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on all functions in schema public from anon, authenticated;
    grant execute on function public.participantes(), public.entrar(int, text), public.sortear(int, text),
      public.guardar_deseos(int, text, text, text, text, text), public.admin_panel(text),
      public.admin_reiniciar(text, int), public.admin_cambiar_clave(text, text) to anon, authenticated;
  end if;
end $$;
