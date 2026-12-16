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
export type FonteColeta = "instagram" | "tiktok" | "youtube" | "news" | "reddit";
/** Tarefas de comentários: os itens que elas gravam são da rede de origem, com metricas.tipo = "comentario". */
export type FonteTarefa = FonteColeta | "tiktok_comentarios" | "youtube_comentarios";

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
export const VIDEOS_POR_BUSCA = 30;
export const MAX_PERFIS = 25;
export const MAX_BUSCAS_TIKTOK = 10;
export const MAX_CONSULTAS_NEWS = 3;
export const MAX_TERMOS_REDDIT = 2; // o Reddit por busca estourou 420s com 4 termos
export const USD_POR_COMENTARIO_TIKTOK = 0.00075;
export const VIDEOS_COM_COMENTARIO = 20;
export const COMENTARIOS_POR_VIDEO = 25;
export const MIN_COMENTARIOS_VIDEO = 10; // vídeo com menos que isso não rende conversa
export const JANELA_DIAS_NEWS = 120;
const MIN_POR_ENTRADA = 5;
// YouTube: preços da página dos actors (16/12/2026), arredondados para cima.
export const USD_POR_VIDEO_YOUTUBE = 0.004;
export const USD_POR_COMENTARIO_YOUTUBE = 0.0015;
export const VIDEOS_POR_BUSCA_YOUTUBE = 10;
export const MAX_BUSCAS_YOUTUBE = 6;
export const VIDEOS_COM_COMENTARIO_YOUTUBE = 10;
export const COMENTARIOS_POR_VIDEO_YOUTUBE = 40;

export type Tarefa = {
  fonte: FonteTarefa;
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
export function estimarYouTube(buscas: number, porBusca: number) {
  return buscas ? USD_POR_RUN + buscas * porBusca * USD_POR_VIDEO_YOUTUBE : 0;
}
export function estimarComentariosYouTube(videos: number, porVideo: number) {
  return videos ? USD_POR_RUN + videos * porVideo * USD_POR_COMENTARIO_YOUTUBE : 0;
}
export function estimarNews(consultas: number) {
  return consultas * (USD_POR_RUN + USD_POR_CONSULTA_NEWS);
}
export function estimarComentarios(videos: number, porVideo: number) {
  return videos ? USD_POR_RUN + videos * porVideo * USD_POR_COMENTARIO_TIKTOK : 0;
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
  // no YouTube a busca é por frase: hashtag traz pouco
  const buscasYouTube = termos.slice(0, MAX_BUSCAS_YOUTUBE);
  const consultasNews = termos.slice(0, MAX_CONSULTAS_NEWS);
  const termosReddit = termosRedditTema({ social: termos, news: [], adjacent: [] }).slice(0, MAX_TERMOS_REDDIT);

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
  if (buscasTikTok.length) {
    tarefas.push({
      fonte: "tiktok_comentarios",
      rotulo: "TikTok: comentários dos vídeos mais comentados",
      entradas: [`até ${VIDEOS_COM_COMENTARIO} vídeos relevantes da busca acima`],
      limite: COMENTARIOS_POR_VIDEO,
      estimativaUsd: estimarComentarios(VIDEOS_COM_COMENTARIO, COMENTARIOS_POR_VIDEO),
    });
  }
  if (buscasYouTube.length) {
    tarefas.push({
      fonte: "youtube",
      rotulo: "YouTube: termos",
      entradas: buscasYouTube,
      limite: VIDEOS_POR_BUSCA_YOUTUBE,
      estimativaUsd: estimarYouTube(buscasYouTube.length, VIDEOS_POR_BUSCA_YOUTUBE),
    });
    tarefas.push({
      fonte: "youtube_comentarios",
      rotulo: "YouTube: comentários dos vídeos mais comentados",
      entradas: [`até ${VIDEOS_COM_COMENTARIO_YOUTUBE} vídeos relevantes da busca acima`],
      limite: COMENTARIOS_POR_VIDEO_YOUTUBE,
      estimativaUsd: estimarComentariosYouTube(VIDEOS_COM_COMENTARIO_YOUTUBE, COMENTARIOS_POR_VIDEO_YOUTUBE),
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
    const PRECO: Partial<Record<FonteTarefa, [number, (n: number, l: number) => number]>> = {
      instagram: [USD_POR_POST_INSTAGRAM, estimarInstagram],
      tiktok: [USD_POR_VIDEO_TIKTOK, estimarTikTok],
      youtube: [USD_POR_VIDEO_YOUTUBE, estimarYouTube],
    };
    const variaveis = tarefas.filter((t) => PRECO[t.fonte]);
    const fixo = soma(tarefas.filter((t) => !variaveis.includes(t))) + variaveis.length * USD_POR_RUN;
    const cheio = variaveis.reduce((a, t) => a + t.entradas.length * t.limite * PRECO[t.fonte]![0], 0);
    if (cheio > 0 && teto > fixo) {
      const f = Math.min(1, (teto - fixo) / cheio);
      for (const t of variaveis) {
        t.limite = Math.max(MIN_POR_ENTRADA, Math.floor(t.limite * f));
        t.estimativaUsd = PRECO[t.fonte]![1](t.entradas.length, t.limite);
      }
    }
  }
  // 2) Ainda passa: tira as fontes de menor prioridade, de trás para frente.
  for (const fonte of ["reddit", "youtube_comentarios", "tiktok_comentarios", "news", "youtube", "tiktok", "instagram"] as const) {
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

// Busca aberta do TikTok traz muito vídeo sem relação com o assunto. Marcamos
// (não apagamos) o que não fala de bronze/sol/proteção/beleza, e só o marcado
// relevante entra na escolha dos vídeos para coletar comentários.
const RE_TEMA = /bronz|\bsol\b|solar|protetor|ver[aã]o|glow|marquinha|areia|oleos|toque seco|autobronz|fps/i;
export function ehRelevante(texto: string | null, hashtags: string[] = []) {
  return RE_TEMA.test(`${texto ?? ""} ${hashtags.join(" ")}`);
}

/** @menções dentro de texto de terceiros viram "@usuário" (legenda, comentário). */
export const anonimizarMencoes = (t: string) => t.replace(/@[\p{L}\p{N}_.]+/gu, "@usuário");

export function itemTikTok(raw: RawTikTok, idioma: string, janelaDias: number, agora = Date.now()): ItemColeta | null {
  if (!raw.webVideoUrl || raw.isAd || raw.isSponsored) return null;
  // idioma conhecido e diferente do mercado: é viral gringo que a busca aberta traz
  if (raw.textLanguage && raw.textLanguage !== idioma) return null;
  const quando = data(raw.createTimeISO);
  // O filtro de data do actor está desativado na origem (ver fetchTikTok).
  if (quando && (agora - new Date(quando).getTime()) / 86_400_000 > janelaDias) return null;
  const texto = cortar(raw.text && anonimizarMencoes(raw.text));
  const hashtags = (raw.hashtags ?? []).map((h) => h.name).filter((n): n is string => !!n).slice(0, 30);
  return {
    fonte: "tiktok",
    papel: "busca",
    conta: null, // autor de vídeo de busca não é gravado
    url: raw.webVideoUrl,
    texto,
    publicado_em: quando,
    metricas: limpar({
      tipo: "video",
      relevante: ehRelevante(texto, hashtags),
      views: num(raw.playCount),
      curtidas: num(raw.diggCount),
      comentarios: num(raw.commentCount),
      compartilhamentos: num(raw.shareCount),
      duracao_s: num(raw.videoMeta?.duration),
      hashtags,
      som: raw.musicMeta?.musicName,
      som_original: raw.musicMeta?.musicOriginal,
    }),
  };
}

export type RawComentarioTikTok = {
  text?: string;
  createTimeISO?: string;
  diggCount?: number;
  replyCommentTotal?: number;
  videoWebUrl?: string;
  submittedVideoUrl?: string;
};

/**
 * Comentário de vídeo. Privacidade: o autor do comentário (uniqueId, uid,
 * avatar) nunca é lido, e @menções dentro do texto viram "@usuário".
 */
export function itemComentarioTikTok(raw: RawComentarioTikTok): ItemColeta | null {
  const texto = cortar(anonimizarMencoes(raw.text ?? ""), 600);
  // comentário de 1 palavra ("kkkk", "lindo") não é relato
  if (!texto || texto.length < 12) return null;
  const video = raw.videoWebUrl ?? raw.submittedVideoUrl ?? null;
  if (!video) return null;
  return {
    fonte: "tiktok",
    papel: "busca",
    conta: null,
    url: video,
    texto,
    publicado_em: data(raw.createTimeISO),
    metricas: limpar({
      tipo: "comentario",
      curtidas: num(raw.diggCount),
      respostas: num(raw.replyCommentTotal),
    }),
  };
}

// ── YouTube ─────────────────────────────────────────────────────────────────

export type RawYouTube = {
  error?: string;
  title?: string;
  text?: string; // descrição do vídeo
  url?: string;
  date?: string; // "2026-11-21" no vídeo único, "3 weeks ago" na busca
  viewCount?: number;
  likes?: number;
  commentsCount?: number;
  duration?: string;
  type?: string;
};

const DIAS_POR_UNIDADE: Record<string, number> = { second: 0, minute: 0, hour: 0, day: 1, week: 7, month: 30, year: 365 };

/** Data ISO ou relativa em inglês ("3 weeks ago"). null quando não dá para saber. */
export function dataYouTube(v: unknown, agora = Date.now()): string | null {
  if (typeof v !== "string") return null;
  const rel = v.match(/(\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago/i);
  if (!rel) return data(v);
  return new Date(agora - Number(rel[1]) * DIAS_POR_UNIDADE[rel[2].toLowerCase()] * 86_400_000).toISOString();
}

const segundos = (v: unknown) =>
  typeof v === "string" && /^\d+(:\d+)+$/.test(v) ? v.split(":").reduce((a, x) => a * 60 + Number(x), 0) : undefined;

/** Vídeo da busca. Privacidade: nome e endereço do canal nunca são lidos. */
export function itemYouTube(raw: RawYouTube, janelaDias: number, agora = Date.now()): ItemColeta | null {
  if (raw.error || !raw.url || !raw.title) return null;
  const quando = dataYouTube(raw.date, agora);
  if (quando && (agora - new Date(quando).getTime()) / 86_400_000 > janelaDias) return null;
  const texto = cortar(anonimizarMencoes([raw.title, raw.text?.slice(0, 300)].filter(Boolean).join(". ")));
  return {
    fonte: "youtube",
    papel: "busca",
    conta: null,
    url: raw.url,
    texto,
    publicado_em: quando,
    metricas: limpar({
      tipo: "video",
      // só o título decide: descrição de vídeo vem cheia de link de loja
      relevante: ehRelevante(raw.title),
      views: num(raw.viewCount),
      curtidas: num(raw.likes),
      comentarios: num(raw.commentsCount),
      duracao_s: segundos(raw.duration),
    }),
  };
}

export type RawComentarioYouTube = {
  comment?: string;
  voteCount?: number;
  replyCount?: number;
  pageUrl?: string;
};

/** Comentário de vídeo do YouTube. O autor nunca é lido e @menções viram "@usuário". */
export function itemComentarioYouTube(raw: RawComentarioYouTube): ItemColeta | null {
  const texto = cortar(anonimizarMencoes(raw.comment ?? ""), 600);
  if (!texto || texto.length < 12 || !raw.pageUrl) return null;
  return {
    fonte: "youtube",
    papel: "busca",
    conta: null,
    url: raw.pageUrl,
    texto,
    publicado_em: null, // o actor não informa a data do comentário
    metricas: limpar({ tipo: "comentario", curtidas: num(raw.voteCount), respostas: num(raw.replyCount) }),
  };
}

/** Os vídeos relevantes e mais comentados da própria rodada: de onde vêm os comentários. */
export function videosParaComentarios(
  itens: ItemColeta[],
  max = VIDEOS_COM_COMENTARIO,
  fonte: "tiktok" | "youtube" = "tiktok"
): string[] {
  return (
    itens
      .filter((i) => i.fonte === fonte && i.metricas.tipo === "video" && i.metricas.relevante === true && i.url)
      .map((i) => ({ url: i.url as string, c: i.metricas.comentarios, v: Number(i.metricas.views ?? 0) }))
      // a busca do YouTube nem sempre traz a contagem: sem ela, vale a audiência
      .filter((v) => (v.c === undefined ? fonte === "youtube" : Number(v.c) >= MIN_COMENTARIOS_VIDEO))
      .sort((a, b) => Number(b.c ?? 0) - Number(a.c ?? 0) || b.v - a.v)
      .slice(0, max)
      .map((v) => v.url)
  );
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
    texto: cortar(raw.title && anonimizarMencoes(raw.title)),
    publicado_em: data(raw.createdAt),
    metricas: limpar({
      comunidade: raw.communityName,
      votos: num(raw.upVotes),
      comentarios: num(raw.numberOfComments),
    }),
  };
}
