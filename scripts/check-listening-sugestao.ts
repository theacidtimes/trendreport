import { normalizarSugestao } from "../lib/listening/sugestao";

// Leitura do material por IA (15/12/2026).
//
// O schema da tool é instrução ao modelo, não garantia: o que volta pode ter
// tipo errado, texto gigante, lista com repetidos ou hipótese em branco. Isto
// confere que `normalizarSugestao` entrega sempre o formato que a tela espera,
// sem quebrar e sem deixar lixo passar como se fosse palpite da planner.

let falhas = 0;
const check = (nome: string, ok: boolean, extra?: unknown) => {
  if (!ok) falhas++;
  console.log(`${ok ? "PASS" : "FALHA"}  ${nome}`);
  if (!ok) console.log("   ", JSON.stringify(extra));
};

// lixo total vira sugestão vazia, sem lançar
for (const lixo of [null, undefined, 42, "texto", [], {}]) {
  const s = normalizarSugestao(lixo);
  check(
    `entrada ${JSON.stringify(lixo)} vira sugestão vazia`,
    s.escopo_dentro === "" && s.hipoteses.length === 0 && s.concorrentes.length === 0 && s.resumos.length === 0,
    s
  );
}

// tipo errado nos campos
{
  const s = normalizarSugestao({ escopo_dentro: 5, escopo_fora: null, cliente_nao_quer: ["x"], concorrentes: "neutrogena", hipoteses: "h" });
  check("campos de tipo errado viram vazio", s.escopo_dentro === "" && s.escopo_fora === "" && s.cliente_nao_quer === "", s);
  check("concorrentes que não é lista vira lista vazia", s.concorrentes.length === 0, s.concorrentes);
  check("hipóteses que não é lista vira lista vazia", s.hipoteses.length === 0, s.hipoteses);
}

// texto cortado
{
  const s = normalizarSugestao({ escopo_dentro: "a".repeat(5000), cliente_nao_quer: "  sem medo do sol  " });
  check("texto gigante é cortado", s.escopo_dentro.length === 1200, s.escopo_dentro.length);
  check("texto é aparado", s.cliente_nao_quer === "sem medo do sol", s.cliente_nao_quer);
}

// listas: repetidos, brancos, teto
{
  const s = normalizarSugestao({
    concorrentes: ["Nivea", "nivea", " ", "Sundown", 7, "Neutrogena"],
    termos_busca: Array.from({ length: 40 }, (_, i) => `termo ${i}`),
  });
  check("concorrentes sem repetidos, brancos e não-texto", s.concorrentes.join() === "Nivea,Sundown,Neutrogena", s.concorrentes);
  check("termos limitados a 15", s.termos_busca.length === 15, s.termos_busca.length);
}

// hipóteses
{
  const s = normalizarSugestao({
    hipoteses: [
      { texto: "  Bronzeia por urgência  ", a_favor: "posts de previsão do tempo", contra: "" },
      { texto: "   ", a_favor: "x", contra: "y" },
      { a_favor: "sem texto" },
      "string solta",
      null,
      ...Array.from({ length: 10 }, (_, i) => ({ texto: `h${i}`, a_favor: "", contra: "" })),
    ],
  });
  check("hipótese em branco ou malformada é descartada", s.hipoteses[0].texto === "Bronzeia por urgência" && s.hipoteses[1].texto === "h0", s.hipoteses.slice(0, 2));
  check("no máximo 6 hipóteses", s.hipoteses.length === 6, s.hipoteses.length);
  check("a_favor e contra ausentes viram vazio", s.hipoteses[0].contra === "", s.hipoteses[0]);
}

// resumos
{
  const s = normalizarSugestao({ resumos: [{ arquivo: "Briefing.pdf", resumo: "Cliente quer..." }, { arquivo: "", resumo: "órfão" }, { arquivo: "x.pdf" }] });
  check("resumo sem arquivo ou sem texto é descartado", s.resumos.length === 1 && s.resumos[0].arquivo === "Briefing.pdf", s.resumos);
}

console.log(falhas === 0 ? "\nOK" : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
