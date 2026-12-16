-- LISTENING FASE 4 — LEITURA E LINK PUBLICO
--
-- O planejamento clica em "Gerar leitura"; o app grava a linha em 'na_fila' e o
-- worker da fila gera com a IA. O link publico so existe depois de publicar.

create table public.listening_leitura (
  id            uuid primary key default gen_random_uuid(),
  projeto_id    uuid not null references public.listening_projeto(id) on delete cascade,
  tenant_id     uuid references public.tenants(id) on delete cascade,
  status        text not null default 'na_fila'
                check (status in ('na_fila','gerando','pronta','falhou')),
  conteudo      jsonb,
  erro          text,
  modelo        text,
  tokens_in     integer,
  tokens_out    integer,
  -- codigo do link publico; nao adivinhavel
  slug          text not null unique default replace(gen_random_uuid()::text, '-', ''),
  publicada_em  timestamptz,
  pedida_por    uuid references auth.users(id) on delete set null,
  pedida_em     timestamptz not null default now(),
  iniciada_em   timestamptz,
  concluida_em  timestamptz
);

create unique index listening_leitura_ativa
  on public.listening_leitura (projeto_id) where status in ('na_fila','gerando');
create index listening_leitura_projeto_idx on public.listening_leitura (projeto_id, pedida_em desc);
create index listening_leitura_tenant_idx on public.listening_leitura (tenant_id);
create index listening_leitura_fila_idx on public.listening_leitura (status, pedida_em);
create index listening_leitura_pedida_por_idx on public.listening_leitura (pedida_por);

create trigger set_tenant_id before insert on public.listening_leitura
  for each row execute function public.listening_tenant_do_projeto();

alter table public.listening_leitura enable row level security;

create policy "tenant_isolation" on public.listening_leitura
  for all to authenticated
  using (tenant_id = (select public.jwt_tenant_id()) or (select public.is_acid_admin()))
  with check (tenant_id = (select public.jwt_tenant_id()) or (select public.is_acid_admin()));

-- Unica porta anonima: devolve SO a leitura publicada, pelo codigo exato.
create or replace function public.leitura_publica(p_slug text)
returns table (titulo text, marca text, conteudo jsonb, publicada_em timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.titulo, m.nome, l.conteudo, l.publicada_em
    from public.listening_leitura l
    join public.listening_projeto p on p.id = l.projeto_id
    join public.marcas m on m.id = p.marca_id
   where l.slug = p_slug
     and l.status = 'pronta'
     and l.publicada_em is not null
$$;

revoke all on function public.leitura_publica(text) from public;
grant execute on function public.leitura_publica(text) to anon, authenticated;
