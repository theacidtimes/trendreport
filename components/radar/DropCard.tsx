'use client'
import { Clock } from 'lucide-react'
import { TrendDrop } from '@/lib/types'

const SERIF = 'var(--font-libre-caslon), Georgia, serif'

const STATUS_CONFIG = {
  em_alta:       { bg: 'var(--lime)', color: '#0b0b0b', label: 'EM ALTA' },
  subindo:       { bg: 'var(--purple)', color: '#fff',    label: 'SUBINDO' },
  estabilizando: { bg: 'transparent', color: '#a8a29e', label: 'ESTABILIZANDO', border: '1px solid #232323' },
  esfriando:     { bg: 'transparent', color: '#6e6a66', label: 'ESFRIANDO',     border: '1px solid #232323' },
}

const FUNIL_CONFIG = {
  growth: { color: 'var(--lime)', label: '↗ GROWTH' },
  base:   { color: '#a8a29e', label: '→ BASE' },
}

// `semNotas`: link do cliente, sem status nem índices enquanto os drops antigos
// carregam as notas da fórmula anterior.
export default function DropCard({ drop, semNotas = false }: { drop: TrendDrop; semNotas?: boolean }) {
  const s = STATUS_CONFIG[drop.status_hype]
  const f = FUNIL_CONFIG[drop.categoria_funil]

  return (
    <div style={{ background: '#121212', border: '1px solid #232323', borderRadius: 28, padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: 18 }}>

      {/* header — brand + status + funnel */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {drop.marca && (
          <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.04em', padding: '3px 10px', borderRadius: 20, background: '#181818', color: '#f5f3ef', border: '1px solid #232323' }}>
            {drop.marca.nome}
          </span>
        )}
        {!semNotas && (
          <span style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.08em', padding: '3px 10px', borderRadius: 20, background: s.bg, color: s.color, border: 'border' in s ? s.border : undefined }}>
            {s.label}
          </span>
        )}
        <span style={{ fontSize: 11, fontWeight: 500, color: f.color, letterSpacing: '0.06em', marginLeft: 'auto' }}>{f.label}</span>
      </div>

      {/* meta row — captured time (left) + compact hype index (right) */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#6e6a66', fontVariantNumeric: 'tabular-nums' }}>
          <Clock size={13} strokeWidth={2} />
          {new Date(drop.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })}
        </span>
        {!semNotas && (
          <span style={{ marginLeft: 'auto', fontSize: 12, color: '#a8a29e', fontVariantNumeric: 'tabular-nums' }}>
            <span style={{ fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#6e6a66', marginRight: 6, fontFamily: 'var(--font-space-grotesk), sans-serif' }}>Índice hype</span>
            <span style={{ color: '#f5f3ef', fontWeight: 500 }}>{drop.indice_hype}</span>/100
          </span>
        )}
      </div>

      <div style={{ height: 1, background: '#232323' }} />

      <div style={{ fontFamily: SERIF, fontSize: 24, fontWeight: 500, color: '#f5f3ef', lineHeight: 1.25 }}>{drop.insight_titulo}</div>

      <p style={{ fontSize: 14, color: '#a8a29e', margin: 0, lineHeight: 1.55 }}>{drop.descricao_fato}</p>

      <div style={{ borderLeft: '2px solid var(--lime)', paddingLeft: 14, lineHeight: 1.55 }}>
        <span style={{ fontSize: 10, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--lime)', display: 'block', marginBottom: 4, fontFamily: 'var(--font-space-grotesk), sans-serif' }}>Insight</span>
        <span style={{ fontSize: 14, color: '#f5f3ef' }}>{drop.gancho_produto}</span>
      </div>

      {/* scores — clean feature rows */}
      {!semNotas && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[
            { label: 'Densidade', value: drop.score_densidade },
            { label: 'Transbordo', value: drop.score_transbordo },
            { label: 'Velocidade', value: drop.score_velocidade },
          ].map(({ label, value }) => (
            <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 12, color: '#a8a29e', width: 84, flexShrink: 0 }}>{label}</span>
              <div style={{ flex: 1, height: 6, borderRadius: 3, background: '#181818', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${value}%`, background: 'linear-gradient(90deg, var(--purple-mid), var(--lime))', borderRadius: 3 }} />
              </div>
              <span style={{ fontSize: 12, color: '#f5f3ef', fontWeight: 500, width: 24, textAlign: 'right', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
            </div>
          ))}
        </div>
      )}

      {drop.links_fontes?.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {drop.links_fontes.map((url, i) => (
            <a key={i} href={url} target="_blank" rel="noopener noreferrer"
              style={{ fontSize: 11, color: '#a8a29e', textDecoration: 'none', border: '1px solid #232323', borderRadius: 20, padding: '2px 10px' }}>
              fonte {i + 1} ↗
            </a>
          ))}
        </div>
      )}
    </div>
  )
}
