import { RawDataPoint, HypeScore } from '../types'

export function scoreHype(data: RawDataPoint[]): HypeScore {
  // Densidade = conversa com profundidade (Reddit + LinkedIn). Velocidade = social rápido
  // (X + TikTok). Transbordo = imprensa (News). O peso reflete a proposta: cultura/
  // comportamento manda (85% densidade+velocidade), fato é só âncora (15%).
  const densos  = data.filter(d => d.fonte === 'reddit' || d.fonte === 'linkedin')
  const news    = data.filter(d => d.fonte === 'news')
  const rapidos = data.filter(d => d.fonte === 'twitter' || d.fonte === 'tiktok' || d.fonte === 'youtube')

  // DIMENSÃO 1 — Densidade Conversacional (65%)
  const totalComentarios = densos.reduce((acc, d) => acc + (d.comentarios || 0), 0)
  const totalUpvotes     = densos.reduce((acc, d) => acc + (d.upvotes || 0), 0)
  const threadsQuentes   = densos.filter(d => (d.comentarios || 0) > 50).length
  const densidade = Math.min(100, Math.round(
    Math.min(totalComentarios / 10, 40) +
    Math.min(totalUpvotes / 100, 30) +
    (threadsQuentes * 10)
  ))

  // DIMENSÃO 2 — Velocidade e viralização (20%): X + TikTok, sinal social rápido. Conta
  // volume de itens + engajamento somado (curtidas/comentários mapeados no collectData).
  const engajamentoRapido = rapidos.reduce((acc, d) => acc + (d.upvotes || 0) + (d.comentarios || 0), 0)
  const velocidade = Math.min(100, Math.round(
    Math.min(rapidos.length * 8, 60) +
    Math.min(engajamentoRapido / 500, 40)
  ))

  // DIMENSÃO 3 — Transbordo de Mídia (15%): peso MÍNIMO de propósito. É ancoragem factual
  // pra não alucinar sobre comentário/opinião de fórum, não pode dominar o drop.
  const fontesUnicas = new Set(
    news.map(d => { try { return new URL(d.url).hostname } catch { return d.url } })
  ).size
  const transbordo = Math.min(100, Math.round(
    Math.min(fontesUnicas * 15, 60) +
    Math.min(news.length * 5, 40)
  ))

  const total = Math.round((densidade * 0.65) + (velocidade * 0.20) + (transbordo * 0.15))

  const status: HypeScore['status'] =
    total >= 75 ? 'em_alta'      :
    total >= 50 ? 'subindo'      :
    total >= 30 ? 'estabilizando':
    'esfriando'

  return { total, densidade, transbordo, velocidade, status }
}

// Índice (0-100) de UM drop, pela evidência que ele cita. `scoreHype` não serve
// aqui: foi feito pra uma coleta inteira de Reddit e notícia, e num drop que cita
// um ou dois posts de X/TikTok dava quase sempre abaixo de 10. Sem fonte
// conferida o índice é 0, em vez de herdar a nota da varredura.
//   60% alcance: curtidas + comentários em escala log (100 mil ou mais = teto)
//   25% corroboração: quantos sinais o drop cita (5 ou mais = teto)
//   15% diversidade: quantas redes diferentes (3 ou mais = teto)
export function indiceDoDrop(sinais: RawDataPoint[]): number {
  const unicos = Array.from(new Map(sinais.map(s => [s.url, s])).values())
  if (!unicos.length) return 0
  const engajamento = unicos.reduce((acc, s) => acc + (s.upvotes || 0) + (s.comentarios || 0), 0)
  const alcance = Math.min(100, Math.log10(1 + engajamento) * 20)
  const corroboracao = Math.min(unicos.length, 5) * 20
  const diversidade = Math.min(new Set(unicos.map(s => s.fonte)).size, 3) * 100 / 3
  return Math.round(alcance * 0.6 + corroboracao * 0.25 + diversidade * 0.15)
}

// Notas de um drop: as três dimensões continuam as de `scoreHype`, só sobre os
// sinais citados; o total é o índice acima.
export function scoreForDrop(data: RawDataPoint[], links: string[]): HypeScore {
  const citados = data.filter(d => links.includes(d.url))
  return { ...scoreHype(citados), total: indiceDoDrop(citados) }
}
