import { idDoVideo, lerFotos } from "../lib/listening/midia";
import { fecharSchema } from "../lib/listening/saidaEstruturada";
import { conferir, montarCorpus, montarMetodo, type ItemBanco } from "../lib/listening/leitura";

// Leitura do listening: o que se confere é a trava contra invenção e a
// privacidade. A chamada à IA não entra aqui.

let falhas = 0;
const check = (nome: string, ok: boolean, extra?: unknown) => {
  console.log(`${ok ? "PASS" : "FALHA"}  ${nome}`);
  if (!ok) {
    falhas++;
    if (extra !== undefined) console.log(JSON.stringify(extra));
  }
};

const video = (url: string, texto: string, views: number, extra: Record<string, unknown> = {}): ItemBanco => ({
  fonte: "tiktok",
  url,
  texto,
  publicado_em: "2026-12-01T10:00:00Z",
  metricas: { tipo: "video", relevante: true, views, ...extra },
});
const com = (texto: string, curtidas = 1): ItemBanco => ({
  fonte: "tiktok",
  url: "https://t/1",
  texto,
  publicado_em: null,
  metricas: { tipo: "comentario", curtidas },
});

const corpus = montarCorpus([
  video("https://t/1", "Volta sol, na humildade", 100),
  video("https://t/1", "Volta sol, na humildade", 100),
  video("https://t/2", "o cabelo dela @fulana", 999, { relevante: false }),
  { fonte: "tiktok", url: "https://t/3", texto: "bronze antigo sem marca de tipo", publicado_em: null, metricas: { views: 5 } },
  com("saudade do sol, to branca igual papel", 10),
  com("saudade do sol, to branca igual papel", 10),
  com("a areia gruda toda no oleo @maria", 3),
  com("passo o autobronzeador antes da praia", 2),
  { fonte: "news", url: "https://n/1", texto: "Verão instável: 30% menos sol", publicado_em: null, metricas: {} },
]);

check("tira repetidos entre rodadas", corpus.filter((i) => i.url === "https://t/1" && i.tipo === "video").length === 1, corpus);
check("vídeo fora do assunto não entra", !corpus.some((i) => i.url === "https://t/2"));
check("vídeo da primeira rodada (sem tipo) entra", corpus.some((i) => i.url === "https://t/3" && i.tipo === "video"));
check("@ não chega à IA", !corpus.some((i) => i.texto.includes("@maria")));

const metodo = montarMetodo(corpus, [{ fonte: "reddit", rotulo: "Reddit", estado: "falhou", detalhe: "timeout" }]);
check("método conta por tipo e registra a falha", metodo.lidos === corpus.length && metodo.falhas[0] === "Reddit: timeout", metodo);
check("método avisa que Instagram não entrou", metodo.limites.some((l) => l.startsWith("Instagram")));

const C = corpus.filter((i) => i.tipo === "comentario").map((i) => i.id);
const O = corpus.find((i) => i.tipo === "noticia")!.id;
const lido = conferir(
  {
    resumo: [
      { titulo: "Há saudade do sol", texto: "x", evidencias: [C[0], "C999"] },
      { titulo: "Sem prova", texto: "x", evidencias: ["C999"] },
      { titulo: "80% querem bronze", texto: "x", evidencias: [C[0]] },
      { titulo: "Sol caiu 30%", texto: "x", evidencias: [O] },
      { titulo: "Interpretação com número", texto: "x", leitura: "90% vão comprar", evidencias: [C[0]] },
    ],
    hipoteses: [
      { indice: 1, veredito: "sustenta", sintese: "s", a_favor: [{ frase: "f", evidencias: C.slice(0, 3) }], contra: [] },
      { indice: 2, veredito: "sustenta", sintese: "s", a_favor: [{ frase: "f", evidencias: [C[0], C[0]] }], contra: [] },
    ],
    publico: [],
    linguagem: [
      { expressao: "Saudade do SOL", evidencias: [C[0]] },
      { expressao: "bronze dos sonhos", evidencias: [C[0]] },
    ],
    formatos: [],
    lacunas: ["região"],
  },
  corpus,
  [{ texto: "H1" }, { texto: "H2" }, { texto: "H3" }],
  metodo
);

check("id inexistente é descartado", lido.resumo[0].evidencias.join() === C[0], lido.resumo);
check("achado sem evidência válida cai", !lido.resumo.some((a) => a.titulo === "Sem prova"));
check("percentual que não está na evidência derruba o achado", !lido.resumo.some((a) => a.titulo.startsWith("80%")));
check("percentual na interpretação também derruba", !lido.resumo.some((a) => a.titulo === "Interpretação com número"));
check("percentual escrito na evidência passa", lido.resumo.some((a) => a.titulo === "Sol caiu 30%"));
check("veredito com 3 evidências se mantém", lido.hipoteses[0].veredito === "sustenta");
check("veredito com 1 evidência repetida vira sem dado", lido.hipoteses[1].veredito === "sem_dado");
check("hipótese que a IA não respondeu fica sem dado", lido.hipoteses[2].veredito === "sem_dado" && lido.hipoteses[2].texto === "H3");
check("expressão só passa se estiver escrita no item", lido.linguagem.length === 1, lido.linguagem);
check("só viajam os itens citados", Object.keys(lido.evidencias).length < corpus.length && !!lido.evidencias[C[0]]);
check("resposta vazia não quebra", conferir(null, corpus, [], metodo).resumo.length === 0);

const fechado = fecharSchema({ type: "object", properties: { a: { type: "array", items: { type: "object", properties: {} } } } });
check("schema fecha todos os objetos", JSON.stringify(fechado).split('"additionalProperties":false').length === 3, fechado);

check("embed só de vídeo do TikTok", idDoVideo("https://www.tiktok.com/@x/video/7412345678901234567?q=1") === "7412345678901234567" && !idDoVideo("https://evil.com/@x/video/7412345678901234567") && !idDoVideo(null));
check("foto sem crédito ou caminho é ignorada", lerFotos([{ caminho: "a", credito: "b" }, { caminho: "a" }, null]).length === 1);

console.log(falhas === 0 ? "\nOK" : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
