// PORTÃO DE PRONTIDÃO do listening.
//
// O estudo só roda depois que o planejamento alimentou o sistema. Este arquivo é
// a regra, pura e sem banco: a tela mostra o checklist, a action de "liberar"
// barra quando `pronto` é false.
//
// Histórico: a primeira versão (15/12/2026) tinha 10 itens bloqueantes e ficou
// pesada de preencher. Agora são 4 BLOQUEANTES (o que, sem isso, gasta dinheiro
// numa coleta que não se sabe ler) e o resto é RECOMENDADO: aparece na lista,
// ajuda a leitura, mas não trava. Hipótese é o único bloqueante que pode ser
// declarado inexistente ("não há hipótese").

export const DECLARACOES = ["sem_hipotese"] as const;
export type Declaracao = (typeof DECLARACOES)[number];

export const ROTULO_DECLARACAO: Record<Declaracao, string> = {
  sem_hipotese: "Não há hipótese: o estudo é exploratório",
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
  // Arquivos subidos e hipóteses ATIVAS (as sugeridas pela IA e ainda não
  // aceitas não entram na conta: hipótese é palpite da planner).
  materiais: number;
  hipoteses: number;
  // O DNA da marca (yaml_conhecimento) tem o essencial preenchido?
  marcaTemDNA: boolean;
};

export type ItemProntidao = {
  id: string;
  titulo: string;
  nivel: "bloqueante" | "recomendado";
  ok: boolean;
  // Ok SÓ porque a planner declarou que não existe.
  declarado: boolean;
  declaravel: Declaracao | null;
  pendencia: string | null;
};

export type Prontidao = {
  itens: ItemProntidao[];
  pronto: boolean;
  // Bloqueantes que faltam. É o que impede de liberar.
  pendentes: number;
  // Recomendados que faltam. Não impedem nada.
  recomendadosPendentes: number;
  totalBloqueantes: number;
};

const tem = (s: string | null | undefined) => !!s && s.trim().length > 0;
const lista = (a: string[] | undefined) => (a ?? []).filter((x) => x.trim().length > 0);

export function avaliarProntidao(e: EntradaProntidao): Prontidao {
  const p = e.projeto;
  const decl = new Set(p.declaracoes ?? []);
  const f = p.fontes ?? {};
  const itens: ItemProntidao[] = [];

  const item = (nivel: ItemProntidao["nivel"], id: string, titulo: string, ok: boolean, pendencia: string) =>
    itens.push({ id, titulo, nivel, ok, declarado: false, declaravel: null, pendencia: ok ? null : pendencia });

  // ── bloqueantes ─────────────────────────────────────────
  item(
    "bloqueante",
    "marca",
    "Marca com DNA cadastrado",
    e.marcaTemDNA,
    "A marca precisa de DNA (produto, tom e perfil comportamental) no cadastro de clientes."
  );
  item("bloqueante", "objetivo", "Para que serve o estudo", tem(p.objetivo), "Escolha: pitch, cliente ativo ou estudo interno.");

  const temHipotese = e.hipoteses > 0;
  const hipDeclarada = !temHipotese && decl.has("sem_hipotese");
  itens.push({
    id: "hipoteses",
    titulo: "Hipóteses do planejamento",
    nivel: "bloqueante",
    ok: temHipotese || hipDeclarada,
    declarado: hipDeclarada,
    declaravel: "sem_hipotese",
    pendencia:
      temHipotese || hipDeclarada
        ? null
        : "Escreva ao menos uma hipótese (ou aceite uma sugerida), ou declare que o estudo é exploratório.",
  });

  item(
    "bloqueante",
    "teto",
    "Teto de custo aprovado",
    tem(p.teto_aprovado_em) && (p.teto_usd ?? 0) > 0,
    "Aprove o teto de gasto da coleta antes de rodar."
  );

  // ── recomendados (não travam) ───────────────────────────
  item("recomendado", "material", "Material do cliente", e.materiais > 0, "Suba o briefing ou o guia de marca: o sistema lê e já sugere o resto.");
  item("recomendado", "fora_de_escopo", "O que fica de fora", tem(p.escopo_fora), "Diga o que fica de fora (produtos, públicos, territórios).");
  item("recomendado", "restricao_cliente", "O que o cliente não quer", tem(p.cliente_nao_quer), "Registre o que o cliente declaradamente não quer.");
  item(
    "recomendado",
    "fontes",
    "Onde ouvir",
    lista(f.perfis_proprios).length > 0 || lista(f.termos_busca).length > 0 || lista(f.hashtags).length > 0,
    "Sem perfis, hashtags ou termos próprios, a coleta usa os termos do DNA da marca."
  );
  item("recomendado", "concorrentes", "Concorrentes e referências", lista(f.concorrentes).length > 0, "Liste concorrentes ou referências para comparar.");
  item("recomendado", "prazo", "Prazo de entrega", tem(p.prazo), "Informe até quando o estudo é necessário.");

  const bloqueantes = itens.filter((i) => i.nivel === "bloqueante");
  const pendentes = bloqueantes.filter((i) => !i.ok).length;
  return {
    itens,
    pronto: pendentes === 0,
    pendentes,
    recomendadosPendentes: itens.filter((i) => i.nivel === "recomendado" && !i.ok).length,
    totalBloqueantes: bloqueantes.length,
  };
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
