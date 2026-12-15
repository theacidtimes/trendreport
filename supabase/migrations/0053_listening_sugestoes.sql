-- LISTENING — SUGESTOES DA IA A PARTIR DO MATERIAL DO CLIENTE
--
-- A alimentacao do estudo estava pesada de preencher. O planejamento sobe o
-- briefing do cliente e a IA le e propoe: o que entra, o que fica de fora, o que
-- o cliente nao quer, concorrentes citados e hipoteses. A planner confere.
--
-- Regra que vem do metodo: hipotese e PALPITE do planejamento, registrado antes
-- da coleta. Hipotese que a IA sugere nasce como 'sugerida' e NAO conta no
-- portao ate alguem aceitar (vira 'ativa'). Os campos de texto sugeridos ficam em
-- `sugestao` e so aparecem na tela como pre-preenchimento, marcados; so viram
-- dado do estudo quando a planner salva.

alter table public.listening_projeto
  add column if not exists sugestao jsonb,
  add column if not exists sugerido_em timestamptz;

alter table public.listening_hipotese
  add column if not exists status text not null default 'ativa'
    check (status in ('ativa','sugerida')),
  add column if not exists sugerida_por_ia boolean not null default false;

alter table public.listening_material
  add column if not exists extracao_erro text;
