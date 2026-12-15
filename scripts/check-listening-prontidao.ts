import {
  avaliarProntidao,
  marcaTemDNA,
  normalizarLista,
  normalizarPerfil,
  type EntradaProntidao,
} from "../lib/listening/prontidao";

// Portão de prontidão do listening (15/12/2026).
//
// O risco que isto vigia: o portão é a única coisa entre um projeto vazio e uma
// coleta paga. Um item que vira "ok" sem querer (declaração que vaza para o item
// errado, teto "aprovado" sem aprovação, material contado sem arquivo) gasta
// dinheiro de um estudo que nunca teve o que precisa para ser lido.

let falhas = 0;
const check = (nome: string, ok: boolean, extra?: unknown) => {
  if (!ok) falhas++;
  console.log(`${ok ? "PASS" : "FALHA"}  ${nome}`);
  if (!ok) console.log("   ", JSON.stringify(extra));
};

const DECL_TODAS = [
  "sem_material",
  "sem_hipotese",
  "sem_fora_de_escopo",
  "sem_restricao_cliente",
  "sem_concorrentes",
];

const completo = (): EntradaProntidao => ({
  projeto: {
    objetivo: "cliente_ativo",
    prazo: "2026-12-17",
    escopo_fora: "Linha facial fica de fora do primeiro estudo",
    cliente_nao_quer: "Gen Z como alvo",
    fontes: { perfis_proprios: ["australiangold_br"], concorrentes: ["neutrogenabrasil"] },
    declaracoes: [],
    teto_usd: 20,
    teto_aprovado_em: "2026-12-15T12:00:00Z",
  },
  materiais: 1,
  hipoteses: 3,
  marcaTemDNA: true,
});

const pendencias = (e: EntradaProntidao) =>
  avaliarProntidao(e).itens.filter((i) => !i.ok).map((i) => i.id);

// ── tudo preenchido ───────────────────────────────────────
const ok = avaliarProntidao(completo());
check("projeto completo libera", ok.pronto && ok.pendentes === 0, ok);

// ── projeto vazio: bloqueia e lista tudo ──────────────────
const vazio: EntradaProntidao = {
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
const v = avaliarProntidao(vazio);
check("projeto vazio bloqueia", !v.pronto, v);
check("projeto vazio lista os 10 itens como pendentes", v.pendentes === 10, v.pendentes);

// ── teto: aprovar é ato explícito ─────────────────────────
{
  const e = completo();
  e.projeto.teto_aprovado_em = null;
  check("teto com valor mas sem aprovação bloqueia", pendencias(e).join() === "teto", pendencias(e));
  const z = completo();
  z.projeto.teto_usd = 0;
  check("teto zero bloqueia mesmo aprovado", pendencias(z).join() === "teto", pendencias(z));
}

// ── obrigatórios não têm saída por declaração ─────────────
{
  const e = completo();
  e.marcaTemDNA = false;
  e.projeto.declaracoes = ["sem_material", "sem_hipotese", "sem_concorrentes"];
  check("marca sem DNA bloqueia mesmo com declarações", pendencias(e).join() === "marca", pendencias(e));
  const f = completo();
  f.projeto.fontes = { concorrentes: ["x"] };
  check("só concorrente, sem perfil/hashtag/termo, bloqueia fontes", pendencias(f).join() === "fontes", pendencias(f));
  const d = completo();
  d.projeto.objetivo = null;
  d.projeto.declaracoes = [...DECL_TODAS];
  check("objetivo ausente não é declarável", pendencias(d).join() === "objetivo", pendencias(d));
}

// ── declaração libera só o seu item ───────────────────────
{
  const e = completo();
  e.materiais = 0;
  check("sem material e sem declarar bloqueia", pendencias(e).join() === "material", pendencias(e));
  e.projeto.declaracoes = ["sem_material"];
  const r = avaliarProntidao(e);
  check("declarar 'sem material' libera", r.pronto, r);
  const item = r.itens.find((i) => i.id === "material");
  check("item declarado fica marcado como declarado", item?.ok === true && item.declarado === true, item);

  const h = completo();
  h.hipoteses = 0;
  h.projeto.declaracoes = ["sem_material"];
  check("declaração de material não libera hipótese", pendencias(h).join() === "hipoteses", pendencias(h));

  const c = completo();
  c.projeto.fontes = { perfis_proprios: ["australiangold_br"] };
  check("sem concorrente e sem declarar bloqueia", pendencias(c).join() === "concorrentes", pendencias(c));
  c.projeto.declaracoes = ["sem_concorrentes"];
  check("declarar 'sem concorrentes' libera", avaliarProntidao(c).pronto);
}

// ── preencher vence declarar (não aparece como declarado) ─
{
  const e = completo();
  e.projeto.declaracoes = ["sem_material"];
  const item = avaliarProntidao(e).itens.find((i) => i.id === "material");
  check("material subido com declaração antiga não conta como declarado", item?.ok === true && item.declarado === false, item);
}

// ── texto só de espaço não preenche ───────────────────────
{
  const e = completo();
  e.projeto.escopo_fora = "   \n ";
  e.projeto.cliente_nao_quer = "";
  check("texto em branco não preenche", pendencias(e).join() === "fora_de_escopo,restricao_cliente", pendencias(e));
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
