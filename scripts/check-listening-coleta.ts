import {
  MAX_PERFIS,
  cabeNoTeto,
  ehHandle,
  itemComentarioTikTok,
  itemComentarioYouTube,
  itemYouTube,
  dataYouTube,
  itemInstagram,
  itemNews,
  itemReddit,
  itemTikTok,
  montarPlano,
  videosParaComentarios,
  perfisDoEstudo,
  termosDoDNA,
  termosDoEstudo, anonimizarMencoes } from "../lib/listening/coleta";

// Coleta do listening (15/12/2026): plano, teto e privacidade.
//
// O que se confere aqui é o que custa dinheiro e o que expõe gente:
//  - o plano nunca passa do teto aprovado (encolhe, depois omite fontes);
//  - nome de marca nunca vira perfil (raspar a conta errada seria raspar a
//    conta de uma pessoa);
//  - o que volta da Apify só é gravado se veio de conta cadastrada; autor de
//    vídeo de busca e de post de Reddit nunca é gravado.

let falhas = 0;
const check = (nome: string, ok: boolean, extra?: unknown) => {
  if (!ok) falhas++;
  console.log(`${ok ? "PASS" : "FALHA"}  ${nome}`);
  if (!ok) console.log("   ", JSON.stringify(extra));
};

// ── handle x nome ──
check("handle de instagram é aceito", ehHandle("australiangold.br") && ehHandle("rachelapollonio"));
check("nome de marca (com espaço ou maiúscula) não é handle", !ehHandle("sol de janeiro") && !ehHandle("Sol"));

// ── perfis ──
{
  const m = perfisDoEstudo({
    perfis_proprios: ["australiangold", "sol de janeiro"],
    concorrentes: ["australiangold", "bioderma"],
    creators: ["camilacoutinho", "bioderma"],
  });
  check("mesmo perfil em duas listas vale o mais 'de casa'", m.australiangold === "proprio" && m.bioderma === "concorrente", m);
  check("nome de marca não entra como perfil", !("sol de janeiro" in m), m);
  check("creator entra", m.camilacoutinho === "creator", m);
}

// ── termos ──
{
  const t = termosDoEstudo(
    { termos_busca: ["bronzeado perfeito"], concorrentes: ["sol de janeiro", "bioderma"], hashtags: ["#bronze", "bronze"] },
    ["DNA um"]
  );
  check("nome de concorrente vira termo de busca", t.termos.includes("sol de janeiro") && !t.termos.includes("bioderma"), t);
  check("hashtags saem com # e sem repetir", t.hashtags.length === 1 && t.hashtags[0] === "#bronze", t);
  const vazio = termosDoEstudo({}, ["a", "b", "c", "d", "e", "f", "g", "h"]);
  check("sem termos cadastrados cai nos termos do DNA (até 6)", vazio.termos.length === 6, vazio);
  check("termosDoDNA ignora lixo", termosDoDNA({ termos_busca: ["x", 3, "", "y"] }).join() === "x,y" && termosDoDNA(null).length === 0);
}

// ── plano e teto ──
{
  const fontes = { perfis_proprios: ["australiangold"], concorrentes: ["bioderma"], termos_busca: ["bronzeado", "autobronzeador"], hashtags: ["bronze"] };
  const folgado = montarPlano({ fontes, termosDNA: [], tetoUsd: 100 });
  check("plano folgado tem as 7 tarefas (inclui comentários) e não é reduzido", folgado.tarefas.length === 7 && !folgado.reduzido, folgado);
  check("estimativa é a soma das tarefas", Math.abs(folgado.estimativaUsd - folgado.tarefas.reduce((a, t) => a + t.estimativaUsd, 0)) < 0.05, folgado);

  for (const teto of [20, 3, 1.1, 0.8, 0.5, 0.2]) {
    const p = montarPlano({ fontes, termosDNA: [], tetoUsd: teto });
    check(`teto US$ ${teto}: estimativa (US$ ${p.estimativaUsd}) não passa do teto`, p.estimativaUsd <= teto + 0.001, p);
  }
  const apertado = montarPlano({ fontes, termosDNA: [], tetoUsd: 0.8 });
  check("teto apertado encolhe ou omite e avisa", apertado.reduzido, apertado);
  const semTeto = montarPlano({ fontes, termosDNA: [], tetoUsd: 0 });
  check("teto zero não coleta nada", semTeto.tarefas.length === 0, semTeto);
  const vazio = montarPlano({ fontes: {}, termosDNA: [], tetoUsd: 20 });
  check("sem fonte e sem DNA não há tarefa", vazio.tarefas.length === 0, vazio);
  const soDNA = montarPlano({ fontes: {}, termosDNA: ["Australian Gold"], tetoUsd: 20 });
  check("sem fontes usa o DNA (tiktok, comentários, news, reddit)", soDNA.tarefas.map((t) => t.fonte).join() === "tiktok,tiktok_comentarios,youtube,youtube_comentarios,news,reddit", soDNA);

  const muitos = Object.fromEntries([["perfis_proprios", Array.from({ length: 60 }, (_, i) => `conta${i + 10}`)]]);
  const grande = montarPlano({ fontes: muitos, termosDNA: [], tetoUsd: 500 });
  check(`no máximo ${MAX_PERFIS} perfis por rodada`, grande.tarefas[0].entradas.length === MAX_PERFIS, grande.tarefas[0].entradas.length);

  const t = folgado.tarefas.find((x) => x.fonte === "tiktok")!;
  check("reddit pede no máximo 2 termos", (folgado.tarefas.find((x) => x.fonte === "reddit")?.entradas.length ?? 0) <= 2);
  check("cabe no teto com folga", cabeNoTeto(0, 20, t));
  check("não cabe quando o gasto real já encostou no teto", !cabeNoTeto(19.9, 20, t));
}

// ── privacidade do que volta ──
{
  const papeis = { australiangold: "proprio", bioderma: "concorrente" } as const;
  const ok = itemInstagram({ ownerUsername: "AustralianGold", caption: "Verão", likesCount: -1, commentsCount: 10, url: "u", timestamp: "2026-12-01T10:00:00Z", type: "Image" }, papeis);
  check("post de perfil cadastrado entra com papel e conta", ok?.papel === "proprio" && ok.conta === "australiangold", ok);
  check("curtida escondida (-1) não vira métrica", ok !== null && !("curtidas" in ok.metricas), ok?.metricas);
  check("post de conta NÃO cadastrada é descartado", itemInstagram({ ownerUsername: "fulana", caption: "x" }, papeis) === null);
  check("post com erro é descartado", itemInstagram({ error: "boom", ownerUsername: "australiangold" }, papeis) === null);

  const agora = Date.parse("2026-12-15T00:00:00Z");
  const tt = itemTikTok({ webVideoUrl: "https://t/1", text: "bronze", textLanguage: "pt", createTimeISO: "2026-11-20T00:00:00Z", playCount: 1000, diggCount: 50 }, "pt", 180, agora);
  check("vídeo de busca entra sem conta (autor não é gravado)", tt?.papel === "busca" && tt.conta === null, tt);
  check("o item de TikTok não tem nenhum campo de autor", tt !== null && !JSON.stringify(tt).match(/author|nick|username/i), tt);
  check("anúncio é descartado", itemTikTok({ webVideoUrl: "u", isAd: true }, "pt", 180, agora) === null);
  check("patrocinado é descartado", itemTikTok({ webVideoUrl: "u", isSponsored: true }, "pt", 180, agora) === null);
  check("idioma conhecido e diferente é descartado", itemTikTok({ webVideoUrl: "u", textLanguage: "en" }, "pt", 180, agora) === null);
  check("idioma desconhecido é mantido", itemTikTok({ webVideoUrl: "u" }, "pt", 180, agora) !== null);
  check("vídeo mais velho que a janela é descartado", itemTikTok({ webVideoUrl: "u", createTimeISO: "2026-01-01T00:00:00Z" }, "pt", 180, agora) === null);

  const n = itemNews({ title: "Bronze", link: "l", source: "Folha", snippet: "s", date: "2026-12-01" });
  check("notícia entra com o veículo como conta", n?.conta === "Folha" && n.papel === "busca", n);
  const r = itemReddit({ title: "t", url: "u", communityName: "r/skincare", upVotes: 3 });
  check("reddit entra sem autor, com a comunidade nas métricas", r?.conta === null && r.metricas.comunidade === "r/skincare", r);
  check("item sem url é descartado", itemNews({ title: "x" }) === null && itemReddit({ title: "x" }) === null);
}

// ── legenda de vídeo e Reddit também não expõem @ ──
{
  const agora = Date.parse("2026-12-15T00:00:00Z");
  const v = itemTikTok({ webVideoUrl: "https://t/9", text: "Cadê o sol? Me sigam no insta:@biaben e @outra.pessoa", textLanguage: "pt", createTimeISO: "2026-12-01T00:00:00Z" }, "pt", 180, agora);
  check("legenda de vídeo anonimiza @menções", v !== null && !v.texto!.includes("biaben") && !v.texto!.includes("outra.pessoa") && v.texto!.includes("@usuário"), v?.texto);
  const r = itemReddit({ title: "alguém conhece u/foo ou @bar?", url: "https://r/1" });
  check("título do Reddit anonimiza @menções", r !== null && !r.texto!.includes("@bar"), r?.texto);
}

// ── comentários do TikTok ──
{
  const c = itemComentarioTikTok({ text: "Eu odeio a sensação melecada, @maria_silva me indicou outro", createTimeISO: "2026-12-10T10:00:00Z", diggCount: 12, replyCommentTotal: 2, videoWebUrl: "https://t/v1", uniqueId: "autora", uid: "123" } as never);
  check("comentário entra com url do vídeo e texto", c?.url === "https://t/v1" && c.metricas.tipo === "comentario", c);
  check("comentário não grava conta nem autor", c !== null && c.conta === null && !JSON.stringify(c).includes("autora") && !JSON.stringify(c).includes("123"), c);
  check("@menção dentro do texto é anonimizada", c !== null && !c.texto!.includes("maria_silva") && c.texto!.includes("@usuário"), c?.texto);
  check("anonimizar duas vezes não estraga o marcador", anonimizarMencoes(anonimizarMencoes("oi @joão.silva")) === "oi @usuário");
  check("comentário de uma palavra é descartado", itemComentarioTikTok({ text: "kkkkk", videoWebUrl: "https://t/v1" }) === null);
  check("comentário sem vídeo é descartado", itemComentarioTikTok({ text: "isso aconteceu comigo ontem na praia" }) === null);

  const agora = Date.parse("2026-12-15T00:00:00Z");
  const mk = (url: string, text: string, comentarios: number) =>
    itemTikTok({ webVideoUrl: url, text, textLanguage: "pt", createTimeISO: "2026-12-01T00:00:00Z", playCount: 1000, commentCount: comentarios }, "pt", 180, agora)!;
  const itens = [
    mk("https://t/a", "autobronzeador de domingo", 300),
    mk("https://t/b", "kkkk ooooh morena", 5000), // viral, fora do assunto
    mk("https://t/c", "protetor solar toque seco", 40),
    mk("https://t/d", "bronze rápido", 3), // pouca conversa
  ];
  check("vídeo fora do assunto é marcado como não relevante", itens[1].metricas.relevante === false && itens[0].metricas.relevante === true);
  const escolhidos = videosParaComentarios(itens);
  check("comentários vêm dos relevantes e mais comentados, não do viral irrelevante", escolhidos.join() === "https://t/a,https://t/c", escolhidos);
  check("respeita o máximo de vídeos", videosParaComentarios(itens, 1).length === 1);
  check("sem vídeo elegível não há o que coletar", videosParaComentarios([]).length === 0);
}

// ── YouTube ──
{
  const agora = Date.parse("2026-12-16T00:00:00Z");
  check("data relativa vira data", dataYouTube("2 weeks ago", agora)?.startsWith("2026-12-02") === true);
  check("data ISO é mantida", dataYouTube("2026-11-21", agora)?.startsWith("2026-11-21") === true);
  const v = itemYouTube({ url: "https://www.youtube.com/watch?v=abcdefghijk", title: "Autobronzeador com @fulana", date: "1 month ago", viewCount: 900, channelName: "Canal de Alguém" } as never, 730, agora);
  check("vídeo do YouTube não grava canal nem @", v !== null && !JSON.stringify(v).match(/Canal|fulana|channel/), v);
  check("vídeo velho demais é descartado", itemYouTube({ url: "u", title: "bronze", date: "3 years ago" }, 730, agora) === null);
  check("item de erro é descartado", itemYouTube({ error: "NO_RESULTS", url: "u", title: "x" }, 730, agora) === null);
  const c = itemComentarioYouTube({ comment: "@maria usei e manchou o joelho todo", pageUrl: "https://y/1", voteCount: 3, author: "@autora" } as never);
  check("comentário do YouTube não grava autor", c !== null && !JSON.stringify(c).match(/autora|maria/), c);
  check("comentários do YouTube saem só de vídeo do YouTube", videosParaComentarios([v!], 10, "youtube").length === 1 && videosParaComentarios([v!], 10, "tiktok").length === 0);
}

console.log(falhas === 0 ? "\nOK" : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
