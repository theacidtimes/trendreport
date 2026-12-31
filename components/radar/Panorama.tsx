'use client'
import { useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import type { TrendDrop } from '@/lib/types'
import {
  combina, destaques, inicioDaSemana, porSemana, recentes,
  type ContagemFonte,
} from '@/lib/radar/panorama'
import DropCard from './DropCard'

const PASSO = 24

const STATUS = [
  ['em_alta', 'Em alta'],
  ['subindo', 'Subindo'],
  ['estabilizando', 'Estabilizando'],
  ['esfriando', 'Esfriando'],
] as const
const FUNIL = [
  ['growth', 'Growth'],
  ['base', 'Base'],
] as const

const numero = (n: number) => n.toLocaleString('pt-BR')
const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

function Chip({ ligado, onClick, children }: { ligado: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ligado}
      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold tracking-wide transition-colors ${
        ligado ? 'bg-white text-black border-white' : 'text-muted border-border hover:text-white hover:border-white/40'
      }`}
    >
      {children}
    </button>
  )
}

function Numero({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div className="rounded-2xl bg-surface border border-border px-5 py-4">
      <div className="text-muted text-xs">{rotulo}</div>
      <div className="text-white text-3xl font-medium tabular-nums mt-1">{numero(valor)}</div>
    </div>
  )
}

// `agora` vem do servidor para o HTML renderizado lá e o do navegador baterem.
export default function Panorama({ drops, fontes, agora, semNotas = false }: {
  drops: TrendDrop[]; fontes: ContagemFonte[]; agora: number; semNotas?: boolean
}) {
  const [busca, setBusca] = useState('')
  const [semana, setSemana] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [funil, setFunil] = useState<string | null>(null)
  const [porHype, setPorHype] = useState(false)
  const [visiveis, setVisiveis] = useState(PASSO)

  const semanas = useMemo(() => porSemana(drops, agora), [drops, agora])
  const emDestaque = useMemo(() => destaques(drops, agora, semNotas), [drops, agora, semNotas])
  const maior = Math.max(1, ...semanas.map((s) => s.total))
  const sinais = fontes.reduce((soma, f) => soma + f.total, 0)

  const filtrados = useMemo(() => {
    const lista = drops.filter(
      (d) =>
        (!semana || inicioDaSemana(d.created_at) === semana) &&
        (!status || d.status_hype === status) &&
        (!funil || d.categoria_funil === funil) &&
        combina(d, busca)
    )
    // `drops` já vem do mais novo para o mais antigo.
    return porHype ? [...lista].sort((a, b) => b.indice_hype - a.indice_hype) : lista
  }, [drops, semana, status, funil, busca, porHype])

  // Todo filtro volta para a primeira página.
  const aplicar = (mudanca: () => void) => {
    mudanca()
    setVisiveis(PASSO)
  }
  const filtrando = !!(busca || semana || status || funil)

  if (!drops.length) {
    return (
      <div className="rounded-3xl bg-surface border border-border p-10 text-center text-muted text-sm">
        Nenhum drop gerado ainda para esta marca.
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-10">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Numero rotulo="Drops no acervo" valor={drops.length} />
        <Numero rotulo="Nos últimos 7 dias" valor={recentes(drops, agora, 7).length} />
        <Numero rotulo="Sinais lidos pelo radar" valor={sinais} />
      </div>

      {emDestaque.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="kicker text-muted-2">Destaques dos últimos 7 dias</h2>
          <ol className="rounded-3xl bg-surface border border-border divide-y divide-border">
            {emDestaque.map((d) => (
              <li key={d.id} className="px-5 py-4 flex flex-col gap-1.5">
                <span className="font-serif text-white text-xl leading-snug">{d.insight_titulo}</span>
                <span className="text-muted text-sm leading-relaxed">{d.gancho_produto}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="kicker text-muted-2">Drops por semana</h2>
        <div className="rounded-3xl bg-surface border border-border px-4 pt-5 pb-3">
          <div className="flex items-end gap-1 h-36">
            {semanas.map((s, i) => {
              const ligada = semana === s.inicio
              return (
                <button
                  key={s.inicio}
                  type="button"
                  onClick={() => aplicar(() => setSemana(ligada ? null : s.inicio))}
                  aria-pressed={ligada}
                  aria-label={`Semana de ${diaMes(s.inicio)}: ${s.total} drops`}
                  title={`Semana de ${diaMes(s.inicio)}: ${s.total} drops`}
                  className="group flex-1 min-w-0 h-full flex flex-col items-center justify-end gap-1"
                >
                  <span className="text-[11px] text-muted tabular-nums">{s.total || ''}</span>
                  <span
                    className={`w-full max-w-7 rounded-t transition-colors ${
                      ligada ? 'bg-lime' : 'bg-purple group-hover:bg-lime/70'
                    } ${i === semanas.length - 1 && !ligada ? 'opacity-50' : ''}`}
                    style={{ height: `${Math.max(s.total ? 4 : 1, (s.total / maior) * 100)}px` }}
                  />
                </button>
              )
            })}
          </div>
          <div className="flex justify-between text-[11px] text-muted-2 tabular-nums mt-2">
            <span>{diaMes(semanas[0].inicio)}</span>
            <span>semana atual</span>
          </div>
        </div>
        <p className="text-muted-2 text-xs">Clique numa semana para ver os drops dela no acervo.</p>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="kicker text-muted-2">Acervo</h2>

        <label className="flex items-center gap-2.5 rounded-full border border-border bg-surface px-4 h-11 focus-within:border-white/40">
          <Search className="w-4 h-4 text-muted shrink-0" strokeWidth={2} />
          <span className="sr-only">Buscar no acervo</span>
          <input
            value={busca}
            onChange={(e) => aplicar(() => setBusca(e.target.value))}
            placeholder={`Buscar um assunto em ${numero(drops.length)} drops`}
            className="flex-1 min-w-0 bg-transparent text-white text-sm outline-none placeholder:text-muted-2"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2">
          {!semNotas && (
            <>
              {STATUS.map(([v, r]) => (
                <Chip key={v} ligado={status === v} onClick={() => aplicar(() => setStatus(status === v ? null : v))}>{r}</Chip>
              ))}
              <span className="w-px h-4 bg-border mx-1" />
            </>
          )}
          {FUNIL.map(([v, r]) => (
            <Chip key={v} ligado={funil === v} onClick={() => aplicar(() => setFunil(funil === v ? null : v))}>{r}</Chip>
          ))}
          {!semNotas && (
            <>
              <span className="w-px h-4 bg-border mx-1" />
              <Chip ligado={!porHype} onClick={() => aplicar(() => setPorHype(false))}>Recentes</Chip>
              <Chip ligado={porHype} onClick={() => aplicar(() => setPorHype(true))}>Maior hype</Chip>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-muted" aria-live="polite">
          <span className="tabular-nums">
            {numero(filtrados.length)} {filtrados.length === 1 ? 'drop' : 'drops'}
            {semana ? ` na semana de ${diaMes(semana)}` : ''}
          </span>
          {filtrando && (
            <button
              type="button"
              onClick={() => aplicar(() => { setBusca(''); setSemana(null); setStatus(null); setFunil(null) })}
              className="inline-flex items-center gap-1 text-white underline underline-offset-4"
            >
              <X className="w-3 h-3" /> limpar filtros
            </button>
          )}
          {!semNotas && <span className="text-muted-2">Status e hype valem para o dia em que o drop foi gerado.</span>}
        </div>

        {filtrados.length === 0 ? (
          <p className="text-muted text-sm py-6">Nenhum drop para essa busca.</p>
        ) : (
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(340px, 100%), 1fr))' }}>
            {filtrados.slice(0, visiveis).map((d) => <DropCard key={d.id} drop={d} semNotas={semNotas} />)}
          </div>
        )}

        {filtrados.length > visiveis && (
          <button
            type="button"
            onClick={() => setVisiveis(visiveis + PASSO)}
            className="self-center rounded-full border border-border text-white text-sm font-medium px-5 h-10 hover:border-white/40"
          >
            Mostrar mais ({numero(filtrados.length - visiveis)})
          </button>
        )}
      </section>

      {fontes.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="kicker text-muted-2">De onde vêm os sinais</h2>
          <div className="rounded-3xl bg-surface border border-border p-5 flex flex-col gap-3">
            {fontes.map((f) => (
              <div key={f.rotulo} className="flex items-center gap-3 text-sm">
                <span className="w-20 text-muted">{f.rotulo}</span>
                <div className="flex-1 h-2 rounded-full bg-surface-2 overflow-hidden">
                  <div className="h-full rounded-full bg-purple" style={{ width: `${(f.total / fontes[0].total) * 100}%` }} />
                </div>
                <span className="w-16 text-right text-white tabular-nums">{numero(f.total)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
