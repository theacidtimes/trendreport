import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, CircleDashed, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import MaterialUpload from "@/components/listening/MaterialUpload";
import {
  ROTULO_DECLARACAO,
  avaliarProntidao,
  marcaTemDNA,
  type Declaracao,
  type Fontes,
} from "@/lib/listening/prontidao";
import {
  adicionarHipotese,
  aprovarTeto,
  liberarParaRodar,
  removerHipotese,
  removerMaterial,
  salvarProjeto,
} from "../actions";

const FIELD =
  "w-full rounded-xl bg-surface-2 border border-border px-3.5 py-2.5 text-sm text-white placeholder:text-muted/60 focus:outline-none focus:border-purple/50 transition-colors";
const LABEL = "text-muted text-xs uppercase tracking-[0.12em] font-medium";
const CARD = "rounded-3xl bg-surface border border-border p-6 flex flex-col gap-4";
const BTN =
  "inline-flex w-fit items-center gap-2 rounded-full bg-purple text-white text-sm font-medium px-5 py-2.5 hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed";
const BTN2 =
  "inline-flex w-fit items-center gap-2 rounded-full bg-surface-2 border border-border text-white text-sm font-medium px-4 py-2 hover:border-purple/50 transition-colors";

const lista = (a?: string[]) => (a ?? []).join("\n");

function Campo({
  label,
  dica,
  children,
}: {
  label: string;
  dica?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className={LABEL}>{label}</span>
      {children}
      {dica && <span className="text-muted text-xs leading-relaxed">{dica}</span>}
    </label>
  );
}

export default async function ProjetoListeningPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const supabase = await createClient();

  const { data: p } = await supabase
    .from("listening_projeto")
    .select("*, marca:marcas(nome, yaml_conhecimento)")
    .eq("id", id)
    .maybeSingle();
  if (!p) notFound();

  const [{ data: materiais }, { data: hipoteses }] = await Promise.all([
    supabase.from("listening_material").select("id, nome, bytes, created_at").eq("projeto_id", id).order("created_at"),
    supabase.from("listening_hipotese").select("id, texto, a_favor, contra").eq("projeto_id", id).order("ordem"),
  ]);

  const marca = p.marca as { nome: string; yaml_conhecimento: unknown } | null;
  const fontes = (p.fontes ?? {}) as Fontes;
  const declaracoes = (p.declaracoes ?? []) as string[];

  const prontidao = avaliarProntidao({
    projeto: p,
    materiais: materiais?.length ?? 0,
    hipoteses: hipoteses?.length ?? 0,
    marcaTemDNA: marcaTemDNA(marca?.yaml_conhecimento),
  });
  const rodavel = p.status === "pronto";

  return (
    <div className="max-w-3xl mx-auto px-6 py-10 flex flex-col gap-6">
      <Link
        href="/dashboard/listening"
        className="inline-flex items-center gap-1.5 text-muted hover:text-white transition-colors text-sm w-fit"
      >
        <ArrowLeft className="w-4 h-4" /> Estudos
      </Link>

      <header className="flex flex-col gap-1">
        <span className="text-muted text-xs uppercase tracking-[0.12em] font-medium">{marca?.nome ?? "Marca"}</span>
        <h1 className="font-serif text-white font-medium text-3xl">{p.titulo}</h1>
      </header>

      {/* PORTÃO */}
      <section className={CARD}>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-white font-medium">Portão de prontidão</h2>
          <span className="text-muted text-xs tabular-nums">
            {prontidao.itens.length - prontidao.pendentes} de {prontidao.itens.length}
          </span>
        </div>
        <ul className="flex flex-col gap-2">
          {prontidao.itens.map((i) => (
            <li key={i.id} className="flex items-start gap-2.5 text-sm">
              {i.ok ? (
                <Check className="w-4 h-4 mt-0.5 text-lime shrink-0" strokeWidth={2.5} />
              ) : (
                <CircleDashed className="w-4 h-4 mt-0.5 text-muted-2 shrink-0" />
              )}
              <span className={i.ok ? "text-white" : "text-muted"}>
                {i.titulo}
                {i.declarado && <span className="text-muted"> · declarado: não há</span>}
                {i.pendencia && <span className="block text-xs text-muted-2 mt-0.5">{i.pendencia}</span>}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-muted text-xs leading-relaxed">
          O portão lê o que está salvo. Salve o briefing abaixo para atualizar a lista.
        </p>
        <form action={liberarParaRodar.bind(null, id)}>
          <button type="submit" disabled={!prontidao.pronto || rodavel} className={BTN}>
            {rodavel ? "Liberado para rodar" : "Liberar para rodar"}
          </button>
        </form>
        {rodavel && (
          <p className="text-muted text-xs leading-relaxed">
            A coleta e a leitura ainda não existem nesta versão. O estudo fica liberado e aguardando a rodada.
          </p>
        )}
      </section>

      {/* BRIEFING + FONTES + TETO */}
      <form action={salvarProjeto.bind(null, id)} className="flex flex-col gap-6">
        <section className={CARD}>
          <h2 className="text-white font-medium">Briefing</h2>
          <Campo label="Título">
            <input name="titulo" defaultValue={p.titulo} required className={FIELD} />
          </Campo>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Para que serve">
              <select name="objetivo" defaultValue={p.objetivo ?? ""} className={FIELD}>
                <option value="">Escolha</option>
                <option value="pitch">Pitch</option>
                <option value="cliente_ativo">Cliente ativo</option>
                <option value="estudo_interno">Estudo interno</option>
              </select>
            </Campo>
            <Campo label="Prazo">
              <input type="date" name="prazo" defaultValue={p.prazo ?? ""} className={FIELD} />
            </Campo>
          </div>
          <Campo label="O que entra" dica="Marca, produtos e linhas que o estudo cobre.">
            <textarea name="escopo_dentro" rows={3} defaultValue={p.escopo_dentro ?? ""} className={FIELD} />
          </Campo>
          <Campo label="O que fica de fora" dica="Produtos, públicos e territórios que não entram.">
            <textarea name="escopo_fora" rows={3} defaultValue={p.escopo_fora ?? ""} className={FIELD} />
          </Campo>
          <Campo label="O que o cliente não quer" dica="Com as palavras do próprio cliente, quando houver.">
            <textarea name="cliente_nao_quer" rows={3} defaultValue={p.cliente_nao_quer ?? ""} className={FIELD} />
          </Campo>
          <Campo label="Onde publicar">
            <input name="onde_publicar" defaultValue={p.onde_publicar ?? ""} className={FIELD} />
          </Campo>
        </section>

        <section className={CARD}>
          <h2 className="text-white font-medium">Onde ouvir</h2>
          <p className="text-muted text-xs leading-relaxed">
            Um item por linha. Só contas profissionais: marca, loja, canal, criador. Pessoa física não entra, nem
            nome nem @.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Perfis próprios">
              <textarea name="perfis_proprios" rows={3} defaultValue={lista(fontes.perfis_proprios)} className={FIELD} />
            </Campo>
            <Campo label="Concorrentes e referências">
              <textarea name="concorrentes" rows={3} defaultValue={lista(fontes.concorrentes)} className={FIELD} />
            </Campo>
            <Campo label="Creators">
              <textarea name="creators" rows={3} defaultValue={lista(fontes.creators)} className={FIELD} />
            </Campo>
            <Campo label="Hashtags">
              <textarea name="hashtags" rows={3} defaultValue={lista(fontes.hashtags)} className={FIELD} />
            </Campo>
            <Campo label="Termos de busca e de dor">
              <textarea name="termos_busca" rows={3} defaultValue={lista(fontes.termos_busca)} className={FIELD} />
            </Campo>
            <Campo label="Praças">
              <textarea name="pracas" rows={3} defaultValue={lista(fontes.pracas)} className={FIELD} />
            </Campo>
          </div>
        </section>

        <section className={CARD}>
          <h2 className="text-white font-medium">Custo</h2>
          <Campo
            label="Teto de coleta (US$)"
            dica="Mudar o valor desfaz a aprovação. O teto padrão do método é US$ 20."
          >
            <input name="teto_usd" type="number" step="0.01" min="0.01" max="500" defaultValue={Number(p.teto_usd)} className={FIELD} />
          </Campo>
        </section>

        <section className={CARD}>
          <h2 className="text-white font-medium">Não se aplica</h2>
          <p className="text-muted text-xs leading-relaxed">
            Marque o que realmente não existe neste estudo. Conta como preenchido no portão e fica registrado.
          </p>
          <div className="flex flex-col gap-2">
            {(Object.keys(ROTULO_DECLARACAO) as Declaracao[]).map((d) => (
              <label key={d} className="flex items-center gap-2.5 text-sm text-white">
                <input type="checkbox" name={`decl_${d}`} defaultChecked={declaracoes.includes(d)} />
                {ROTULO_DECLARACAO[d]}
              </label>
            ))}
          </div>
        </section>

        <button type="submit" className={BTN}>
          Salvar
        </button>
      </form>

      {/* APROVAÇÃO DO TETO */}
      <section className={CARD}>
        <h2 className="text-white font-medium">Aprovação do teto</h2>
        {p.teto_aprovado_em ? (
          <p className="text-sm text-white">
            US$ {Number(p.teto_usd).toFixed(2)} aprovado em{" "}
            {new Date(p.teto_aprovado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}.
          </p>
        ) : (
          <form action={aprovarTeto.bind(null, id)} className="flex flex-col gap-2">
            <p className="text-muted text-sm">
              Teto salvo: US$ {Number(p.teto_usd).toFixed(2)}. A coleta não passa disso.
            </p>
            <button type="submit" className={BTN2}>
              Aprovar US$ {Number(p.teto_usd).toFixed(2)}
            </button>
          </form>
        )}
      </section>

      {/* MATERIAL */}
      <section className={CARD}>
        <h2 className="text-white font-medium">Material do cliente</h2>
        {(materiais ?? []).length > 0 && (
          <ul className="flex flex-col gap-2">
            {(materiais ?? []).map((m) => (
              <li key={m.id} className="flex items-center gap-3 text-sm">
                <span className="text-white truncate flex-1">{m.nome}</span>
                <span className="text-muted text-xs tabular-nums">{Math.max(1, Math.round((m.bytes ?? 0) / 1024))} KB</span>
                <form action={removerMaterial.bind(null, id, m.id)}>
                  <button type="submit" aria-label={`Remover ${m.nome}`} className="text-muted hover:text-white transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {p.tenant_id ? (
          <MaterialUpload projetoId={id} tenantId={p.tenant_id} />
        ) : (
          <p className="text-muted text-xs">Estudo sem tenant: não é possível subir arquivos.</p>
        )}
      </section>

      {/* HIPÓTESES */}
      <section className={CARD}>
        <h2 className="text-white font-medium">Hipóteses</h2>
        <p className="text-muted text-xs leading-relaxed">
          Palpites do planejamento, escritos antes da coleta. No fim, cada uma volta com um veredito: sustenta, não
          sustenta ou sem dado suficiente.
        </p>
        {(hipoteses ?? []).length > 0 && (
          <ol className="flex flex-col gap-3">
            {(hipoteses ?? []).map((h, n) => (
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
        <form action={adicionarHipotese.bind(null, id)} className="flex flex-col gap-3">
          <Campo label="Nova hipótese, em uma frase">
            <input name="texto" required className={FIELD} placeholder="Ex.: Com o verão instável, a consumidora bronzeia por urgência." />
          </Campo>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo label="O que contaria a favor">
              <input name="a_favor" className={FIELD} />
            </Campo>
            <Campo label="O que contaria contra">
              <input name="contra" className={FIELD} />
            </Campo>
          </div>
          <button type="submit" className={BTN2}>
            Adicionar hipótese
          </button>
        </form>
      </section>
    </div>
  );
}
