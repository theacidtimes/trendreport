# Módulo Listening (DNA de quem compra) no Faro

Decidido em 15/12/2026, com o Bruno. Piloto: **Australian Gold** (id `75215d40-8cfb-4133-bf05-676c17923911`). A GWM (estudo de nov/2026, `~/fashionreport`) é a base de comparação.

## O que é
Estudo de listening **sob demanda**, por marca. O planejamento alimenta o sistema (briefing, material do cliente, hipóteses, fontes, teto de custo) e só então a coleta roda. O entregue é um site por marca, no padrão do "Novo Luxo": título como conclusão, evidência embaixo, capítulo final "o que foi coletado e até onde dá para confiar".

Origem do método: skill `dna-de-quem-compra` (`~/fashionreport/skills/`), etapas 0 a 12. Este módulo vira as etapas 1 a 4 em tela.

## Decisões
- **Sob demanda.** Sem cadência semanal e sem cron.
- **Portão de prontidão bloqueia.** O botão "Rodar" só libera com o mínimo preenchido. Cada item opcional pode ser **declarado** ("não há material", "não há hipótese", "nada fica de fora", "o cliente não restringe nada", "sem concorrentes"). Declarar conta como preenchido e fica registrado.
- **Implicação para a agência no fim de cada leitura** só dentro do listening (o skill pede). O report do Faro continua sem sugerir criativo. Premissa minha, ainda sem resposta explícita do Bruno.
- **Ninguém identificado.** Só contas profissionais (canais, lojas, criadores) podem ser nomeadas. Nada de @ ou rosto de pessoa física no banco.
- **Custo aprovado antes.** Teto padrão US$ 20, aprovação explícita registrada.

## Fases
1. **Alimentação e portão** (esta fatia): migration `0052`, módulo `listening`, regra de prontidão com teste, telas de projeto.
2. **Material do cliente:** extração e resumo de PDF, docx e deck, com as palavras do próprio cliente.
3. **Rodada:** orçamento por fonte, coleta pelos actors de `lib/apify.ts`, aprovação, custo real contra o teto, acervo.
4. **Leitura:** síntese por IA (oficial × observado, públicos, vozes, hipóteses com veredito) e o site com as abas Leitura, Público, Formatos e Hipóteses.
5. **Publicação** por link público, no padrão dos reports.

## Pendências
- Migration `0052` escrita e **não aplicada** (migrations do Supabase são manuais, ok a cada aplicação).
- Upload de PDF/docx é novo: bucket privado `listening-material`.
- Piloto precisa de perfis e concorrentes definidos pelo planejamento (a lista de influenciadoras do Briefing 27 AG é ponto de partida).
