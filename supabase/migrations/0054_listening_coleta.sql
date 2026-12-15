-- LISTENING FASE 3 — RODADA DE COLETA
--
-- O planejamento clica em "Rodar coleta" (que e a aprovacao do teto daquela
-- rodada). O app so escreve a linha em 'na_fila'; o worker da fila de reports
-- (GitHub Actions) puxa, coleta pelos actors da Apify, grava os itens e fecha o
-- custo real contra o teto. Mesmo padrao da fila de reports: nenhum token do
-- GitHub no caminho.
--
-- Privacidade (regra do metodo): so entram NOMES de contas profissionais que a
-- propria planner cadastrou (perfis proprios, concorrentes, creators). Autor de
-- video de busca, de post de Reddit etc. nao e gravado.

-- O painel de custos agrupa por origem; a coleta do listening e uma origem nova.
alter table public.custos_uso drop constraint if exists custos_uso_origem_check;
alter table public.custos_uso
  add constraint custos_uso_origem_check
  check (origem in ('radar','report','listening','desconhecido'));

create table public.listening_rodada (
  id            uuid primary key default gen_random_uuid(),
  projeto_id    uuid not null references public.listening_projeto(id) on delete cascade,
  tenant_id     uuid references public.tenants(id) on delete cascade,
  status        text not null default 'na_fila'
                check (status in ('na_fila','rodando','concluida','falhou','cancelada')),
  -- teto congelado na hora do pedido: editar o estudo depois nao muda a rodada
  teto_usd      numeric(8,2) not null check (teto_usd > 0),
  estimativa_usd numeric(8,2) not null default 0,
  custo_usd     numeric(8,4) not null default 0,
  -- tarefas planejadas (fonte, entradas, limite, estimativa) e o que aconteceu
  plano         jsonb not null default '{}'::jsonb,
  log           jsonb not null default '[]'::jsonb,
  erro          text,
  pedida_por    uuid references auth.users(id) on delete set null,
  pedida_em     timestamptz not null default now(),
  iniciada_em   timestamptz,
  concluida_em  timestamptz
);

-- Uma rodada ativa por estudo: o duplo clique (que ja criou 3 estudos iguais)
-- nao pode virar duas coletas cobradas.
create unique index listening_rodada_ativa
  on public.listening_rodada (projeto_id) where status in ('na_fila','rodando');
create index listening_rodada_projeto_idx on public.listening_rodada (projeto_id);
create index listening_rodada_tenant_idx on public.listening_rodada (tenant_id);
create index listening_rodada_fila_idx on public.listening_rodada (status, pedida_em);
create index listening_rodada_pedida_por_idx on public.listening_rodada (pedida_por);

create table public.listening_item (
  id            uuid primary key default gen_random_uuid(),
  rodada_id     uuid not null references public.listening_rodada(id) on delete cascade,
  projeto_id    uuid not null references public.listening_projeto(id) on delete cascade,
  tenant_id     uuid references public.tenants(id) on delete cascade,
  fonte         text not null check (fonte in ('instagram','tiktok','news','reddit')),
  -- proprio/concorrente/creator: perfil cadastrado pela planner. busca: veio de
  -- termo ou hashtag, sem autor gravado.
  papel         text not null check (papel in ('proprio','concorrente','creator','busca')),
  -- conta profissional cadastrada, ou veiculo (news). Nunca pessoa fisica.
  conta         text,
  url           text,
  texto         text,
  publicado_em  timestamptz,
  metricas      jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);
create index listening_item_rodada_idx on public.listening_item (rodada_id);
create index listening_item_projeto_idx on public.listening_item (projeto_id, fonte);
create index listening_item_tenant_idx on public.listening_item (tenant_id);

create trigger set_tenant_id before insert on public.listening_rodada
  for each row execute function public.listening_tenant_do_projeto();
create trigger set_tenant_id before insert on public.listening_item
  for each row execute function public.listening_tenant_do_projeto();

alter table public.listening_rodada enable row level security;
alter table public.listening_item enable row level security;

-- A planner le e pede rodada (insert, e cancelar a que ainda esta na fila). O
-- worker usa a service role e ignora RLS. Item so e escrito pelo worker.
create policy "tenant_isolation" on public.listening_rodada
  for all to authenticated
  using (tenant_id = (select public.jwt_tenant_id()) or (select public.is_acid_admin()))
  with check (tenant_id = (select public.jwt_tenant_id()) or (select public.is_acid_admin()));

create policy "tenant_read" on public.listening_item
  for select to authenticated
  using (tenant_id = (select public.jwt_tenant_id()) or (select public.is_acid_admin()));
