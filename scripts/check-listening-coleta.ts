import {
  MAX_PERFIS,
  cabeNoTeto,
  ehHandle,
  itemInstagram,
  itemNews,
  itemReddit,
  itemTikTok,
  montarPlano,
  perfisDoEstudo,
  termosDoDNA,
  termosDoEstudo,
} from "../lib/listening/coleta";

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
  check("plano folgado tem as 4 fontes e não é reduzido", folgado.tarefas.length === 4 && !folgado.reduzido, folgado);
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
  check("sem fontes usa o DNA (tiktok, news, reddit)", soDNA.tarefas.map((t) => t.fonte).join() === "tiktok,news,reddit", soDNA);

  const muitos = Object.fromEntries([["perfis_proprios", Array.from({ length: 60 }, (_, i) => `conta${i + 10}`)]]);
  const grande = montarPlano({ fontes: muitos, termosDNA: [], tetoUsd: 500 });
  check(`no máximo ${MAX_PERFIS} perfis por rodada`, grande.tarefas[0].entradas.length === MAX_PERFIS, grande.tarefas[0].entradas.length);

  const t = folgado.tarefas[0];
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

console.log(falhas === 0 ? "\nOK" : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
