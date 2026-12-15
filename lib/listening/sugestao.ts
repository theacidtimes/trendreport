import Anthropic from "@anthropic-ai/sdk";
import { normalizarLista } from "./prontidao";

// LEITURA DO MATERIAL DO CLIENTE
//
// O planejamento sobe o briefing e o sistema propõe o que a planner teria de
// digitar: o que entra, o que fica de fora, o que o cliente não quer,
// concorrentes citados, termos e hipóteses. Quem confere é a planner.
//
// Regras que o prompt impõe e `normalizarSugestao` reforça (o schema da tool é
// instrução ao modelo, não garantia do runtime):
//  - só o que o documento diz; campo que o documento não cobre volta vazio;
//  - o que o cliente não quer vai com as palavras do próprio cliente;
//  - concorrentes são marcas, nunca pessoa física;
//  - hipótese é testável pela escuta de redes e nasce como SUGERIDA: só vira
//    palpite da planner quando ela aceita (método da GWM: hipótese registrada
//    antes da coleta, por quem planeja).

export const MODELO_LEITURA = "claude-sonnet-5-5";

export type HipoteseSugerida = { texto: string; a_favor: string; contra: string };

export type Sugestao = {
  escopo_dentro: string;
  escopo_fora: string;
  cliente_nao_quer: string;
  concorrentes: string[];
  termos_busca: string[];
  hipoteses: HipoteseSugerida[];
  resumos: { arquivo: string; resumo: string }[];
};

const corta = (v: unknown, max: number): string =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

const lista = (v: unknown, max: number, tam: number): string[] =>
  Array.isArray(v)
    ? normalizarLista(
        v
          .filter((x): x is string => typeof x === "string")
          .map((x) => x.slice(0, tam))
          .join("\n")
      ).slice(0, max)
    : [];

export function normalizarSugestao(raw: unknown): Sugestao {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  const hipoteses: HipoteseSugerida[] = [];
  if (Array.isArray(r.hipoteses)) {
    for (const h of r.hipoteses) {
      if (!h || typeof h !== "object") continue;
      const o = h as Record<string, unknown>;
      const texto = corta(o.texto, 300);
      if (!texto) continue;
      hipoteses.push({ texto, a_favor: corta(o.a_favor, 300), contra: corta(o.contra, 300) });
      if (hipoteses.length === 6) break;
    }
  }

  const resumos: Sugestao["resumos"] = [];
  if (Array.isArray(r.resumos)) {
    for (const x of r.resumos) {
      if (!x || typeof x !== "object") continue;
      const o = x as Record<string, unknown>;
      const arquivo = corta(o.arquivo, 300);
      const resumo = corta(o.resumo, 1500);
      if (arquivo && resumo) resumos.push({ arquivo, resumo });
    }
  }

  return {
    escopo_dentro: corta(r.escopo_dentro, 1200),
    escopo_fora: corta(r.escopo_fora, 1200),
    cliente_nao_quer: corta(r.cliente_nao_quer, 1200),
    concorrentes: lista(r.concorrentes, 12, 80),
    termos_busca: lista(r.termos_busca, 15, 80),
    hipoteses,
    resumos,
  };
}

const TOOL: Anthropic.Tool = {
  name: "sugerir_estudo",
  description: "Propõe os campos de um estudo de listening a partir do material do cliente.",
  input_schema: {
    type: "object",
    properties: {
      resumos: {
        type: "array",
        description: "Um resumo por arquivo, com as palavras do próprio documento.",
        items: {
          type: "object",
          properties: { arquivo: { type: "string" }, resumo: { type: "string" } },
          required: ["arquivo", "resumo"],
        },
      },
      escopo_dentro: { type: "string", description: "Marca, produtos e linhas que o estudo cobre. Vazio se o documento não diz." },
      escopo_fora: { type: "string", description: "O que o documento deixa de fora (produtos, públicos, territórios). Vazio se não diz." },
      cliente_nao_quer: { type: "string", description: "O que o cliente declaradamente não quer, com as palavras dele. Vazio se não diz." },
      concorrentes: { type: "array", items: { type: "string" }, description: "Marcas concorrentes ou referências citadas. Nunca pessoa física." },
      termos_busca: { type: "array", items: { type: "string" }, description: "Termos que o público usa para falar do assunto, em português." },
      hipoteses: {
        type: "array",
        description: "De 3 a 5 hipóteses testáveis pela escuta de redes sociais, tiradas das teses e tensões do próprio documento.",
        items: {
          type: "object",
          properties: {
            texto: { type: "string", description: "Uma frase." },
            a_favor: { type: "string", description: "O que, aparecendo nas redes, contaria a favor." },
            contra: { type: "string", description: "O que contaria contra." },
          },
          required: ["texto", "a_favor", "contra"],
        },
      },
    },
    required: ["resumos", "escopo_dentro", "escopo_fora", "cliente_nao_quer", "concorrentes", "termos_busca", "hipoteses"],
  },
};

const SYSTEM = `Você ajuda uma planner de agência a abrir um estudo de social listening sobre uma marca.
Leia o material do cliente e preencha a ferramenta.

Regras:
- Use só o que o material diz. Campo que o material não cobre volta vazio (string vazia ou lista vazia). Nunca complete com o que "costuma ser".
- "cliente_nao_quer": cite as palavras do próprio cliente, sem suavizar e sem reinterpretar.
- "concorrentes": só marcas ou produtos concorrentes citados. Nunca pessoa física, nem nome nem @.
- "hipoteses": palpites que a escuta de Instagram, TikTok, X e fóruns conseguiria confirmar ou desmentir. Parta das teses, tensões e promessas do próprio material. Nada de sugestão de criativo ou de campanha.
- "resumos": um por arquivo, em até 5 linhas, fiel ao documento.
- Escreva em português do Brasil.`;

let _client: Anthropic | null = null;
const client = () => (_client ??= new Anthropic());

export type ArquivoLeitura =
  | { nome: string; tipo: "pdf"; base64: string }
  | { nome: string; tipo: "texto"; texto: string };

export type ContextoMarca = { marca: string; objetivo: string | null; produto?: string; tom?: string };

export async function lerMaterialComIA(
  arquivos: ArquivoLeitura[],
  ctx: ContextoMarca
): Promise<{ sugestao: Sugestao; tokensIn: number; tokensOut: number }> {
  const content: Anthropic.ContentBlockParam[] = [];
  for (const a of arquivos) {
    content.push({ type: "text", text: `Arquivo: ${a.nome}` });
    if (a.tipo === "pdf") {
      content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: a.base64 } });
    } else {
      content.push({ type: "text", text: a.texto.slice(0, 120_000) });
    }
  }
  content.push({
    type: "text",
    text:
      `Marca: ${ctx.marca}\n` +
      (ctx.objetivo ? `Objetivo do estudo: ${ctx.objetivo}\n` : "") +
      (ctx.produto ? `Produto (DNA da marca): ${ctx.produto}\n` : "") +
      (ctx.tom ? `Tom (DNA da marca): ${ctx.tom}\n` : "") +
      "\nPreencha a ferramenta com base nos arquivos acima.",
  });

  const res = await client().messages.create({
    model: MODELO_LEITURA,
    max_tokens: 4000,
    system: SYSTEM,
    tools: [TOOL],
    tool_choice: { type: "tool", name: TOOL.name },
    messages: [{ role: "user", content }],
  });

  const bloco = res.content.find((c) => c.type === "tool_use");
  if (!bloco || bloco.type !== "tool_use") throw new Error("A IA não devolveu a leitura do material.");
  return {
    sugestao: normalizarSugestao(bloco.input),
    tokensIn: res.usage.input_tokens,
    tokensOut: res.usage.output_tokens,
  };
}
