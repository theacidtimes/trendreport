import Link from "next/link";
import type { Conteudo, ItemCorpus, TipoItem, Veredito } from "@/lib/listening/leitura";

// O site da entrega: cinco abas, navegação por ?aba= (funciona no link público
// sem JavaScript). A evidência nunca mostra o @ de quem postou.

export const ABAS = [
  { id: "leitura", nome: "Leitura" },
  { id: "publico", nome: "Público" },
  { id: "formatos", nome: "Formatos" },
  { id: "hipoteses", nome: "Hipóteses" },
  { id: "metodo", nome: "Método" },
] as const;

const NOME_TIPO: Record<TipoItem, string> = {
  video: "Vídeo do TikTok",
  comentario: "Comentário",
  noticia: "Notícia",
  post: "Post",
  forum: "Fórum",
};
const VEREDITO: Record<Veredito, { nome: string; cor: string }> = {
  sustenta: { nome: "Sustenta", cor: "text-lime border-lime/40" },
  nao_sustenta: { nome: "Não sustenta", cor: "text-red-300 border-red-400/40" },
  sem_dado: { nome: "Sem dado suficiente", cor: "text-muted border-border" },
};
const CARD = "rounded-3xl bg-surface border border-border p-6 flex flex-col gap-3";
const dataBR = (d: string | null) => (d ? d.split("-").reverse().join("/") : null);
const numero = (v: number) => v.toLocaleString("pt-BR");

function Evidencia({ item }: { item: ItemCorpus }) {
  const meta = [
    NOME_TIPO[item.tipo],
    dataBR(item.data),
    item.views !== undefined ? `${numero(item.views)} views` : null,
    item.curtidas !== undefined ? `${numero(item.curtidas)} curtidas` : null,
  ].filter(Boolean);
  return (
    <li className="rounded-xl bg-surface-2 border border-border px-3.5 py-2.5 flex flex-col gap-1">
      <p className="text-sm text-white/90 break-words">{item.texto}</p>
      <p className="text-xs text-muted">
        {meta.join(" · ")}
        {item.url && /^https?:\/\//.test(item.url) && (
          <>
            {" · "}
            <a href={item.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
              abrir origem
            </a>
          </>
        )}
      </p>
    </li>
  );
}

function Evidencias({ ids, c }: { ids: string[]; c: Conteudo }) {
  const itens = ids.map((i) => c.evidencias[i]).filter(Boolean);
  if (!itens.length) return null;
  return (
    <details>
      <summary className="cursor-pointer text-xs text-purple">
        {itens.length === 1 ? "1 evidência" : `${itens.length} evidências`}
      </summary>
      <ul className="mt-2 flex flex-col gap-2">
        {itens.map((i) => (
          <Evidencia key={i.id} item={i} />
        ))}
      </ul>
    </details>
  );
}

function Achados({ lista, c, vazio }: { lista: Conteudo["resumo"]; c: Conteudo; vazio: string }) {
  if (!lista.length) return <p className="text-muted text-sm">{vazio}</p>;
  return (
    <>
      {lista.map((a, k) => (
        <section key={k} className={CARD}>
          <h2 className="text-white font-medium text-lg leading-snug">{a.titulo}</h2>
          <p className="text-sm text-muted leading-relaxed">{a.texto}</p>
          <Evidencias ids={a.evidencias} c={c} />
        </section>
      ))}
    </>
  );
}

export default function LeituraView({ c, aba, base }: { c: Conteudo; aba?: string; base: string }) {
  const atual = ABAS.find((a) => a.id === aba)?.id ?? "leitura";
  const m = c.metodo;
  return (
    <div className="flex flex-col gap-6">
      <nav className="flex flex-wrap gap-2" aria-label="Seções do estudo">
        {ABAS.map((a) => (
          <Link
            key={a.id}
            href={`${base}?aba=${a.id}`}
            aria-current={atual === a.id ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-sm font-medium border transition-colors ${
              atual === a.id ? "bg-purple border-purple text-white" : "bg-surface-2 border-border text-muted hover:text-white"
            }`}
          >
            {a.nome}
          </Link>
        ))}
      </nav>

      <p className="text-xs text-muted">
        Primeiro retrato, a partir de {numero(m.lidos)} itens
        {m.de && m.ate ? ` publicados entre ${dataBR(m.de)} e ${dataBR(m.ate)}` : ""}. Amostra, não medida do total.
      </p>

      {atual === "leitura" && <Achados lista={c.resumo} c={c} vazio="Sem achados com evidência." />}

      {atual === "publico" && (
        <>
          <Achados lista={c.publico} c={c} vazio="A amostra não permitiu descrever o público." />
          {c.linguagem.length > 0 && (
            <section className={CARD}>
              <h2 className="text-white font-medium text-lg">Como se fala</h2>
              <ul className="flex flex-col gap-3">
                {c.linguagem.map((l) => (
                  <li key={l.expressao} className="flex flex-col gap-1">
                    <span className="text-white">“{l.expressao}”</span>
                    <Evidencias ids={l.evidencias} c={c} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {atual === "formatos" && <Achados lista={c.formatos} c={c} vazio="A amostra não permitiu comparar formatos." />}

      {atual === "hipoteses" &&
        (c.hipoteses.length === 0 ? (
          <p className="text-muted text-sm">Estudo exploratório: não havia hipótese registrada antes da coleta.</p>
        ) : (
          c.hipoteses.map((h, k) => (
            <section key={k} className={CARD}>
              <span className={`w-fit rounded-full border px-3 py-1 text-xs font-medium ${VEREDITO[h.veredito].cor}`}>
                {VEREDITO[h.veredito].nome}
              </span>
              <h2 className="text-white font-medium text-lg leading-snug">{h.texto}</h2>
              {h.sintese && <p className="text-sm text-muted leading-relaxed">{h.sintese}</p>}
              {(
                [
                  ["A favor", h.a_favor],
                  ["Contra", h.contra],
                ] as const
              ).map(([nome, lado]) => (
                <div key={nome} className="flex flex-col gap-2">
                  <h3 className="text-xs uppercase tracking-[0.12em] text-muted font-medium">{nome}</h3>
                  {lado.length === 0 && <p className="text-sm text-muted">Nada na amostra.</p>}
                  {lado.map((l, i) => (
                    <div key={i} className="flex flex-col gap-1">
                      <p className="text-sm text-white">{l.frase}</p>
                      <Evidencias ids={l.evidencias} c={c} />
                    </div>
                  ))}
                </div>
              ))}
            </section>
          ))
        ))}

      {atual === "metodo" && (
        <>
          <section className={CARD}>
            <h2 className="text-white font-medium text-lg">O que foi lido</h2>
            <ul className="text-sm text-muted flex flex-col gap-1">
              {m.totais.map((t) => (
                <li key={t.tipo}>
                  {NOME_TIPO[t.tipo]}: <span className="text-white tabular-nums">{numero(t.itens)}</span>
                </li>
              ))}
            </ul>
          </section>
          {(
            [
              ["O que falhou na coleta", m.falhas],
              ["O que a amostra não responde", c.lacunas],
              ["Até onde dá para confiar", m.limites],
            ] as const
          ).map(
            ([titulo, lista]) =>
              lista.length > 0 && (
                <section key={titulo} className={CARD}>
                  <h2 className="text-white font-medium text-lg">{titulo}</h2>
                  <ul className="list-disc pl-5 text-sm text-muted flex flex-col gap-1">
                    {lista.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </section>
              )
          )}
        </>
      )}
    </div>
  );
}
