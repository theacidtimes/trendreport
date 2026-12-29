import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, CircleDashed, Sparkles, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import MaterialUpload from "@/components/listening/MaterialUpload";
import SubmitButton from "@/components/listening/SubmitButton";
import AutoTextarea from "@/components/AutoTextarea";
import {
  ROTULO_DECLARACAO,
  avaliarProntidao,
  marcaTemDNA,
  type Fontes,
} from "@/lib/listening/prontidao";
import type { Sugestao } from "@/lib/listening/sugestao";
import { montarPlano, termosDoDNA } from "@/lib/listening/coleta";
import type { EntradaLog } from "@/lib/listening/rodar";
import {
  aceitarHipotese,
  adicionarHipotese,
  aprovarTeto,
  cancelarRodada,
  lerMaterial,
  liberarParaRodar,
  pedirRodada,
  removerHipotese,
  removerMaterial,
  salvarEContinuar,
  salvarProjeto,
} from "../actions";

// A leitura do material chama o modelo com os PDFs e pode levar mais de um minuto.
export const maxDuration = 120;

const FIELD =
  "w-full rounded-xl bg-surface-2 border border-border px-3.5 py-2.5 text-sm text-white placeholder:text-muted/60 focus:outline-none focus:border-purple/50 transition-colors";
const LABEL = "text-muted text-xs uppercase tracking-[0.12em] font-medium";
const CARD = "rounded-3xl bg-surface border border-border p-6 flex flex-col gap-4";
const BTN =
  "inline-flex w-fit items-center gap-2 rounded-full bg-purple text-white text-sm font-medium px-5 py-2.5 hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed";
const BTN2 =
  "inline-flex w-fit items-center gap-2 rounded-full bg-surface-2 border border-border text-white text-sm font-medium px-4 py-2 hover:border-purple/50 transition-colors disabled:opacity-60";

const PASSOS = [
  { n: 1, titulo: "Material" },
  { n: 2, titulo: "O estudo" },
  { n: 3, titulo: "Onde ouvir" },
  { n: 4, titulo: "Custo e liberar" },
];

// Falhas antigas foram gravadas com a resposta crua da API.
const erroLegivel = (erro: string | null) =>
  !erro || /^\d{3}\s|[{}]/.test(erro) ? "Não consegui ler este arquivo agora. Tente de novo." : erro;

const lista = (a?: string[]) => (a ?? []).join("\n");

function Campo({
  label,
  dica,
  sugerido,
  marca,
  children,
}: {
  label: string;
  dica?: string;
  sugerido?: boolean;
  marca?: "obrigatório" | "opcional";
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className={LABEL}>
        {label}
        {marca && (
          <span className={`ml-2 normal-case tracking-normal ${marca === "obrigatório" ? "text-lime" : "text-muted/60"}`}>
            ({marca})
          </span>
        )}
        {sugerido && (
          <span className="ml-2 normal-case tracking-normal text-purple inline-flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> sugerido pelo material, confira
          </span>
        )}
      </span>
      {children}
      {dica && <span className="text-muted text-xs leading-relaxed">{dica}</span>}
    </label>
  );
}

export default async function ProjetoListeningPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ passo?: string }>;
}) {
  const { id } = await props.params;
  const { passo: passoQ } = await props.searchParams;
  const passo = [1, 2, 3, 4].includes(Number(passoQ)) ? Number(passoQ) : 1;
  const supabase = await createClient();

  const { data: p } = await supabase
    .from("listening_projeto")
    .select("*, marca:marcas(nome, yaml_conhecimento)")
    .eq("id", id)
    .maybeSingle();
  if (!p) notFound();

  const [{ data: materiais }, { data: hipoteses }, { data: rodadas }] = await Promise.all([
    supabase
      .from("listening_material")
      .select("id, nome, bytes, resumo, extracao, extracao_erro")
      .eq("projeto_id", id)
      .order("created_at"),
    supabase
      .from("listening_hipotese")
      .select("id, texto, a_favor, contra, status")
      .eq("projeto_id", id)
      .order("ordem"),
    supabase
      .from("listening_rodada")
      .select("id, status, teto_usd, estimativa_usd, custo_usd, log, erro, pedida_em, concluida_em")
      .eq("projeto_id", id)
      .order("pedida_em", { ascending: false })
      .limit(5),
  ]);

  const marca = p.marca as { nome: string; yaml_conhecimento: unknown } | null;
  const fontes = (p.fontes ?? {}) as Fontes;
  const sug = (p.sugestao ?? null) as Sugestao | null;
  const declaracoes = (p.declaracoes ?? []) as string[];
  const ativas = (hipoteses ?? []).filter((h) => h.status === "ativa");
  const sugeridas = (hipoteses ?? []).filter((h) => h.status === "sugerida");

  const prontidao = avaliarProntidao({
    projeto: p,
    materiais: materiais?.length ?? 0,
    hipoteses: ativas.length,
    marcaTemDNA: marcaTemDNA(marca?.yaml_conhecimento),
  });
  const liberado = p.status === "pronto";
  const podeRodar = ["pronto", "concluido", "falhou"].includes(p.status) && !!p.teto_aprovado_em;
  const ativa = (rodadas ?? []).find((r) => r.status === "na_fila" || r.status === "rodando");
  const plano = montarPlano({
    fontes,
    termosDNA: termosDoDNA(marca?.yaml_conhecimento),
    tetoUsd: Number(p.teto_usd),
  });

  // Campo salvo vence; vazio recebe a sugestão do material, marcada na tela.
  const com = (salvo: string | null | undefined, sugerido?: string) => {
    const usaSug = !salvo?.trim() && !!sugerido?.trim();
    return { valor: usaSug ? sugerido! : salvo ?? "", sugerido: usaSug };
  };
  const dentro = com(p.escopo_dentro, sug?.escopo_dentro);
  const fora = com(p.escopo_fora, sug?.escopo_fora);
  const naoQuer = com(p.cliente_nao_quer, sug?.cliente_nao_quer);
  const concorrentes = com(lista(fontes.concorrentes), lista(sug?.concorrentes));
  const termos = com(lista(fontes.termos_busca), lista(sug?.termos_busca));

  const href = (n: number) => `/dashboard/listening/${id}?passo=${n}`;

  return (
    <div className="max-w-3xl mx-auto px-6 py-10 flex flex-col gap-6">
      <Link href="/dashboard/listening" className="inline-flex items-center gap-1.5 text-muted hover:text-white transition-colors text-sm w-fit">
        <ArrowLeft className="w-4 h-4" /> Estudos
      </Link>

      <header className="flex flex-col gap-1">
        <span className={LABEL}>{marca?.nome ?? "Marca"}</span>
        <h1 className="font-serif text-white font-medium text-3xl">{p.titulo}</h1>
      </header>

      {/* PORTÃO: sempre visível, só os bloqueantes em destaque */}
      <section className="rounded-2xl bg-surface border border-border px-5 py-4 flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-white text-sm font-medium">
            {liberado
              ? "Liberado para rodar"
              : prontidao.pronto
                ? "Pronto para liberar"
                : `Faltam ${prontidao.pendentes} para liberar`}
          </span>
          <span className="text-muted text-xs tabular-nums">
            {prontidao.totalBloqueantes - prontidao.pendentes} de {prontidao.totalBloqueantes}
          </span>
        </div>
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {prontidao.itens
            .filter((i) => i.nivel === "bloqueante")
            .map((i) => (
              <li key={i.id} className="flex items-start gap-2 text-sm">
                {i.ok ? (
                  <Check className="w-4 h-4 mt-0.5 text-lime shrink-0" strokeWidth={2.5} />
                ) : (
                  <CircleDashed className="w-4 h-4 mt-0.5 text-muted-2 shrink-0" />
                )}
                <span className={i.ok ? "text-white" : "text-muted"}>
                  {i.titulo}
                  {i.declarado && <span className="text-muted"> · exploratório</span>}
                </span>
              </li>
            ))}
        </ul>
        {prontidao.recomendadosPendentes > 0 && (
          <span className="text-muted text-xs">
            {prontidao.recomendadosPendentes} recomendado(s) em aberto, não travam:{" "}
            {prontidao.itens
              .filter((i) => i.nivel === "recomendado" && !i.ok)
              .map((i) => i.titulo.toLowerCase())
              .join(", ")}
            .
          </span>
        )}
      </section>

      {/* PASSOS */}
      <nav className="flex gap-2 flex-wrap">
        {PASSOS.map((s) => (
          <Link
            key={s.n}
            href={href(s.n)}
            className={`rounded-full px-4 py-2 text-sm border transition-colors ${
              s.n === passo ? "bg-purple text-white border-purple" : "bg-surface-2 text-muted border-border hover:text-white"
            }`}
          >
            {s.n}. {s.titulo}
          </Link>
        ))}
      </nav>

      {/* PASSO 1: MATERIAL */}
      {passo === 1 && (
        <section className={CARD}>
          <h2 className="text-white font-medium">Material do cliente</h2>
          <p className="text-muted text-sm leading-relaxed">
            Suba o briefing ou o guia de marca. O sistema lê e sugere o que entra, o que fica de fora, o que o
            cliente não quer, concorrentes e hipóteses. Você só confere. Sem material, siga para o passo 2.
          </p>
          {(materiais ?? []).length > 0 && (
            <ul className="flex flex-col gap-3">
              {(materiais ?? []).map((m) => (
                <li key={m.id} className="rounded-2xl bg-surface-2 border border-border p-4 flex flex-col gap-2">
                  <div className="flex items-center gap-3 text-sm">
                    <span className="text-white break-all flex-1 min-w-0">{m.nome}</span>
                    <span className="text-muted text-xs tabular-nums">{Math.max(1, Math.round((m.bytes ?? 0) / 1024))} KB</span>
                    <form action={removerMaterial.bind(null, id, m.id)}>
                      <button type="submit" aria-label={`Remover ${m.nome}`} className="text-muted hover:text-white transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                  {m.extracao === "ok" && m.resumo && <p className="text-muted text-xs leading-relaxed">{m.resumo}</p>}
                  {m.extracao === "falhou" && (
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="text-red-400 text-xs">{erroLegivel(m.extracao_erro)}</p>
                      <form action={lerMaterial.bind(null, id)}>
                        <SubmitButton pendente="Lendo… pode levar 1 minuto" className={BTN2}>
                          Tentar de novo
                        </SubmitButton>
                      </form>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {p.tenant_id ? (
            <MaterialUpload projetoId={id} tenantId={p.tenant_id} />
          ) : (
            <p className="text-muted text-xs">Estudo sem tenant: não é possível subir arquivos.</p>
          )}
          {(materiais ?? []).length > 0 && (
            <form action={lerMaterial.bind(null, id)} className="flex flex-col gap-2 pt-2 border-t border-border">
              <SubmitButton pendente="Lendo o material… pode levar 1 minuto" className={BTN}>
                <Sparkles className="w-4 h-4" />
                {sug ? "Ler de novo e sugerir" : "Ler material e sugerir"}
              </SubmitButton>
              {sug ? (
                <span className="text-muted text-xs">
                  Sugestões prontas: veja os passos 2 e 3. Ler de novo troca as hipóteses sugeridas que você ainda não aceitou.
                </span>
              ) : (
                <span className="text-muted text-xs">Uma leitura por clique. Só PDF, texto e markdown são lidos.</span>
              )}
            </form>
          )}
          <Link href={href(2)} className={BTN2}>
            Próximo: o estudo
          </Link>
        </section>
      )}

      {/* PASSO 2: O ESTUDO + HIPÓTESES */}
      {passo === 2 && (
        <>
          <form id="form-estudo" action={salvarProjeto.bind(null, id)} className={CARD}>
            <h2 className="text-white font-medium">O estudo</h2>
            <Campo label="Título" marca="obrigatório">
              <AutoTextarea umaLinha name="titulo" defaultValue={p.titulo} required className={FIELD} />
            </Campo>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo label="Para que serve" marca="obrigatório">
                <select name="objetivo" defaultValue={p.objetivo ?? ""} className={FIELD}>
                  <option value="">Escolha</option>
                  <option value="pitch">Pitch</option>
                  <option value="cliente_ativo">Cliente ativo</option>
                  <option value="estudo_interno">Estudo interno</option>
                </select>
              </Campo>
              <Campo label="Prazo" marca="opcional">
                <input type="date" name="prazo" defaultValue={p.prazo ?? ""} className={FIELD} />
              </Campo>
            </div>
            <Campo label="O que entra" marca="opcional" sugerido={dentro.sugerido} dica="Marca, produtos e linhas que o estudo cobre.">
              <AutoTextarea name="escopo_dentro" rows={2} defaultValue={dentro.valor} className={FIELD} />
            </Campo>
            <Campo label="O que fica de fora" marca="opcional" sugerido={fora.sugerido} dica="Produtos, públicos e territórios que não entram.">
              <AutoTextarea name="escopo_fora" rows={2} defaultValue={fora.valor} className={FIELD} />
            </Campo>
            <Campo label="O que o cliente não quer" marca="opcional" sugerido={naoQuer.sugerido} dica="Com as palavras do próprio cliente.">
              <AutoTextarea name="cliente_nao_quer" rows={2} defaultValue={naoQuer.valor} className={FIELD} />
            </Campo>
            <SubmitButton className={BTN}>Salvar</SubmitButton>
          </form>

          <section className={CARD}>
            <h2 className="text-white font-medium">
              Hipóteses <span className="text-lime text-xs font-normal">(ao menos uma, ou marque exploratório)</span>
            </h2>
            <p className="text-muted text-xs leading-relaxed">
              Palpites do planejamento, escritos antes da coleta. No fim, cada uma volta com um veredito: sustenta,
              não sustenta ou sem dado suficiente.
            </p>

            {ativas.length > 0 && (
              <ol className="flex flex-col gap-3">
                {ativas.map((h, n) => (
                  <li key={h.id} className="rounded-2xl bg-surface-2 border border-border p-4 flex gap-3">
                    <span className="text-muted text-xs tabular-nums mt-0.5">H{n + 1}</span>
                    <div className="flex-1 flex flex-col gap-1 text-sm">
                      <span className="text-white">{h.texto}</span>
                      {h.a_favor && <span className="text-muted text-xs">A favor: {h.a_favor}</span>}
                      {h.contra && <span className="text-muted text-xs">Contra: {h.contra}</span>}
                    </div>
                    <form action={removerHipotese.bind(null, id, h.id)}>
                      <button type="submit" aria-label={`Remover hipótese ${n + 1}`} className="text-muted hover:text-white transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </form>
                  </li>
                ))}
              </ol>
            )}

            {sugeridas.length > 0 && (
              <div className="flex flex-col gap-3">
                <span className="text-purple text-xs inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> Sugeridas pelo material. Só contam quando você aceita.
                </span>
                <ul className="flex flex-col gap-3">
                  {sugeridas.map((h) => (
                    <li key={h.id} className="rounded-2xl border border-dashed border-purple/40 p-4 flex flex-col gap-2">
                      <div className="flex flex-col gap-1 text-sm">
                        <span className="text-white">{h.texto}</span>
                        {h.a_favor && <span className="text-muted text-xs">A favor: {h.a_favor}</span>}
                        {h.contra && <span className="text-muted text-xs">Contra: {h.contra}</span>}
                      </div>
                      <div className="flex gap-2">
                        <form action={aceitarHipotese.bind(null, id, h.id)}>
                          <SubmitButton pendente="…" className={BTN2}>
                            Aceitar
                          </SubmitButton>
                        </form>
                        <form action={removerHipotese.bind(null, id, h.id)}>
                          <SubmitButton pendente="…" className={BTN2}>
                            Descartar
                          </SubmitButton>
                        </form>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <form action={adicionarHipotese.bind(null, id)} className="flex flex-col gap-3">
              <Campo
                label="Nova hipótese, em uma frase"
                dica="Ex.: Com o verão instável, a consumidora bronzeia por urgência."
              >
                <AutoTextarea umaLinha name="texto" required className={FIELD} />
              </Campo>
              <details className="flex flex-col">
                <summary className="cursor-pointer text-sm text-muted hover:text-white">Detalhar (opcional)</summary>
                <div className="flex flex-col gap-3 pt-3">
                  <Campo label="O que contaria a favor">
                    <AutoTextarea umaLinha name="a_favor" className={FIELD} />
                  </Campo>
                  <Campo label="O que contaria contra">
                    <AutoTextarea umaLinha name="contra" className={FIELD} />
                  </Campo>
                </div>
              </details>
              <SubmitButton pendente="Adicionando…" className={BTN2}>
                Adicionar hipótese
              </SubmitButton>
            </form>

            <form action={salvarProjeto.bind(null, id)} className="flex flex-col gap-2 pt-3 border-t border-border">
              <input type="hidden" name="_decl" value="1" />
              <label className="flex items-center gap-2.5 text-sm text-white">
                <input type="checkbox" name="decl_sem_hipotese" defaultChecked={declaracoes.includes("sem_hipotese")} />
                {ROTULO_DECLARACAO.sem_hipotese}
              </label>
              <SubmitButton pendente="Salvando…" className={BTN2}>
                Salvar declaração
              </SubmitButton>
            </form>
          </section>
          {p.status === "rodando" ? (
            <Link href={href(3)} className={BTN2}>
              Próximo: onde ouvir
            </Link>
          ) : (
            <button type="submit" form="form-estudo" formAction={salvarEContinuar.bind(null, id, 3)} className={BTN}>
              Salvar e continuar: onde ouvir
            </button>
          )}
        </>
      )}

      {/* PASSO 3: ONDE OUVIR (tudo opcional) */}
      {passo === 3 && (
        <form action={salvarProjeto.bind(null, id)} className={CARD}>
          <h2 className="text-white font-medium">Onde ouvir</h2>
          <p className="text-muted text-sm leading-relaxed">
            Tudo opcional. Sem nada aqui, a coleta usa os termos do DNA da marca. Escreva um item por linha. Só
            contas profissionais: marca, loja, canal, criador. Pessoa física não entra, nem nome nem @.
          </p>
          <Campo label="Perfis próprios" dica="As contas da própria marca.">
            <AutoTextarea name="perfis_proprios" rows={2} defaultValue={lista(fontes.perfis_proprios)} className={FIELD} />
          </Campo>
          <Campo label="Concorrentes e referências" sugerido={concorrentes.sugerido}>
            <AutoTextarea name="concorrentes" rows={2} defaultValue={concorrentes.valor} className={FIELD} />
          </Campo>
          <Campo label="Termos de busca e de dor" sugerido={termos.sugerido} dica="Como as pessoas falam do assunto e das dores.">
            <AutoTextarea name="termos_busca" rows={2} defaultValue={termos.valor} className={FIELD} />
          </Campo>
          <details
            open={[fontes.creators, fontes.hashtags, fontes.pracas].some((a) => a?.length)}
            className="rounded-xl border border-border px-4 py-3"
          >
            <summary className="cursor-pointer text-sm text-white font-medium">
              Mais fontes <span className="text-muted font-normal">: creators, hashtags e praças</span>
            </summary>
            <div className="flex flex-col gap-4 pt-4">
              <Campo label="Creators">
                <AutoTextarea name="creators" rows={2} defaultValue={lista(fontes.creators)} className={FIELD} />
              </Campo>
              <Campo label="Hashtags">
                <AutoTextarea name="hashtags" rows={2} defaultValue={lista(fontes.hashtags)} className={FIELD} />
              </Campo>
              <Campo label="Praças" dica="Cidades ou regiões.">
                <AutoTextarea name="pracas" rows={2} defaultValue={lista(fontes.pracas)} className={FIELD} />
              </Campo>
            </div>
          </details>
          <div className="flex gap-2 flex-wrap">
            <button
              type="submit"
              formAction={salvarEContinuar.bind(null, id, 4)}
              disabled={p.status === "rodando"}
              className={BTN}
            >
              Salvar e continuar: custo e liberar
            </button>
            <SubmitButton className={BTN2}>Só salvar</SubmitButton>
          </div>
        </form>
      )}

      {/* PASSO 4: CUSTO E LIBERAR */}
      {passo === 4 && (
        <>
          <section className={CARD}>
            <h2 className="text-white font-medium">Custo</h2>
            <form action={salvarProjeto.bind(null, id)} className="flex flex-col gap-3">
              <Campo label="Teto de coleta (US$)" dica="Mudar o valor desfaz a aprovação. O teto padrão do método é US$ 20.">
                <input name="teto_usd" type="number" step="0.01" min="0.01" max="500" defaultValue={Number(p.teto_usd)} className={FIELD} />
              </Campo>
              <SubmitButton className={BTN2}>Salvar teto</SubmitButton>
            </form>
            {p.teto_aprovado_em ? (
              <p className="text-sm text-white">
                US$ {Number(p.teto_usd).toFixed(2)} aprovado em{" "}
                {new Date(p.teto_aprovado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}.
              </p>
            ) : (
              <form action={aprovarTeto.bind(null, id)} className="flex flex-col gap-2 pt-3 border-t border-border">
                <p className="text-muted text-sm">A coleta não passa de US$ {Number(p.teto_usd).toFixed(2)}.</p>
                <SubmitButton pendente="Aprovando…" className={BTN}>
                  Aprovar US$ {Number(p.teto_usd).toFixed(2)}
                </SubmitButton>
              </form>
            )}
          </section>

          <section className={CARD}>
            <h2 className="text-white font-medium">Liberar</h2>
            {!prontidao.pronto && (
              <ul className="flex flex-col gap-1.5 text-sm">
                {prontidao.itens
                  .filter((i) => i.nivel === "bloqueante" && !i.ok)
                  .map((i) => (
                    <li key={i.id} className="text-muted">
                      <span className="text-white">{i.titulo}:</span> {i.pendencia}
                    </li>
                  ))}
              </ul>
            )}
            <form action={liberarParaRodar.bind(null, id)}>
              <SubmitButton pendente="Liberando…" disabled={!prontidao.pronto || liberado} className={BTN}>
                {liberado ? "Liberado para rodar" : "Liberar para rodar"}
              </SubmitButton>
            </form>
            {liberado && (
              <p className="text-muted text-xs leading-relaxed">
                Estudo liberado. A coleta roda na seção abaixo.
              </p>
            )}
          </section>

          <section className={CARD}>
            <h2 className="text-white font-medium">Leitura</h2>
            <p className="text-muted text-sm">
              A leitura por hipótese e o link para o cliente, a partir do que já foi coletado.
            </p>
            <Link href={`/dashboard/listening/${id}/leitura`} className={BTN}>
              Ver leitura
            </Link>
          </section>

          <section className={CARD}>
            <h2 className="text-white font-medium">Coleta</h2>
            {plano.tarefas.length === 0 ? (
              <p className="text-muted text-sm">
                Não há o que coletar ainda. Cadastre perfis, termos ou hashtags no passo 3, ou complete os termos de
                busca no DNA da marca.
              </p>
            ) : (
              <>
                <ul className="flex flex-col gap-2 text-sm">
                  {plano.tarefas.map((t) => (
                    <li key={t.fonte} className="flex flex-col gap-0.5">
                      <span className="text-white">
                        {t.rotulo} <span className="text-muted tabular-nums">· ~US$ {t.estimativaUsd.toFixed(2)}</span>
                      </span>
                      <span className="text-muted text-xs break-words">
                        {t.fonte === "instagram"
                          ? t.entradas.map((e) => `@${e}`).join(", ")
                          : t.entradas.join(", ")}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-sm text-white">
                  Estimativa: US$ {plano.estimativaUsd.toFixed(2)} · teto da rodada: US$ {Number(p.teto_usd).toFixed(2)}
                </p>
                {plano.reduzido && (
                  <p className="text-xs text-muted leading-relaxed">
                    A estimativa passava do teto, então o plano foi encolhido (menos posts por perfil)
                    {plano.omitidas.length ? ` e ficou de fora: ${plano.omitidas.join(", ")}` : ""}. Para coletar mais,
                    aumente o teto e aprove de novo.
                  </p>
                )}
                <p className="text-xs text-muted leading-relaxed">
                  Confira os perfis acima: o sistema coleta exatamente essas contas. A estimativa é para cima; o custo
                  real aparece depois. Só conta de marca, loja ou criador: pessoa física não entra.
                </p>
                <form action={pedirRodada.bind(null, id)}>
                  <SubmitButton pendente="Pedindo…" disabled={!podeRodar || !!ativa} className={BTN}>
                    {ativa ? "Coleta em andamento" : `Rodar coleta (até US$ ${Number(p.teto_usd).toFixed(2)})`}
                  </SubmitButton>
                </form>
                {!podeRodar && !ativa && (
                  <p className="text-muted text-xs">Libere o estudo e aprove o teto acima para rodar.</p>
                )}
              </>
            )}

            {(rodadas ?? []).length > 0 && (
              <ul className="flex flex-col gap-3 pt-3 border-t border-border">
                {(rodadas ?? []).map((r) => {
                  const log = (r.log ?? []) as EntradaLog[];
                  const itens = log.reduce((a, e) => a + e.itens, 0);
                  const rotulo: Record<string, string> = {
                    na_fila: "Na fila (começa em até 1 minuto)",
                    rodando: "Rodando",
                    concluida: "Concluída",
                    falhou: "Falhou",
                    cancelada: "Cancelada",
                  };
                  return (
                    <li key={r.id} className="rounded-2xl bg-surface-2 border border-border p-4 flex flex-col gap-1.5 text-sm">
                      <span className="text-white font-medium">
                        {rotulo[r.status] ?? r.status}
                        <span className="text-muted font-normal">
                          {" "}
                          · {new Date(r.pedida_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                        </span>
                      </span>
                      <span className="text-muted text-xs tabular-nums">
                        {itens} itens · custo real US$ {Number(r.custo_usd).toFixed(2)} de US$ {Number(r.teto_usd).toFixed(2)}
                      </span>
                      {log.map((e) => (
                        <span key={e.fonte} className="text-xs text-muted">
                          {e.rotulo}: {e.estado === "ok" ? `${e.itens} itens` : e.estado}
                          {e.detalhe ? ` (${e.detalhe})` : ""}
                        </span>
                      ))}
                      {r.erro && <span className="text-xs text-red-300">{r.erro}</span>}
                      {r.status === "na_fila" && (
                        <form action={cancelarRodada.bind(null, id, r.id)}>
                          <SubmitButton pendente="…" className={BTN2}>
                            Cancelar
                          </SubmitButton>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            
          </section>
        </>
      )}
    </div>
  );
}
