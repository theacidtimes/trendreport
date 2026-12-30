import { anonimizar, combina, destaques, inicioDaSemana, lerDrops, porSemana, semArroba } from "../lib/radar/panorama";
import { indiceDoDrop } from "../lib/radar/scoreHype";
import { classificar, janelaMs } from "../lib/radar/momentum";
import type { TrendDrop } from "../lib/types";

// Panorama do radar. O que isto vigia: acervo cortado sem aviso (era o caso do
// link público, limitado a 100), semana contada no fuso errado e @ de perfil
// vazando no link do cliente.

let falhas = 0;
const check = (nome: string, ok: boolean, extra?: unknown) => {
  if (!ok) falhas++;
  console.log(`${ok ? "PASS" : "FALHA"}  ${nome}`);
  if (!ok) console.log("   ", JSON.stringify(extra));
};

const drop = (parcial: Partial<TrendDrop>): TrendDrop => ({
  id: "x", marca_id: "m", insight_titulo: "", categoria_funil: "base", status_hype: "subindo",
  indice_hype: 0, descricao_fato: "", gancho_produto: "", links_fontes: [],
  score_densidade: 0, score_transbordo: 0, score_velocidade: 0,
  created_at: "2026-12-29T12:00:00Z", ...parcial,
});

// 28/12/2026 é segunda. 02h UTC de segunda ainda é domingo em São Paulo.
check("meio da semana cai na segunda", inicioDaSemana("2026-12-31T12:00:00Z") === "2026-12-28");
check("madrugada UTC de segunda é domingo no Brasil", inicioDaSemana("2026-12-28T02:00:00Z") === "2026-12-21");

const agora = Date.parse("2026-12-29T12:00:00Z");
const semanas = porSemana([drop({}), drop({ created_at: "2026-12-15T12:00:00Z" })], agora, 3);
check("semana vazia aparece com zero", JSON.stringify(semanas.map((s) => s.total)) === "[1,0,1]", semanas);

const tops = destaques(
  [drop({ id: "velho", indice_hype: 99, created_at: "2026-12-01T12:00:00Z" }), drop({ id: "a", indice_hype: 1 }), drop({ id: "b", indice_hype: 5 })],
  agora
);
check("destaque só dos últimos 7 dias, por hype", tops.map((d) => d.id).join() === "b,a", tops);

check("tira @ e mantém a pontuação", semArroba("@fulano.silva disse, via @x_y.") === "um perfil disse, via um perfil.", semArroba("@fulano.silva disse, via @x_y."));
check("não mexe em e-mail", semArroba("contato@marca.com") === "contato@marca.com");
check("anonimiza os três textos", !/@/.test(Object.values(anonimizar(drop({ insight_titulo: "@a1b", descricao_fato: "@a1b", gancho_produto: "@a1b" }))).join(" ")));

const d = drop({ insight_titulo: "Brechó virou ritual", gancho_produto: "Garimpo é identidade" });
check("busca ignora acento e ordem", combina(d, "garimpo brecho"));
check("busca exige todas as palavras", !combina(d, "brecho natal"));

check("no link do cliente o destaque é por fontes",
  destaques([drop({ id: "a", indice_hype: 90 }), drop({ id: "b", links_fontes: ["u", "v"] })], agora, true)[0].id === "b");

const sinal = (url: string, upvotes: number, fonte: "twitter" | "tiktok" = "twitter") =>
  ({ fonte, url, upvotes, comentarios: 0, titulo: "", snippet: "", coletado_em: "" });
check("sem fonte o índice é zero", indiceDoDrop([]) === 0);
check("um post popular de X não nasce com nota de um dígito", indiceDoDrop([sinal("a", 1500)]) >= 40, indiceDoDrop([sinal("a", 1500)]));
check("mais fontes e redes pesam mais", indiceDoDrop([sinal("a", 1500), sinal("b", 1500, "tiktok")]) > indiceDoDrop([sinal("a", 3000)]));
check("índice não passa de 100", indiceDoDrop(Array.from({ length: 9 }, (_, i) => sinal(String(i), 1e7, i % 2 ? "tiktok" : "twitter"))) <= 100);

const base = { total: 100, totalAntes: 100, indice: 40 };
check("tema que ganha espaço sobe", classificar({ ...base, tema: 20, temaAntes: 10 }) === "subindo");
check("tema que perde espaço esfria", classificar({ ...base, tema: 5, temaAntes: 10 }) === "esfriando");
check("coleta menor não esfria tema estável", classificar({ ...base, tema: 5, temaAntes: 10, total: 50 }) === "estabilizando");
check("janela cabe duas varreduras semanais", janelaMs(168) === 14 * 864e5);

async function paginacao() {
  const linhas = Array.from({ length: 1203 }, (_, i) => drop({ id: String(i) }));
  const consulta = {
    select: () => consulta, eq: () => consulta, order: () => consulta,
    range: async (de: number, ate: number) => ({ data: linhas.slice(de, ate + 1), error: null }),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lidos = await lerDrops({ from: () => consulta } as any, "m");
  check("lê além do teto de 1000 linhas", lidos.length === 1203, lidos.length);
  process.exit(falhas ? 1 : 0);
}
paginacao();
