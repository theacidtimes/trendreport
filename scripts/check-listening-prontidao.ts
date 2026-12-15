import {
  avaliarProntidao,
  marcaTemDNA,
  normalizarLista,
  normalizarPerfil,
  type EntradaProntidao,
} from "../lib/listening/prontidao";

// Portão de prontidão do listening (15/12/2026, enxugado no mesmo dia).
//
// O risco que isto vigia: o portão é a única coisa entre um estudo vazio e uma
// coleta paga. São 4 itens BLOQUEANTES (marca com DNA, objetivo, hipótese ou
// declaração de exploratório, teto aprovado); o resto é recomendado e não pode
// travar. Um bloqueante que vira "ok" sem querer gasta dinheiro à toa; um
// recomendado que passa a travar volta ao formulário de 10 campos que foi
// descartado por pesado.

let falhas = 0;
const check = (nome: string, ok: boolean, extra?: unknown) => {
  if (!ok) falhas++;
  console.log(`${ok ? "PASS" : "FALHA"}  ${nome}`);
  if (!ok) console.log("   ", JSON.stringify(extra));
};

// O mínimo: só o que bloqueia, nada de recomendado.
const minimo = (): EntradaProntidao => ({
  projeto: {
    objetivo: "cliente_ativo",
    prazo: null,
    escopo_fora: null,
    cliente_nao_quer: null,
    fontes: null,
    declaracoes: [],
    teto_usd: 20,
    teto_aprovado_em: "2026-12-15T12:00:00Z",
  },
  materiais: 0,
  hipoteses: 1,
  marcaTemDNA: true,
});

const faltam = (e: EntradaProntidao) =>
  avaliarProntidao(e)
    .itens.filter((i) => i.nivel === "bloqueante" && !i.ok)
    .map((i) => i.id);

// ── o mínimo libera ───────────────────────────────────────
const m = avaliarProntidao(minimo());
check("só os 4 bloqueantes já libera", m.pronto && m.pendentes === 0, m);
check("são 4 bloqueantes", m.totalBloqueantes === 4, m.totalBloqueantes);
check("recomendados faltando não travam, só contam", m.recomendadosPendentes === 6, m.recomendadosPendentes);

// ── cada bloqueante, sozinho, trava ───────────────────────
{
  const a = minimo();
  a.marcaTemDNA = false;
  check("marca sem DNA trava", faltam(a).join() === "marca", faltam(a));
  const b = minimo();
  b.projeto.objetivo = null;
  check("sem objetivo trava", faltam(b).join() === "objetivo", faltam(b));
  const c = minimo();
  c.hipoteses = 0;
  check("sem hipótese e sem declarar trava", faltam(c).join() === "hipoteses", faltam(c));
  const d = minimo();
  d.projeto.teto_aprovado_em = null;
  check("teto com valor mas sem aprovação trava", faltam(d).join() === "teto", faltam(d));
  const z = minimo();
  z.projeto.teto_usd = 0;
  check("teto zero trava mesmo aprovado", faltam(z).join() === "teto", faltam(z));
}

// ── estudo vazio ──────────────────────────────────────────
{
  const v: EntradaProntidao = {
    projeto: {
      objetivo: null,
      prazo: null,
      escopo_fora: null,
      cliente_nao_quer: null,
      fontes: null,
      declaracoes: null,
      teto_usd: 20,
      teto_aprovado_em: null,
    },
    materiais: 0,
    hipoteses: 0,
    marcaTemDNA: false,
  };
  const r = avaliarProntidao(v);
  check("estudo vazio trava nos 4 bloqueantes", !r.pronto && r.pendentes === 4, r);
  check("estudo vazio lista os 10 itens", r.itens.length === 10, r.itens.length);
}

// ── declaração: só vale para hipótese ─────────────────────
{
  const e = minimo();
  e.hipoteses = 0;
  e.projeto.declaracoes = ["sem_hipotese"];
  const r = avaliarProntidao(e);
  check("declarar 'sem hipótese' libera", r.pronto, r);
  const item = r.itens.find((i) => i.id === "hipoteses");
  check("hipótese declarada fica marcada como declarada", item?.ok === true && item.declarado === true, item);

  const f = minimo();
  f.projeto.declaracoes = ["sem_hipotese"];
  const it2 = avaliarProntidao(f).itens.find((i) => i.id === "hipoteses");
  check("hipótese escrita vence a declaração antiga", it2?.ok === true && it2.declarado === false, it2);

  const g = minimo();
  g.marcaTemDNA = false;
  g.hipoteses = 0;
  g.projeto.declaracoes = ["sem_hipotese", "sem_material", "sem_concorrentes"];
  check("declarar não libera marca sem DNA nem outros itens", faltam(g).join() === "marca", faltam(g));
}

// ── recomendado preenchido conta, em branco não ───────────
{
  const e = minimo();
  e.projeto.escopo_fora = "   \n ";
  e.projeto.fontes = { perfis_proprios: ["  "], termos_busca: [""] };
  const r = avaliarProntidao(e);
  check("texto e fontes em branco não preenchem recomendados", r.recomendadosPendentes === 6, r.recomendadosPendentes);
  e.projeto.fontes = { hashtags: ["bronzeadoperfeito"] };
  e.materiais = 2;
  const r2 = avaliarProntidao(e);
  check("hashtag e material preenchem seus recomendados", r2.recomendadosPendentes === 4 && r2.pronto, r2.recomendadosPendentes);
}

// ── DNA da marca ──────────────────────────────────────────
check("DNA completo", marcaTemDNA({ produto: "a", tom: "b", perfil_comportamental: "c" }));
check("DNA sem perfil_comportamental não serve", !marcaTemDNA({ produto: "a", tom: "b" }));
check("DNA com campo em branco não serve", !marcaTemDNA({ produto: "a", tom: " ", perfil_comportamental: "c" }));
check("DNA nulo não serve", !marcaTemDNA(null));

// ── normalização de perfis ────────────────────────────────
check("tira @ e caixa", normalizarPerfil("@AustralianGold_BR") === "australiangold_br");
check("tira URL do instagram", normalizarPerfil("https://www.instagram.com/rachelapollonio/") === "rachelapollonio");
check("tira query da URL", normalizarPerfil("https://instagram.com/lobomari?hl=pt") === "lobomari");
{
  const l = normalizarLista("@Lobomari\nhttps://instagram.com/lobomari/\n, camilamayrink;", true);
  check("lista dedupe e separa por linha, vírgula e ponto e vírgula", l.join() === "lobomari,camilamayrink", l);
  const t = normalizarLista("bronzeado perfeito\n\nverão chuvoso, bronzeado perfeito");
  check("termos mantêm o texto e tiram repetidos", t.join("|") === "bronzeado perfeito|verão chuvoso", t);
}

console.log(falhas === 0 ? "\nOK" : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
