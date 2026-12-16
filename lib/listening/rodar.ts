// EXECUÇÃO DA RODADA DE COLETA do listening. Roda no worker da fila (GitHub
// Actions), com a service role: o app só escreve a rodada em 'na_fila'.
//
// Regras:
//  - Tarefa a tarefa, em ordem de prioridade. Antes de cada uma confere o gasto
//    REAL contra o teto congelado na rodada; a Apify ainda recebe o teto de
//    cobrança do run (maxTotalChargeUsd).
//  - Uma tarefa que falha não derruba as outras: fica no log com o motivo.
//  - Custo de cada run entra em custos_uso (origem 'listening') na hora, para o
//    painel de custos fechar com a fatura mesmo se o job morrer no meio.

import {
  fetchNews,
  fetchRedditTema,
  runActor,
  type ApifyRunLog,
} from "../apify";
import { registrarCustos } from "../custos";
import { mercadoDaMarca } from "../mercados";
import type { MarcaKnowledge } from "../types";
import {
  JANELA_DIAS_NEWS,
  USD_POR_RUN,
  cabeNoTeto,
  itemComentarioTikTok,
  itemComentarioYouTube,
  itemYouTube,
  VIDEOS_COM_COMENTARIO_YOUTUBE,
  itemInstagram,
  itemNews,
  itemReddit,
  itemTikTok,
  type ItemColeta,
  type Plano,
  type RawComentarioTikTok,
  type RawComentarioYouTube,
  type RawYouTube,
  type RawInstagram,
  type RawTikTok,
  type Tarefa,
  videosParaComentarios,
} from "./coleta";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SupabaseLike = any;

// Janela de conteúdo que interessa a um estudo de marca. O trend report olha
// 7 dias; o listening olha o semestre.
const JANELA_DIAS_TIKTOK = 180;
// vídeo de YouTube envelhece mais devagar, e o estudo compara com verões anteriores
const JANELA_DIAS_YOUTUBE = 730;
const LOTE_INSERT = 200;

export type EntradaLog = {
  fonte: string;
  rotulo: string;
  estado: "ok" | "pulada" | "falhou";
  itens: number;
  custoUsd: number;
  detalhe?: string;
};

const arred4 = (n: number) => Math.round(n * 10000) / 10000;

async function executarTarefa(
  t: Tarefa,
  ctx: {
    mercado: ReturnType<typeof mercadoDaMarca>;
    restanteUsd: number;
    log: ApifyRunLog;
    /** o que as tarefas anteriores desta rodada já trouxeram (comentários dependem dos vídeos). */
    anteriores: ItemColeta[];
  }
): Promise<ItemColeta[]> {
  const { mercado, restanteUsd, log, anteriores } = ctx;
  const maxChargeUsd = Math.max(USD_POR_RUN, Math.min(restanteUsd, t.estimativaUsd * 2));

  if (t.fonte === "instagram") {
    const raw = await runActor<RawInstagram>(
      "apify~instagram-scraper",
      {
        directUrls: t.entradas.map((u) => `https://www.instagram.com/${u}/`),
        resultsType: "posts",
        resultsLimit: t.limite,
      },
      { fonte: "instagram", log, maxChargeUsd }
    );
    return raw.map((r) => itemInstagram(r, t.papeis ?? {})).filter((i): i is ItemColeta => !!i);
  }

  if (t.fonte === "tiktok") {
    const raw = await runActor<RawTikTok>(
      "clockworks~tiktok-scraper",
      {
        searchQueries: t.entradas,
        searchSection: "/video",
        resultsPerPage: t.limite,
        // Mesmo que o actor ignore hoje (ver fetchTikTok), a recência real é o
        // corte em itemTikTok. Este campo só vale quando o actor destravar.
        videoSearchSorting: "MOST_RELEVANT",
        proxyCountryCode: mercado.tiktokProxy,
      },
      { fonte: "tiktok", log, maxChargeUsd }
    );
    return raw
      .map((r) => itemTikTok(r, mercado.idioma, JANELA_DIAS_TIKTOK))
      .filter((i): i is ItemColeta => !!i);
  }

  if (t.fonte === "tiktok_comentarios") {
    const videos = videosParaComentarios(anteriores);
    if (!videos.length) return []; // nenhum vídeo elegível: não paga nem o start do run
    const raw = await runActor<RawComentarioTikTok>(
      "clockworks~tiktok-comments-scraper",
      {
        postURLs: videos,
        commentsPerPost: t.limite,
        topLevelCommentsPerPost: t.limite,
        maxRepliesPerComment: 0,
      },
      { fonte: "tiktok", log, maxChargeUsd }
    );
    return raw.map(itemComentarioTikTok).filter((i): i is ItemColeta => !!i);
  }

  if (t.fonte === "youtube") {
    const raw = await runActor<RawYouTube>(
      "streamers~youtube-scraper",
      { searchQueries: t.entradas, maxResults: t.limite, maxResultsShorts: 0, maxResultStreams: 0 },
      { fonte: "youtube", log, maxChargeUsd }
    );
    return raw.map((r) => itemYouTube(r, JANELA_DIAS_YOUTUBE)).filter((i): i is ItemColeta => !!i);
  }

  if (t.fonte === "youtube_comentarios") {
    const videos = videosParaComentarios(anteriores, VIDEOS_COM_COMENTARIO_YOUTUBE, "youtube");
    if (!videos.length) return [];
    const raw = await runActor<RawComentarioYouTube>(
      "streamers~youtube-comments-scraper",
      { startUrls: videos.map((url) => ({ url })), maxComments: t.limite },
      { fonte: "youtube", log, maxChargeUsd }
    );
    return raw.map(itemComentarioYouTube).filter((i): i is ItemColeta => !!i);
  }

  if (t.fonte === "news") {
    const itens = await fetchNews(t.entradas, log, mercado, { maxAgeDays: JANELA_DIAS_NEWS, maxPages: 2 });
    return itens.map(itemNews).filter((i): i is ItemColeta => !!i);
  }

  const itens = await fetchRedditTema({ social: t.entradas, news: [], adjacent: [] }, log);
  return itens.map(itemReddit).filter((i): i is ItemColeta => !!i);
}

export async function executarRodada(supabase: SupabaseLike, rodadaId: string): Promise<boolean> {
  // Pega a rodada de forma atômica: dois workers nunca rodam a mesma.
  const { data: rodada } = await supabase
    .from("listening_rodada")
    .update({ status: "rodando", iniciada_em: new Date().toISOString() })
    .eq("id", rodadaId)
    .eq("status", "na_fila")
    .select("id, projeto_id, tenant_id, teto_usd, plano")
    .maybeSingle();
  if (!rodada) {
    console.log(`[LISTENING] rodada ${rodadaId} não está na fila (outro worker pegou ou foi cancelada).`);
    return true;
  }

  const fim = async (patch: Record<string, unknown>, statusProjeto: string) => {
    await supabase
      .from("listening_rodada")
      .update({ ...patch, concluida_em: new Date().toISOString() })
      .eq("id", rodadaId);
    await supabase.from("listening_projeto").update({ status: statusProjeto }).eq("id", rodada.projeto_id);
  };

  try {
    await supabase.from("listening_projeto").update({ status: "rodando" }).eq("id", rodada.projeto_id);

    const { data: projeto } = await supabase
      .from("listening_projeto")
      .select("marca_id, marca:marcas(yaml_conhecimento)")
      .eq("id", rodada.projeto_id)
      .single();
    const k = (projeto?.marca as { yaml_conhecimento?: MarcaKnowledge } | null)?.yaml_conhecimento ?? null;
    const mercado = mercadoDaMarca(k);
    const plano = rodada.plano as Plano;
    const teto = Number(rodada.teto_usd);

    let gasto = 0;
    let total = 0;
    const coletados: ItemColeta[] = [];
    const entradas: EntradaLog[] = [];

    for (const t of plano.tarefas ?? []) {
      if (!cabeNoTeto(gasto, teto, t)) {
        entradas.push({
          fonte: t.fonte,
          rotulo: t.rotulo,
          estado: "pulada",
          itens: 0,
          custoUsd: 0,
          detalhe: `gasto de US$ ${gasto.toFixed(2)} já perto do teto de US$ ${teto.toFixed(2)}`,
        });
        continue;
      }

      const log: ApifyRunLog = [];
      let itens: ItemColeta[] = [];
      let falha: string | undefined;
      try {
        itens = await executarTarefa(t, { mercado, restanteUsd: Math.max(0, teto - gasto), log, anteriores: coletados });
      } catch (e) {
        falha = e instanceof Error ? e.message : String(e);
      }

      // Custo real, mesmo da tarefa que falhou: a Apify cobra o start do run.
      const custo = log.reduce((a, r) => a + (r.custoUsd ?? 0), 0);
      gasto += custo;
      await registrarCustos(
        supabase,
        log
          .filter((r) => r.runId && r.custoUsd !== null)
          .map((r) => ({
            tenantId: rodada.tenant_id,
            marcaId: projeto?.marca_id ?? null,
            origem: "listening" as const,
            provedor: "apify" as const,
            detalhe: r.fonte,
            ref: r.runId as string,
            custoUsd: r.custoUsd as number,
            ocorridoEm: r.startedAt ?? undefined,
          }))
      );

      if (itens.length) {
        const linhas = itens.map((i) => ({ ...i, rodada_id: rodadaId, projeto_id: rodada.projeto_id }));
        for (let j = 0; j < linhas.length; j += LOTE_INSERT) {
          const { error } = await supabase.from("listening_item").insert(linhas.slice(j, j + LOTE_INSERT));
          if (error) throw new Error(`falha ao gravar itens de ${t.fonte}: ${error.message}`);
        }
      }
      total += itens.length;
      coletados.push(...itens);

      const motivo = log.find((r) => r.falha)?.falha;
      const detalhe = falha ?? (motivo ? `${motivo.motivo}: ${motivo.detalhe}` : undefined);
      entradas.push({
        fonte: t.fonte,
        rotulo: t.rotulo,
        estado: falha || (!itens.length && motivo) ? "falhou" : "ok",
        itens: itens.length,
        custoUsd: arred4(custo),
        detalhe,
      });

      // Progresso visível na tela enquanto as outras tarefas rodam.
      await supabase
        .from("listening_rodada")
        .update({ log: entradas, custo_usd: arred4(gasto) })
        .eq("id", rodadaId);
      console.log(`[LISTENING] ${t.fonte}: ${itens.length} item(ns), US$ ${custo.toFixed(4)} (acumulado ${gasto.toFixed(4)}).`);
    }

    const saldo = entradas.some((e) => e.detalhe?.startsWith("saldo"));
    if (!total) {
      await fim(
        {
          status: "falhou",
          log: entradas,
          custo_usd: arred4(gasto),
          erro: saldo
            ? "A conta da Apify recusou a coleta por saldo ou pagamento."
            : "Nenhum item coletado. Veja o detalhe de cada fonte.",
        },
        "falhou"
      );
      return false;
    }
    await fim({ status: "concluida", log: entradas, custo_usd: arred4(gasto) }, "concluido");
    console.log(`[LISTENING] rodada ${rodadaId} concluída: ${total} itens, US$ ${gasto.toFixed(4)} de US$ ${teto.toFixed(2)}.`);
    return true;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[LISTENING] rodada ${rodadaId} falhou: ${msg}`);
    await fim({ status: "falhou", erro: msg.slice(0, 500) }, "falhou");
    return false;
  }
}
