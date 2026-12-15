// COLETA DO LISTENING: o plano (o que rodar e quanto custa) e a normalização do
// que volta da Apify. Puro e sem rede: é a parte que decide gasto e privacidade,
// então é a parte que tem teste. A execução (rede, banco) fica em rodar.ts.
//
// Dois cuidados que vêm do método e não podem se perder:
//  1. O teto aprovado pela planner é um teto de verdade. O plano é encolhido
//     para caber nele ANTES de rodar, e a execução confere o gasto real a cada
//     tarefa.
//  2. Ninguém é identificado. Só entram nomes de contas que a própria planner
//     cadastrou. Autor de vídeo de busca, de post de Reddit etc. não é gravado.

import { inputRedditTema, termosRedditTema } from "../apify";
import type { Fontes } from "./prontidao";

export type Papel = "proprio" | "concorrente" | "creator" | "busca";
export type FonteColeta = "instagram" | "tiktok" | "news" | "reddit";

// ESTIMATIVAS, não preço de tabela. Servem para (a) mostrar à planner quanto a
// rodada deve custar antes de aprovar e (b) encolher o plano quando passa do
// teto. O custo que vale é o real, lido da Apify depois de cada run. Valores
// deliberadamente para cima: errar para cima só deixa o plano mais curto.
export const USD_POR_POST_INSTAGRAM = 0.003;
export const USD_POR_VIDEO_TIKTOK = 0.006; // medido: lib/apify.ts, fetchTikTok
export const USD_POR_ITEM_REDDIT = 0.0038; // medido: lib/apify.ts, fetchNews/Reddit
export const USD_POR_CONSULTA_NEWS = 0.02;
// A Apify cobra a taxa de start por run, até em run que falha (visto: US$ 0,04).
export const USD_POR_RUN = 0.05;

export const POSTS_POR_PERFIL = 30;
export const VIDEOS_POR_BUSCA = 20;
export const MAX_PERFIS = 25;
export const MAX_BUSCAS_TIKTOK = 10;
export const MAX_CONSULTAS_NEWS = 3;
const MIN_POR_ENTRADA = 5;

export type Tarefa = {
  fonte: FonteColeta;
  rotulo: string;
  /** perfis (instagram) ou termos (demais). */
  entradas: string[];
  /** posts por perfil, vídeos por busca; nas outras fontes é informativo. */
  limite: number;
  estimativaUsd: number;
  /** só instagram: handle → papel. */
  papeis?: Record<string, Exclude<Papel, "busca">>;
};

export type Plano = {
  tarefas: Tarefa[];
  estimativaUsd: number;
  /** o plano foi encolhido para caber no teto. */
  reduzido: boolean;
  /** o que ficou de fora por falta de teto. */
  omitidas: string[];
};

// Handle de Instagram: letras, números, ponto e sublinhado. O que não tem essa
// cara (ex.: "sol de janeiro") é nome de marca, e nome não vira perfil, porque
// raspar a conta errada seria raspar a conta de outra pessoa.
export const ehHandle = (v: string) => /^[a-z0-9._]{2,30}$/.test(v);

const unicos = (xs: string[]) => {
  const vistos = new Set<string>();
  return xs.filter((x) => {
    const k = x.toLowerCase();
    if (!x || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
};

export function perfisDoEstudo(fontes: Fontes): Record<string, Exclude<Papel, "busca">> {
  const mapa: Record<string, Exclude<Papel, "busca">> = {};
  // Se o mesmo perfil aparece em duas listas, vale a mais "de casa".
  const ordem: [string[] | undefined, Exclude<Papel, "busca">][] = [
    [fontes.perfis_proprios, "proprio"],
    [fontes.concorrentes, "concorrente"],
    [fontes.creators, "creator"],
  ];
  for (const [lista, papel] of ordem) {
    for (const v of lista ?? []) {
      if (ehHandle(v) && !(v in mapa)) mapa[v] = papel;
    }
  }
  return mapa;
}

/** Termos de busca de marca do DNA (o que a coleta usa quando a planner não cadastrou nenhum). */
export function termosDoDNA(yaml: unknown): string[] {
  const t = (yaml as { termos_busca?: unknown } | null)?.termos_busca;
  return Array.isArray(t) ? t.filter((x): x is string => typeof x === "string" && !!x.trim()) : [];
}

/** Termos de busca: o que a planner cadastrou; vazio cai nos termos do DNA. */
export function termosDoEstudo(fontes: Fontes, termosDNA: string[]) {
  const proprios = unicos([
    ...(fontes.termos_busca ?? []),
    // concorrente escrito como nome (não é handle) vira termo de busca
    ...[...(fontes.concorrentes ?? []), ...(fontes.perfis_proprios ?? [])].filter((v) => !ehHandle(v)),
  ]);
  const base = proprios.length ? proprios : unicos(termosDNA).slice(0, 6);
  const hashtags = unicos((fontes.hashtags ?? []).map((h) => `#${h.replace(/^#+/, "")}`));
  return { termos: base, hashtags };
}

export function estimarInstagram(perfis: number, porPerfil: number) {
  return perfis ? USD_POR_RUN + perfis * porPerfil * USD_POR_POST_INSTAGRAM : 0;
}
export function estimarTikTok(buscas: number, porBusca: number) {
  return buscas ? USD_POR_RUN + buscas * porBusca * USD_POR_VIDEO_TIKTOK : 0;
}
export function estimarNews(consultas: number) {
  return consultas * (USD_POR_RUN + USD_POR_CONSULTA_NEWS);
}
export function estimarReddit(termos: string[]) {
  if (!termos.length) return 0;
  const maxItems = Number(inputRedditTema(termos).maxItems) || 0;
  return USD_POR_RUN + maxItems * USD_POR_ITEM_REDDIT;
}

const soma = (ts: Tarefa[]) => ts.reduce((a, t) => a + t.estimativaUsd, 0);
const arred = (n: number) => Math.round(n * 100) / 100;

export function montarPlano(args: { fontes: Fontes; termosDNA: string[]; tetoUsd: number }): Plano {
  const { fontes, termosDNA, tetoUsd } = args;
  const papeis = perfisDoEstudo(fontes);
  const perfis = Object.keys(papeis).slice(0, MAX_PERFIS);
  const { termos, hashtags } = termosDoEstudo(fontes, termosDNA);
  const buscasTikTok = [...hashtags, ...termos].slice(0, MAX_BUSCAS_TIKTOK);
  const consultasNews = termos.slice(0, MAX_CONSULTAS_NEWS);
  const termosReddit = termosRedditTema({ social: termos, news: [], adjacent: [] });

  const tarefas: Tarefa[] = [];
  if (perfis.length) {
    tarefas.push({
      fonte: "instagram",
      rotulo: "Instagram: perfis cadastrados",
      entradas: perfis,
      limite: POSTS_POR_PERFIL,
      estimativaUsd: estimarInstagram(perfis.length, POSTS_POR_PERFIL),
      papeis: Object.fromEntries(perfis.map((p) => [p, papeis[p]])),
    });
  }
  if (buscasTikTok.length) {
    tarefas.push({
      fonte: "tiktok",
      rotulo: "TikTok: termos e hashtags",
      entradas: buscasTikTok,
      limite: VIDEOS_POR_BUSCA,
      estimativaUsd: estimarTikTok(buscasTikTok.length, VIDEOS_POR_BUSCA),
    });
  }
  if (consultasNews.length) {
    tarefas.push({
      fonte: "news",
      rotulo: "Notícias",
      entradas: consultasNews,
      limite: 1,
      estimativaUsd: estimarNews(consultasNews.length),
    });
  }
  if (termosReddit.length) {
    tarefas.push({
      fonte: "reddit",
      rotulo: "Reddit: conversa por tema",
      entradas: termosReddit,
      limite: 1,
      estimativaUsd: estimarReddit(termosReddit),
    });
  }

  let reduzido = false;
  const omitidas: string[] = [];
  const teto = Math.max(0, tetoUsd);

  // 1) Encolhe o variável (posts e vídeos por entrada) até caber.
  if (soma(tarefas) > teto) {
    reduzido = true;
    const variaveis = tarefas.filter((t) => t.fonte === "instagram" || t.fonte === "tiktok");
    const fixo = soma(tarefas.filter((t) => !variaveis.includes(t))) + variaveis.length * USD_POR_RUN;
    const preco = (t: Tarefa) => (t.fonte === "instagram" ? USD_POR_POST_INSTAGRAM : USD_POR_VIDEO_TIKTOK);
    const cheio = variaveis.reduce((a, t) => a + t.entradas.length * t.limite * preco(t), 0);
    if (cheio > 0 && teto > fixo) {
      const f = Math.min(1, (teto - fixo) / cheio);
      for (const t of variaveis) {
        t.limite = Math.max(MIN_POR_ENTRADA, Math.floor(t.limite * f));
        t.estimativaUsd =
          t.fonte === "instagram"
            ? estimarInstagram(t.entradas.length, t.limite)
            : estimarTikTok(t.entradas.length, t.limite);
      }
    }
  }
  // 2) Ainda passa: tira as fontes de menor prioridade, de trás para frente.
  for (const fonte of ["reddit", "news", "tiktok", "instagram"] as const) {
    if (soma(tarefas) <= teto) break;
    const i = tarefas.findIndex((t) => t.fonte === fonte);
    if (i >= 0) {
      omitidas.push(tarefas[i].rotulo);
      tarefas.splice(i, 1);
      reduzido = true;
    }
  }

  tarefas.forEach((t) => (t.estimativaUsd = arred(t.estimativaUsd)));
  return { tarefas, estimativaUsd: arred(soma(tarefas)), reduzido, omitidas };
}

/** Pode rodar a próxima tarefa sem estourar o teto? (conferido com o gasto REAL) */
export function cabeNoTeto(gastoUsd: number, tetoUsd: number, tarefa: Tarefa) {
  // Metade da estimativa: a estimativa é para cima de propósito, e a Apify ainda
  // recebe o teto de cobrança do run. Só barra quando já não há folga razoável.
  return gastoUsd + tarefa.estimativaUsd * 0.5 <= tetoUsd;
}

// ── O que volta da Apify ────────────────────────────────────────────────────

export type ItemColeta = {
  fonte: FonteColeta;
  papel: Papel;
  conta: string | null;
  url: string | null;
  texto: string | null;
  publicado_em: string | null;
  metricas: Record<string, unknown>;
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined);
const data = (v: unknown) => {
  if (typeof v !== "string" || !v) return null;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};
const cortar = (v: unknown, n = 2000) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);
const limpar = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export type RawInstagram = {
  error?: string;
  caption?: string;
  likesCount?: number;
  commentsCount?: number;
  url?: string;
  ownerUsername?: string;
  type?: string;
  timestamp?: string;
  hashtags?: string[];
};

export function itemInstagram(raw: RawInstagram, papeis: Record<string, Exclude<Papel, "busca">>): ItemColeta | null {
  if (raw.error) return null;
  const conta = (raw.ownerUsername ?? "").toLowerCase();
  // Só vale o que veio de um perfil cadastrado: é a fronteira de privacidade.
  const papel = papeis[conta];
  if (!papel) return null;
  return {
    fonte: "instagram",
    papel,
    conta,
    url: raw.url ?? null,
    texto: cortar(raw.caption),
    publicado_em: data(raw.timestamp),
    metricas: limpar({
      curtidas: num(raw.likesCount), // o Instagram devolve -1 quando o perfil esconde
      comentarios: num(raw.commentsCount),
      formato: raw.type,
      hashtags: raw.hashtags?.slice(0, 30),
    }),
  };
}

export type RawTikTok = {
  text?: string;
  textLanguage?: string;
  webVideoUrl?: string;
  createTimeISO?: string;
  diggCount?: number;
  playCount?: number;
  commentCount?: number;
  shareCount?: number;
  isAd?: boolean;
  isSponsored?: boolean;
  hashtags?: { name?: string }[];
  musicMeta?: { musicName?: string; musicOriginal?: boolean };
  videoMeta?: { duration?: number };
};

export function itemTikTok(raw: RawTikTok, idioma: string, janelaDias: number, agora = Date.now()): ItemColeta | null {
  if (!raw.webVideoUrl || raw.isAd || raw.isSponsored) return null;
  // idioma conhecido e diferente do mercado: é viral gringo que a busca aberta traz
  if (raw.textLanguage && raw.textLanguage !== idioma) return null;
  const quando = data(raw.createTimeISO);
  // O filtro de data do actor está desativado na origem (ver fetchTikTok).
  if (quando && (agora - new Date(quando).getTime()) / 86_400_000 > janelaDias) return null;
  return {
    fonte: "tiktok",
    papel: "busca",
    conta: null, // autor de vídeo de busca não é gravado
    url: raw.webVideoUrl,
    texto: cortar(raw.text),
    publicado_em: quando,
    metricas: limpar({
      views: num(raw.playCount),
      curtidas: num(raw.diggCount),
      comentarios: num(raw.commentCount),
      compartilhamentos: num(raw.shareCount),
      duracao_s: num(raw.videoMeta?.duration),
      hashtags: (raw.hashtags ?? []).map((h) => h.name).filter((n): n is string => !!n).slice(0, 30),
      som: raw.musicMeta?.musicName,
      som_original: raw.musicMeta?.musicOriginal,
    }),
  };
}

export function itemNews(raw: { title?: string; link?: string; source?: string; snippet?: string; date?: string }): ItemColeta | null {
  if (!raw.link || !raw.title) return null;
  return {
    fonte: "news",
    papel: "busca",
    conta: cortar(raw.source, 200), // veículo, não pessoa
    url: raw.link,
    texto: cortar([raw.title, raw.snippet].filter(Boolean).join(". ")),
    publicado_em: data(raw.date),
    metricas: {},
  };
}

export function itemReddit(raw: {
  title?: string;
  url?: string;
  communityName?: string;
  upVotes?: number;
  numberOfComments?: number;
  createdAt?: string;
}): ItemColeta | null {
  if (!raw.url || !raw.title) return null;
  return {
    fonte: "reddit",
    papel: "busca",
    conta: null, // autor não é gravado
    url: raw.url,
    texto: cortar(raw.title),
    publicado_em: data(raw.createdAt),
    metricas: limpar({
      comunidade: raw.communityName,
      votos: num(raw.upVotes),
      comentarios: num(raw.numberOfComments),
    }),
  };
}
