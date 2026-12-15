-- LISTENING (DNA de quem compra) — FASE 1: ALIMENTACAO E PORTAO DE PRONTIDAO
--
-- O estudo de listening roda sob demanda, e so depois que o planejamento
-- alimentou o sistema: briefing, material do cliente, hipoteses, fontes e teto
-- de custo. Esta migration cria so o que recebe essa alimentacao. A rodada de
-- coleta e a leitura vem em migrations proprias, nas fases seguintes
-- (ver PLANO_LISTENING.md).
--
-- 1. 'listening' vira um modulo assinavel (tenant_modulos), como radar/reports.
-- 2. listening_projeto: um estudo por marca (briefing, fontes, teto, declaracoes).
-- 3. listening_material: arquivos que o planejamento sobe (PDF, deck, docx).
-- 4. listening_hipotese: o palpite do planejamento, marcado como palpite, para
--    depois dizer "confirmou", "nao apareceu" ou "veio diferente".
-- 5. Bucket privado 'listening-material', caminho <tenant_id>/<projeto_id>/...
--
-- Escopo: tenant e a agencia (todas as marcas da Caramelo moram no mesmo
-- tenant), entao o estudo e escopado por marca_id; tenant_id serve a RLS.

-- ══ 1. modulo ══════════════════════════════════════════════════════════════
alter table public.tenant_modulos drop constraint if exists tenant_modulos_modulo_check;
alter table public.tenant_modulos
  add constraint tenant_modulos_modulo_check
  check (modulo in ('radar','reports','dados_semanticos','listening'));

insert into public.tenant_modulos (tenant_id, modulo, ativo)
values ('61863470-3633-4de9-804e-1fb4a2ae6311', 'listening', true)
on conflict (tenant_id, modulo) do nothing;

-- ══ 2. projeto ═════════════════════════════════════════════════════════════
create table public.listening_projeto (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid references public.tenants(id) on delete cascade,
  marca_id    uuid not null references public.marcas(id) on delete cascade,
  titulo      text not null,

  -- Para que serve o estudo. Define quem vai ler e o que importa na entrega.
  objetivo    text check (objetivo in ('pitch','cliente_ativo','estudo_interno')),
  prazo       date,

  -- Briefing. Texto livre, escrito pela planner.
  escopo_dentro   text,   -- marca, produtos e linhas que entram
  escopo_fora     text,   -- produtos, publicos e territorios que ficam de fora
  cliente_nao_quer text,  -- o que o cliente declaradamente nao quer
  onde_publicar   text,

  -- Fontes da coleta. Perfis so de conta profissional (marca, loja, canal,
  -- criador); nunca pessoa fisica.
  fontes jsonb not null default '{}'::jsonb,
  -- Esperado: perfis_proprios[], concorrentes[], creators[], hashtags[],
  -- termos_busca[], pracas[]. Cada item e texto.

  -- Itens opcionais que a planner declarou nao existir. Conta como preenchido
  -- no portao e fica registrado: sem_material, sem_hipotese, sem_fora_de_escopo,
  -- sem_restricao_cliente, sem_concorrentes.
  declaracoes text[] not null default '{}',

  -- Teto de gasto de coleta, em US$, e a aprovacao explicita dele. Sem
  -- aprovacao o portao nao libera.
  teto_usd         numeric(8,2) not null default 20 check (teto_usd > 0),
  teto_aprovado_em timestamptz,
  teto_aprovado_por uuid references auth.users(id) on delete set null,

  status      text not null default 'rascunho'
              check (status in ('rascunho','pronto','rodando','concluido','falhou')),

  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index listening_projeto_marca_idx  on public.listening_projeto (marca_id, created_at desc);
create index listening_projeto_tenant_idx on public.listening_projeto (tenant_id, created_at desc);
create index listening_projeto_user_idx   on public.listening_projeto (created_by);

-- ══ 3. material do cliente ═════════════════════════════════════════════════
create table public.listening_material (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid references public.tenants(id) on delete cascade,
  projeto_id  uuid not null references public.listening_projeto(id) on delete cascade,

  nome          text not null,
  mime          text,
  bytes         bigint,
  storage_path  text not null,

  -- Fase 2: extracao e resumo com as palavras do proprio cliente.
  resumo        text,
  extracao      text not null default 'pendente'
                check (extracao in ('pendente','ok','falhou')),

  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);

create index listening_material_projeto_idx on public.listening_material (projeto_id);
create index listening_material_tenant_idx  on public.listening_material (tenant_id);

-- ══ 4. hipoteses ═══════════════════════════════════════════════════════════
create table public.listening_hipotese (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid references public.tenants(id) on delete cascade,
  projeto_id  uuid not null references public.listening_projeto(id) on delete cascade,
  ordem       integer not null default 0,

  texto       text not null,
  -- O que, se aparecesse na coleta, contaria a favor ou contra.
  a_favor     text,
  contra      text,

  -- Preenchido pela leitura (fase 4). Nulo = ainda nao avaliada.
  veredito    text check (veredito in ('sustenta','nao_sustenta','sem_dado')),

  created_at  timestamptz not null default now()
);

create index listening_hipotese_projeto_idx on public.listening_hipotese (projeto_id, ordem);
create index listening_hipotese_tenant_idx  on public.listening_hipotese (tenant_id);

-- ══ RLS ════════════════════════════════════════════════════════════════════
-- tenant_id herdado da marca/projeto quando o app nao mandar. Em projeto vem da
-- marca (set_tenant_id_default, 0017); material e hipotese herdam do projeto
-- pela funcao abaixo.
create trigger set_tenant_id before insert on public.listening_projeto
  for each row execute function public.set_tenant_id_default();

create or replace function public.listening_tenant_do_projeto()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.tenant_id is null then
    select tenant_id into new.tenant_id from public.listening_projeto where id = new.projeto_id;
  end if;
  return new;
end $$;

create trigger set_tenant_id before insert on public.listening_material
  for each row execute function public.listening_tenant_do_projeto();
create trigger set_tenant_id before insert on public.listening_hipotese
  for each row execute function public.listening_tenant_do_projeto();

create or replace function public.listening_touch_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger touch_updated_at before update on public.listening_projeto
  for each row execute function public.listening_touch_updated_at();

alter table public.listening_projeto  enable row level security;
alter table public.listening_material enable row level security;
alter table public.listening_hipotese enable row level security;

create policy "tenant_isolation" on public.listening_projeto
  for all to authenticated
  using (tenant_id = (select public.jwt_tenant_id()) or (select public.is_acid_admin()))
  with check (tenant_id = (select public.jwt_tenant_id()) or (select public.is_acid_admin()));

create policy "tenant_isolation" on public.listening_material
  for all to authenticated
  using (tenant_id = (select public.jwt_tenant_id()) or (select public.is_acid_admin()))
  with check (tenant_id = (select public.jwt_tenant_id()) or (select public.is_acid_admin()));

create policy "tenant_isolation" on public.listening_hipotese
  for all to authenticated
  using (tenant_id = (select public.jwt_tenant_id()) or (select public.is_acid_admin()))
  with check (tenant_id = (select public.jwt_tenant_id()) or (select public.is_acid_admin()));

-- ══ 5. bucket privado ══════════════════════════════════════════════════════
-- Material do cliente e confidencial: bucket privado, e o primeiro segmento do
-- caminho e o tenant_id, que e o que a policy confere.
insert into storage.buckets (id, name, public)
values ('listening-material', 'listening-material', false)
on conflict (id) do nothing;

create policy "listening-material tenant read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'listening-material'
    and (storage.foldername(name))[1] = (select public.jwt_tenant_id())::text
  );

create policy "listening-material tenant insert"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'listening-material'
    and (storage.foldername(name))[1] = (select public.jwt_tenant_id())::text
  );

create policy "listening-material tenant delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'listening-material'
    and (storage.foldername(name))[1] = (select public.jwt_tenant_id())::text
  );
