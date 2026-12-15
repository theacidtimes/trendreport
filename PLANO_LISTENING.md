# Módulo Listening (DNA de quem compra) no Faro

Decidido em 15/12/2026, com o Bruno. Piloto: **Australian Gold** (id `75215d40-8cfb-4133-bf05-676c17923911`). A GWM (estudo de nov/2026, `~/fashionreport`) é a base de comparação.

## O que é
Estudo de listening **sob demanda**, por marca. O planejamento alimenta o sistema (briefing, material do cliente, hipóteses, fontes, teto de custo) e só então a coleta roda. O entregue é um site por marca, no padrão do "Novo Luxo": título como conclusão, evidência embaixo, capítulo final "o que foi coletado e até onde dá para confiar".

Origem do método: skill `dna-de-quem-compra` (`~/fashionreport/skills/`), etapas 0 a 12. Este módulo vira as etapas 1 a 4 em tela.

## Decisões
- **Sob demanda.** Sem cadência semanal e sem cron.
- **Portão de prontidão bloqueia, com 4 itens** (enxugado em 15/12/2026, o primeiro desenho com 10 itens ficou pesado): marca com DNA, objetivo do estudo, hipótese (ou declaração de estudo exploratório) e teto de custo aprovado. O resto é recomendado e não trava: material, o que fica de fora, o que o cliente não quer, fontes, concorrentes, prazo.
- **O briefing do cliente preenche o resto.** A planner sobe PDF, texto ou markdown e a IA sugere escopo, restrições, concorrentes, termos e hipóteses. Hipótese sugerida só conta depois que a planner aceita: hipótese é palpite do planejamento, registrado antes da coleta. Pendente: Word, deck e planilha (hoje só PDF, txt e md são lidos).
- **Implicação para a agência no fim de cada leitura** só dentro do listening (o skill pede). O report do Faro continua sem sugerir criativo. Premissa minha, ainda sem resposta explícita do Bruno.
- **Ninguém identificado.** Só contas profissionais (canais, lojas, criadores) podem ser nomeadas. Nada de @ ou rosto de pessoa física no banco.
- **Custo aprovado antes.** Teto padrão US$ 20, aprovação explícita registrada.

## Fases
1. **Alimentação e portão** (feita): migration `0052`, módulo `listening`, regra de prontidão com teste, telas de projeto em 4 passos.
2. **Material do cliente** (feita para PDF, txt e md): migration `0053`, leitura por IA que sugere os campos. Falta docx, deck e planilha, e registrar o custo da leitura em `custos_uso`.
3. **Rodada (feita, 15/12/2026):** migration `0054` (`listening_rodada`, `listening_item`, origem `listening` em `custos_uso`). O botão "Rodar coleta" (passo 4) mostra o plano e a estimativa e É a aprovação do gasto; grava a rodada em `na_fila`. O worker da fila de reports (`scripts/processar-fila.ts`, GitHub Actions) puxa e chama `scripts/listening-rodada.ts` → `lib/listening/rodar.ts`. Fontes: Instagram (perfis cadastrados), TikTok (termos e hashtags), notícias, Reddit por tema. O plano encolhe para caber no teto, cada run recebe `maxTotalChargeUsd`, o custo real é conferido a cada tarefa e vai para `custos_uso`. Só conta cadastrada pela planner tem nome gravado; autor de vídeo de busca e de Reddit não é gravado. Pendente: comentários, YouTube, Instagram por hashtag, praças diferentes do país da marca, e validar os actors contra a Apify real (nada foi rodado ainda).
4. **Leitura:** síntese por IA (oficial × observado, públicos, vozes, hipóteses com veredito) e o site com as abas Leitura, Público, Formatos e Hipóteses.
5. **Publicação** por link público, no padrão dos reports.

## Pendências
- Migration `0052` escrita e **não aplicada** (migrations do Supabase são manuais, ok a cada aplicação).
- Upload de PDF/docx é novo: bucket privado `listening-material`.
- Piloto precisa de perfis e concorrentes definidos pelo planejamento (a lista de influenciadoras do Briefing 27 AG é ponto de partida).
