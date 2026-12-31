import { SupabaseClient } from '@supabase/supabase-js'
import { HypeScore } from '../types'

const DIA = 24 * 60 * 60 * 1000
const MIN_SIMILARITY = 0.6
const MATCH_COUNT = 1000      // teto de linhas do PostgREST
const INDICE_EM_ALTA = 70     // cerca de 1 em cada 4 drops

export type HypeStatus = HypeScore['status']

// A janela precisa caber ao menos duas varreduras, senão o período "recente"
// nasce vazio (era o caso: 3 dias de janela contra varredura a cada 3 dias e meio).
export function janelaMs(intervaloHoras: number): number {
  return Math.max(7 * DIA, 2 * (intervaloHoras || 24) * 3_600_000)
}

// Status pela PARTICIPAÇÃO do tema na coleta: que fatia dos sinais de cada
// período falava dele. Contagem absoluta confundiria o tema esfriando com o
// radar coletando menos.
export function classificar(c: {
  tema: number; temaAntes: number; total: number; totalAntes: number; indice: number
}): HypeStatus {
  const forte = c.indice >= INDICE_EM_ALTA
  // Tema sem histórico: aparecendo agora.
  if (c.tema + c.temaAntes === 0) return forte ? 'em_alta' : 'subindo'
  // Marca sem período anterior pra comparar.
  if (!c.total || !c.totalAntes) return forte ? 'em_alta' : 'estabilizando'
  if (!c.temaAntes) return forte ? 'em_alta' : 'subindo'
  const razao = (c.tema / c.total) / (c.temaAntes / c.totalAntes)
  if (razao > 1.3) return forte ? 'em_alta' : 'subindo'
  if (razao < 0.7) return 'esfriando'
  return forte ? 'em_alta' : 'estabilizando'
}

// Vetor do tema = média dos sinais que o drop cita (já embeddados no cérebro).
// Comparar post com post dá similaridade muito mais estável que comparar o
// resumo escrito pelo modelo com um post.
async function vetorDoTema(supabase: SupabaseClient, marcaId: string, links: string[]): Promise<number[] | null> {
  if (!links.length) return null
  const { data, error } = await supabase
    .from('radar_raw_data')
    .select('embedding')
    .eq('marca_id', marcaId)
    .in('url', links)
    .not('embedding', 'is', null)
  if (error) throw new Error(error.message)
  const vetores: number[][] = (data ?? []).map((r: { embedding: string | number[] }) =>
    typeof r.embedding === 'string' ? JSON.parse(r.embedding) : r.embedding
  )
  if (!vetores.length) return null
  return vetores[0].map((_, i) => vetores.reduce((acc, v) => acc + v[i], 0) / vetores.length)
}

async function contarSinais(supabase: SupabaseClient, marcaId: string, de: number, ate: number): Promise<number> {
  const { count, error } = await supabase
    .from('radar_raw_data')
    .select('id', { count: 'exact', head: true })
    .eq('marca_id', marcaId)
    .gte('created_at', new Date(de).toISOString())
    .lt('created_at', new Date(ate).toISOString())
  if (error) throw new Error(error.message)
  return count ?? 0
}

// Compara o tema do drop com o histórico da marca. `runStart` deixa de fora os
// sinais inseridos nesta varredura.
export async function computeStatus(
  supabase: SupabaseClient,
  marcaId: string,
  links: string[],
  intervaloHoras: number,
  indice: number,
  runStart: number
): Promise<HypeStatus> {
  try {
    const vetor = await vetorDoTema(supabase, marcaId, links)
    if (!vetor) return 'estabilizando'

    const janela = janelaMs(intervaloHoras)
    const meio = runStart - janela
    const inicio = runStart - 2 * janela

    const [{ data, error }, total, totalAntes] = await Promise.all([
      supabase.rpc('match_radar_signals', {
        p_marca_id: marcaId,
        p_query: vetor,
        p_match_count: MATCH_COUNT,
        p_min_similarity: MIN_SIMILARITY
      }),
      contarSinais(supabase, marcaId, meio, runStart),
      contarSinais(supabase, marcaId, inicio, meio)
    ])
    if (error) throw new Error(error.message)

    const datas = ((data ?? []) as { created_at: string }[]).map(h => new Date(h.created_at).getTime())
    return classificar({
      tema: datas.filter(t => t >= meio && t < runStart).length,
      temaAntes: datas.filter(t => t >= inicio && t < meio).length,
      total,
      totalAntes,
      indice
    })
  } catch (e) {
    // Sem histórico legível não se afirma movimento nenhum.
    console.error('[RADAR] Status indisponível:', e)
    return 'estabilizando'
  }
}
