import { Bodoni_Moda, Hanken_Grotesk, IBM_Plex_Mono } from "next/font/google";
import type { Conteudo, ItemCorpus, Lado, TipoItem, Veredito } from "@/lib/listening/leitura";
import Logo from "@/components/Logo";
import { capaDoVideo, urlDaFoto, type Foto } from "@/lib/listening/midia";
import s from "./editorial.module.css";

// O site da entrega, no padrão editorial: capa com a tese, mapa da história,
// capítulos, fato separado da leitura (com interruptor) e cartões de números.
// Tudo funciona sem JavaScript. A evidência nunca mostra o @ de quem postou.

const serif = Bodoni_Moda({ subsets: ["latin"], style: ["normal", "italic"], variable: "--f-serif" });
const corpo = Hanken_Grotesk({ subsets: ["latin"], variable: "--f-body" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "600"], variable: "--f-mono" });

const NOME_TIPO: Record<TipoItem, string> = {
  video: "Vídeo",
  comentario: "Comentário",
  noticia: "Notícia",
  post: "Post",
  forum: "Fórum",
};
const PLURAL: Record<TipoItem, string> = {
  video: "Vídeos",
  comentario: "Comentários",
  noticia: "Notícias",
  post: "Posts",
  forum: "Fóruns",
};
const VEREDITO: Record<Veredito, string> = {
  sustenta: "Sustenta",
  nao_sustenta: "Não sustenta",
  sem_dado: "Sem dado suficiente",
};
const dataBR = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : null);
const numero = (v: number) => v.toLocaleString("pt-BR");
const curto = (v: number) => new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(v);

function Evidencia({ item }: { item: ItemCorpus }) {
  const meta = [
    NOME_TIPO[item.tipo],
    dataBR(item.data),
    item.views !== undefined ? `${numero(item.views)} views` : null,
    item.curtidas !== undefined ? `${numero(item.curtidas)} curtidas` : null,
  ].filter(Boolean);
  return (
    <li>
      <p>{item.texto}</p>
      <p className={s.nota}>
        {meta.join(" · ")}
        {item.url && /^https?:\/\//.test(item.url) && (
          <>
            {" · "}
            <a href={item.url} target="_blank" rel="noopener noreferrer">
              abrir origem
            </a>
          </>
        )}
      </p>
    </li>
  );
}

function Fontes({ ids, c }: { ids: string[]; c: Conteudo }) {
  const itens = ids.map((i) => c.evidencias[i]).filter(Boolean);
  if (!itens.length) return null;
  return (
    <details className={s.fontes}>
      <summary>{itens.length === 1 ? "1 fonte" : `${itens.length} fontes`}</summary>
      <ul>
        {itens.map((i) => (
          <Evidencia key={i.id} item={i} />
        ))}
      </ul>
    </details>
  );
}

const Interpretacao = ({ texto }: { texto?: string }) =>
  texto ? (
    <p className={s.interp}>
      <span className={s.rotulo}>Leitura</span>
      {texto}
    </p>
  ) : null;

const Figura = ({ foto }: { foto?: Foto }) =>
  foto ? (
    <figure className={s.foto}>
      <img src={urlDaFoto(foto.caminho)} alt="" loading="lazy" />
      <figcaption>{foto.credito}</figcaption>
    </figure>
  ) : null;

/** Até 6 vídeos por achado, sem repetir entre achados (o set é compartilhado). */
function escolherVideos(ids: string[], c: Conteudo, usados: Set<string>): ItemCorpus[] {
  const out: ItemCorpus[] = [];
  for (const i of ids) {
    const item = c.evidencias[i];
    const v = capaDoVideo(item?.url)?.chave;
    if (!v || usados.has(v)) continue;
    usados.add(v);
    out.push(item);
    if (out.length === 6) break;
  }
  return out;
}

// Capa com link: o player embutido do TikTok não toca fora do app.
const Capas = ({ videos }: { videos: ItemCorpus[] }) =>
  videos.length ? (
    <ul className={s.capas}>
      {videos.map((v) => {
        const capa = capaDoVideo(v.url)!;
        return (
          <li key={v.url}>
            <a href={v.url!} data-rede={capa.rede} target="_blank" rel="noopener noreferrer" aria-label={`Ver vídeo no ${capa.rede}`}>
              {/* o conteúdo atrás aparece se a capa não carregar */}
              <span>Ver no {capa.rede}</span>
              <img src={capa.src} alt="" loading="lazy" referrerPolicy="no-referrer" />
            </a>
            {v.views != null && <small>{v.views.toLocaleString("pt-BR", { notation: "compact" })} views</small>}
          </li>
        );
      })}
    </ul>
  ) : null;

function Achados({ lista, c, usados }: { lista: Conteudo["resumo"]; c: Conteudo; usados: Set<string> }) {
  return (
    <>
      {lista.map((a, k) => (
        <article key={k} className={s.bloco}>
          <h3 className={s.titulo}>{a.titulo}</h3>
          <p className={s.fato}>{a.texto}</p>
          <Interpretacao texto={a.leitura} />
          <Capas videos={escolherVideos(a.evidencias, c, usados)} />
          <Fontes ids={a.evidencias} c={c} />
        </article>
      ))}
    </>
  );
}

const Argumentos = ({ nome, lado, c }: { nome: string; lado: Lado[]; c: Conteudo }) => (
  <div className={s.lado}>
    <h4>{nome}</h4>
    {lado.length === 0 && <div className={s.nota}>Nada na amostra.</div>}
    {lado.map((l, i) => (
      <div key={i}>
        <p className={s.fato}>{l.frase}</p>
        <Fontes ids={l.evidencias} c={c} />
      </div>
    ))}
  </div>
);

export default function LeituraView({
  c,
  marca,
  titulo,
  data,
  fotos = [],
}: {
  c: Conteudo;
  marca: string;
  titulo: string;
  data: string | null;
  fotos?: Foto[];
}) {
  const m = c.metodo;
  const usados = new Set<string>();
  const acervo = (c.acervo ?? Object.values(c.evidencias))
    .filter((i) => capaDoVideo(i.url) && i.tipo === "video")
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
  // a primeira foto é a capa; as outras abrem os capítulos, na ordem
  const [capa, ...demais] = fotos;
  const periodo = m.de && m.ate ? `publicados entre ${dataBR(m.de)} e ${dataBR(m.ate)}` : null;
  // a tese da capa é o primeiro achado, com a última palavra em destaque
  const tese = (c.resumo[0]?.titulo ?? titulo).replace(/\.$/, "");
  const corte = tese.lastIndexOf(" ");

  const capitulos = [
    { id: "achados", nome: "Achados", tem: c.resumo.length > 0 },
    { id: "publico", nome: "Público", tem: c.publico.length > 0 },
    { id: "fala", nome: "Como se fala", tem: c.linguagem.length > 0 },
    { id: "formatos", nome: "Formatos", tem: c.formatos.length > 0 },
    { id: "hipoteses", nome: "Hipóteses", tem: c.hipoteses.length > 0 },
    { id: "videos", nome: "Vídeos", tem: acervo.length > 0 },
    { id: "metodo", nome: "Método", tem: true },
  ].filter((x) => x.tem);
  const cabeca = (id: string) => {
    const k = capitulos.findIndex((x) => x.id === id);
    return (
      <h2 className={s.numero}>
        {String(k + 1).padStart(2, "0")} · {capitulos[k].nome}
      </h2>
    );
  };
  const tem = (id: string) => capitulos.some((x) => x.id === id);

  return (
    <div className={`${s.ed} ${serif.variable} ${corpo.variable} ${mono.variable}`}>
      <header className={s.topo}>
        <span className={s.logo}>
          <Logo size="sm" />
        </span>
        <span className={s.marca}>{marca}</span>
        <input type="checkbox" id="sem-leitura" className={s.interruptor} aria-label="Esconder a nossa leitura" />
        <label htmlFor="sem-leitura" className={s.botao}>
          <span className={s.ligado}>Leitura: ligada</span>
          <span className={s.desligado}>Leitura: desligada</span>
        </label>
        <details className={s.indice}>
          <summary className={s.botao}>Índice</summary>
          <ol>
            {capitulos.map((x) => (
              <li key={x.id}>
                <a href={`#${x.id}`}>{x.nome}</a>
              </li>
            ))}
          </ol>
        </details>
      </header>

      <div className={s.folha}>
        <section className={s.capa}>
          <p className={s.olho}>Listening{data ? ` · ${dataBR(data)}` : ""}</p>
          <h1 className={s.tese}>
            {corte > 0 ? (
              <>
                {tese.slice(0, corte)} <em>{tese.slice(corte + 1)}</em>.
              </>
            ) : (
              tese
            )}
          </h1>
          <p className={s.sub}>{titulo}</p>
          <p className={s.meta}>
            {capitulos.length} capítulos · {numero(m.lidos)} itens lidos
          </p>
          <Figura foto={capa} />
        </section>

        <nav className={s.mapa} aria-label="Mapa da história">
          <p className={s.olho}>Mapa da história</p>
          <ol>
            {capitulos.map((x) => (
              <li key={x.id}>
                <a href={`#${x.id}`}>{x.nome}</a>
              </li>
            ))}
          </ol>
          <dl className={s.legenda}>
            <div>
              <dt>Observado</dt>
              <dd>Texto corrente. “Fontes” abre os itens que mostram aquilo.</dd>
            </div>
            <div className={s.interp} style={{ marginTop: 0, padding: "14px 0", borderBottom: 0, fontSize: 16 }}>
              <dt>Leitura</dt>
              <dd>Nossa interpretação, em itálico. O botão no topo liga e desliga.</dd>
            </div>
          </dl>
        </nav>

        <div className={s.cartoes}>
          {m.totais.map((t) => (
            <div key={t.tipo} className={s.cartao}>
              <p className={s.olho}>{PLURAL[t.tipo]}</p>
              <span className={s.grande}>{numero(t.itens)}</span>
              <p className={s.nota}>
                {t.tipo === "video" && m.somas?.views
                  ? `${curto(m.somas.views)} de views somadas na amostra.`
                  : t.tipo === "comentario" && m.somas?.curtidas
                    ? `${curto(m.somas.curtidas)} de curtidas somadas na amostra.`
                    : "Na amostra lida."}
              </p>
            </div>
          ))}
        </div>
        <p className={s.meta}>
          Primeiro retrato{periodo ? `, com itens ${periodo}` : ""}. Amostra, não medida do total.
        </p>

        {tem("achados") && (
          <section id="achados" className={s.capitulo}>
            {cabeca("achados")}
            <Figura foto={demais[0]} />
            <Achados lista={c.resumo} c={c} usados={usados} />
          </section>
        )}
        {tem("publico") && (
          <section id="publico" className={s.capitulo}>
            {cabeca("publico")}
            <Figura foto={demais[1]} />
            <Achados lista={c.publico} c={c} usados={usados} />
          </section>
        )}
        {tem("fala") && (
          <section id="fala" className={s.capitulo}>
            {cabeca("fala")}
            <Figura foto={demais[2]} />
            <h3 className={s.titulo}>Nas palavras de quem comenta.</h3>
            <div className={s.fala}>
              {c.linguagem.map((l) => (
                <div key={l.expressao} className={s.cartao}>
                  <p className={s.aspas}>“{l.expressao}”</p>
                  <Fontes ids={l.evidencias} c={c} />
                </div>
              ))}
            </div>
          </section>
        )}
        {tem("formatos") && (
          <section id="formatos" className={s.capitulo}>
            {cabeca("formatos")}
            <Figura foto={demais[3]} />
            <Achados lista={c.formatos} c={c} usados={usados} />
          </section>
        )}
        {tem("hipoteses") && (
          <section id="hipoteses" className={s.capitulo}>
            {cabeca("hipoteses")}
            <Figura foto={demais[4]} />
            {c.hipoteses.map((h, k) => (
              <article key={k} className={s.bloco}>
                <span className={`${s.selo} ${s[h.veredito] ?? ""}`}>{VEREDITO[h.veredito]}</span>
                <h3 className={s.titulo} style={{ marginTop: 14 }}>
                  {h.texto}
                </h3>
                <Interpretacao texto={h.sintese} />
                <Argumentos nome="A favor" lado={h.a_favor} c={c} />
                <Argumentos nome="Contra" lado={h.contra} c={c} />
              </article>
            ))}
          </section>
        )}

        {acervo.length > 0 && (
          <section id="videos" className={s.capitulo}>
            {cabeca("videos")}
            <p>{acervo.length} vídeos, do mais visto para o menos visto. Cada capa abre o vídeo na rede de origem.</p>
            <Capas videos={acervo.slice(0, 24)} />
            {acervo.length > 24 && (
              <details className={s.fontes}>
                <summary>Ver os outros {acervo.length - 24}</summary>
                <Capas videos={acervo.slice(24)} />
              </details>
            )}
          </section>
        )}

        {demais.slice(5).map((f) => (
          <Figura key={f.caminho} foto={f} />
        ))}

        <section id="metodo" className={s.capitulo}>
          {cabeca("metodo")}
          <h3 className={s.titulo}>Até onde dá para confiar.</h3>
          {(
            [
              ["Limites", m.limites],
              ["O que a amostra não responde", c.lacunas],
              ["O que falhou na coleta", m.falhas],
            ] as const
          ).map(
            ([nome, lista]) =>
              lista.length > 0 && (
                <div key={nome}>
                  <p className={s.sobre}>{nome}</p>
                  <ul className={s.lista}>
                    {lista.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </div>
              )
          )}
        </section>

        <footer className={`${s.rodape} ${s.nota}`}>cccaramelo · {marca}</footer>
      </div>
    </div>
  );
}
