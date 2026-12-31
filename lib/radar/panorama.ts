import type { SupabaseClient } from "@supabase/supabase-js";
import type { RawDataPoint, TrendDrop } from "@/lib/types";

// Panorama do radar: o acervo inteiro de uma marca somado num lugar só.
// Tudo aqui é contagem sobre o que já está no banco, sem IA.

type Fonte = RawDataPoint["fonte"];

const FONTES: { fonte: Fonte; rotulo: string }[] = [
  { fonte: "twitter", rotulo: "X" },
  { fonte: "tiktok", rotulo: "TikTok" },
  { fonte: "reddit", rotulo: "Reddit" },
  { fonte: "news", rotulo: "Notícias" },
  { fonte: "linkedin", rotulo: "LinkedIn" },
  { fonte: "youtube", rotulo: "YouTube" },
];

export interface ContagemFonte {
  rotulo: string;
  total: number;
}

export interface Semana {
  inicio: string; // segunda-feira, AAAA-MM-DD no fuso de São Paulo
  total: number;
}

const DIA = 864e5;
const PAGINA = 1000; // teto de linhas por resposta do PostgREST

// Todos os drops da marca. Pagina porque o PostgREST corta em 1000 sem avisar.
export async function lerDrops(supabase: SupabaseClient, marcaId: string): Promise<TrendDrop[]> {
  const drops: TrendDrop[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await supabase
      .from("trends_radar")
      .select("*")
      .eq("marca_id", marcaId)
      .order("created_at", { ascending: false })
      .order("id")
      .range(de, de + PAGINA - 1);
    // Erro não pode virar "marca sem drops": quem abre o link acreditaria.
    if (error) throw new Error(`Panorama: ${error.message}`);
    drops.push(...((data ?? []) as TrendDrop[]));
    if ((data?.length ?? 0) < PAGINA) return drops;
  }
}

// Quantos sinais o radar leu, por fonte. Só a contagem: o texto bruto não sai daqui.
export async function contarSinais(supabase: SupabaseClient, marcaId: string): Promise<ContagemFonte[]> {
  const contagens = await Promise.all(
    FONTES.map(async ({ fonte, rotulo }) => {
      const { count } = await supabase
        .from("radar_raw_data")
        .select("id", { count: "exact", head: true })
        .eq("marca_id", marcaId)
        .eq("fonte", fonte);
      return { rotulo, total: count ?? 0 };
    })
  );
  return contagens.filter((c) => c.total > 0).sort((a, b) => b.total - a.total);
}

const diaSP = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

// Segunda-feira da semana em que o instante cai, no fuso de São Paulo.
export function inicioDaSemana(instante: string | number): string {
  const dia = new Date(`${diaSP.format(new Date(instante))}T00:00:00Z`);
  const desdeSegunda = (dia.getUTCDay() + 6) % 7;
  return new Date(dia.getTime() - desdeSegunda * DIA).toISOString().slice(0, 10);
}

// As últimas `n` semanas, da mais antiga para a atual, com as vazias em zero
// (semana sem drop é informação: a captura parou ou nada apareceu).
export function porSemana(drops: { created_at: string }[], agora: number, n = 16): Semana[] {
  const totais = new Map<string, number>();
  for (const d of drops) {
    const s = inicioDaSemana(d.created_at);
    totais.set(s, (totais.get(s) ?? 0) + 1);
  }
  const atual = new Date(`${inicioDaSemana(agora)}T00:00:00Z`).getTime();
  return Array.from({ length: n }, (_, i) => {
    const inicio = new Date(atual - (n - 1 - i) * 7 * DIA).toISOString().slice(0, 10);
    return { inicio, total: totais.get(inicio) ?? 0 };
  });
}

export function recentes<T extends { created_at: string }>(drops: T[], agora: number, dias: number): T[] {
  return drops.filter((d) => new Date(d.created_at).getTime() >= agora - dias * DIA);
}

// Os mais fortes entre os que entraram nos últimos 7 dias: por índice de hype ou,
// no link do cliente, por quantidade de fontes (que vale também pro acervo antigo).
export function destaques(drops: TrendDrop[], agora: number, porFontes = false, n = 3): TrendDrop[] {
  const peso = (d: TrendDrop) => (porFontes ? (d.links_fontes?.length ?? 0) : d.indice_hype)
  return recentes(drops, agora, 7)
    .sort((a, b) => peso(b) - peso(a))
    .slice(0, n);
}

// @ de perfil é dado pessoal. O lookbehind poupa e-mail (nome@dominio).
const ARROBA = /(?<![\w.])@[\w.]*\w/g;

export function semArroba(texto: string | null): string {
  return (texto ?? "").replace(ARROBA, "um perfil");
}

// Para o link do cliente: o drop sem @ de ninguém nos textos.
export function anonimizar(drop: TrendDrop): TrendDrop {
  return {
    ...drop,
    insight_titulo: semArroba(drop.insight_titulo),
    descricao_fato: semArroba(drop.descricao_fato),
    gancho_produto: semArroba(drop.gancho_produto),
  };
}

const semAcento = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

// Busca por palavras: todas precisam aparecer, em qualquer ordem, sem ligar para acento.
export function combina(drop: TrendDrop, busca: string): boolean {
  const palavras = semAcento(busca).split(/\s+/).filter(Boolean);
  if (!palavras.length) return true;
  const texto = semAcento(`${drop.insight_titulo} ${drop.descricao_fato ?? ""} ${drop.gancho_produto ?? ""}`);
  return palavras.every((p) => texto.includes(p));
}
