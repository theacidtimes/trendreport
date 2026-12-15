// PORTÃO DE PRONTIDÃO do listening.
//
// O estudo só roda depois que o planejamento alimentou o sistema (briefing,
// material do cliente, hipóteses, fontes e teto de custo). Este arquivo é a
// regra, pura e sem banco: a tela mostra o checklist, a action de "rodar" barra
// quando `pronto` é false. Decidido em 15/12/2026: o portão BLOQUEIA, e cada
// item opcional pode ser DECLARADO como inexistente ("não há material"), o que
// conta como preenchido e fica registrado.

export const DECLARACOES = [
  "sem_material",
  "sem_hipotese",
  "sem_fora_de_escopo",
  "sem_restricao_cliente",
  "sem_concorrentes",
] as const;
export type Declaracao = (typeof DECLARACOES)[number];

export const ROTULO_DECLARACAO: Record<Declaracao, string> = {
  sem_material: "Não há material do cliente",
  sem_hipotese: "Não há hipótese",
  sem_fora_de_escopo: "Nada fica de fora",
  sem_restricao_cliente: "O cliente não restringe nada",
  sem_concorrentes: "Sem concorrentes ou referências",
};

export type Fontes = {
  perfis_proprios?: string[];
  concorrentes?: string[];
  creators?: string[];
  hashtags?: string[];
  termos_busca?: string[];
  pracas?: string[];
};

export type ProjetoProntidao = {
  objetivo: string | null;
  prazo: string | null;
  escopo_fora: string | null;
  cliente_nao_quer: string | null;
  fontes: Fontes | null;
  declaracoes: string[] | null;
  teto_usd: number | null;
  teto_aprovado_em: string | null;
};

export type EntradaProntidao = {
  projeto: ProjetoProntidao;
  // Quantidade de arquivos subidos e de hipóteses escritas.
  materiais: number;
  hipoteses: number;
  // O DNA da marca (yaml_conhecimento) tem o essencial preenchido?
  marcaTemDNA: boolean;
};

export type ItemProntidao = {
  id: string;
  titulo: string;
  ok: boolean;
  // Verdadeiro quando o item está ok SÓ porque a planner declarou que não existe.
  declarado: boolean;
  // Se o item pode ser declarado como inexistente, qual declaração o libera.
  declaravel: Declaracao | null;
  // O que falta, quando não está ok.
  pendencia: string | null;
};

export type Prontidao = {
  itens: ItemProntidao[];
  pronto: boolean;
  pendentes: number;
};

const tem = (s: string | null | undefined) => !!s && s.trim().length > 0;
const lista = (a: string[] | undefined) => (a ?? []).filter((x) => x.trim().length > 0);

export function avaliarProntidao(e: EntradaProntidao): Prontidao {
  const p = e.projeto;
  const decl = new Set(p.declaracoes ?? []);
  const f = p.fontes ?? {};
  const itens: ItemProntidao[] = [];

  // Item obrigatório: sem saída por declaração.
  const obrigatorio = (id: string, titulo: string, ok: boolean, pendencia: string) =>
    itens.push({ id, titulo, ok, declarado: false, declaravel: null, pendencia: ok ? null : pendencia });

  // Item opcional: preenchido OU declarado inexistente.
  const opcional = (
    id: string,
    titulo: string,
    preenchido: boolean,
    declaracao: Declaracao,
    pendencia: string
  ) => {
    const declarado = !preenchido && decl.has(declaracao);
    itens.push({
      id,
      titulo,
      ok: preenchido || declarado,
      declarado,
      declaravel: declaracao,
      pendencia: preenchido || declarado ? null : pendencia,
    });
  };

  obrigatorio(
    "marca",
    "Marca com DNA cadastrado",
    e.marcaTemDNA,
    "A marca precisa de DNA (produto, tom e perfil comportamental) no cadastro de clientes."
  );
  obrigatorio(
    "objetivo",
    "Para que serve o estudo",
    tem(p.objetivo),
    "Escolha: pitch, cliente ativo ou estudo interno."
  );
  obrigatorio("prazo", "Prazo de entrega", tem(p.prazo), "Informe até quando o estudo é necessário.");

  opcional(
    "fora_de_escopo",
    "O que fica de fora",
    tem(p.escopo_fora),
    "sem_fora_de_escopo",
    "Diga o que fica de fora (produtos, públicos, territórios) ou declare que nada fica."
  );
  opcional(
    "restricao_cliente",
    "O que o cliente não quer",
    tem(p.cliente_nao_quer),
    "sem_restricao_cliente",
    "Registre o que o cliente declaradamente não quer ou declare que não há restrição."
  );
  opcional(
    "material",
    "Material do cliente",
    e.materiais > 0,
    "sem_material",
    "Suba ao menos um documento do cliente (briefing, guia de marca, pesquisa) ou declare que não há."
  );
  opcional(
    "hipoteses",
    "Hipóteses do planejamento",
    e.hipoteses > 0,
    "sem_hipotese",
    "Escreva ao menos uma hipótese, como palpite a testar, ou declare que não há."
  );

  obrigatorio(
    "fontes",
    "Onde ouvir",
    lista(f.perfis_proprios).length > 0 || lista(f.termos_busca).length > 0 || lista(f.hashtags).length > 0,
    "Informe ao menos um perfil próprio, uma hashtag ou um termo de busca."
  );
  opcional(
    "concorrentes",
    "Concorrentes e referências",
    lista(f.concorrentes).length > 0,
    "sem_concorrentes",
    "Liste concorrentes ou referências para comparar, ou declare que não há."
  );

  obrigatorio(
    "teto",
    "Teto de custo aprovado",
    tem(p.teto_aprovado_em) && (p.teto_usd ?? 0) > 0,
    "Aprove o teto de gasto da coleta antes de rodar."
  );

  const pendentes = itens.filter((i) => !i.ok).length;
  return { itens, pronto: pendentes === 0, pendentes };
}

// O DNA da marca serve ao estudo quando tem o que o skill lê primeiro: o que a
// marca vende, como fala e quem a compra. yaml_conhecimento é jsonb solto.
export function marcaTemDNA(yaml: unknown): boolean {
  if (!yaml || typeof yaml !== "object") return false;
  const y = yaml as Record<string, unknown>;
  return ["produto", "tom", "perfil_comportamental"].every(
    (k) => typeof y[k] === "string" && (y[k] as string).trim().length > 0
  );
}

// Perfis são de conta profissional, nunca de pessoa física. A regra de fundo é
// editorial e não dá para checar por máquina; o que dá é normalizar a entrada
// (tirar @, URL e espaços) para o mesmo perfil não entrar duas vezes.
export function normalizarPerfil(entrada: string): string {
  return entrada
    .trim()
    .replace(/^https?:\/\/(www\.)?(instagram|tiktok|youtube|x|twitter)\.com\//i, "")
    .replace(/^@+/, "")
    .replace(/[/?#].*$/, "")
    .toLowerCase();
}

export function normalizarLista(linhas: string, perfil = false): string[] {
  const vistos = new Set<string>();
  const saida: string[] = [];
  for (const bruto of linhas.split(/[\n,;]+/)) {
    const v = perfil ? normalizarPerfil(bruto) : bruto.trim();
    if (!v) continue;
    const chave = v.toLowerCase();
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    saida.push(v);
  }
  return saida;
}
