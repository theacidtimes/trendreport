import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import LeituraView from "@/components/listening/LeituraView";
import FotoUpload from "@/components/listening/FotoUpload";
import { lerFotos, urlDaFoto } from "@/lib/listening/midia";
import SubmitButton from "@/components/listening/SubmitButton";
import type { Conteudo } from "@/lib/listening/leitura";
import { pedirLeitura, publicarLeitura, removerFoto } from "../../actions";

const BTN =
  "inline-flex w-fit items-center gap-2 rounded-full bg-purple text-white text-sm font-medium px-5 py-2.5 hover:opacity-90 disabled:opacity-40";
const BTN2 =
  "inline-flex w-fit items-center gap-2 rounded-full bg-surface-2 border border-border text-white text-sm font-medium px-4 py-2 hover:border-purple/50 disabled:opacity-60";

export default async function LeituraPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const supabase = await createClient();

  const { data: projeto } = await supabase.from("listening_projeto").select("titulo, tenant_id, fotos, marca:marcas(nome)").eq("id", id).single();
  if (!projeto) notFound();
  const fotos = lerFotos(projeto.fotos);

  const { data: ultimas } = await supabase
    .from("listening_leitura")
    .select("id, status, erro, slug, publicada_em, pedida_em, concluida_em")
    .eq("projeto_id", id)
    .order("pedida_em", { ascending: false })
    .limit(10);
  const ultima = ultimas?.[0];
  const pronta = ultimas?.find((l) => l.status === "pronta");
  const andando = ultima?.status === "na_fila" || ultima?.status === "gerando";

  const { data: corpo } = pronta
    ? await supabase.from("listening_leitura").select("conteudo").eq("id", pronta.id).single()
    : { data: null };

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-8 flex flex-col gap-6">
      <Link href={`/dashboard/listening/${id}?passo=4`} className="inline-flex items-center gap-2 text-sm text-muted hover:text-white">
        <ArrowLeft className="w-4 h-4" /> Voltar ao estudo
      </Link>
      <header className="flex flex-col gap-3">
        <h1 className="text-white text-2xl font-semibold">{projeto.titulo}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <form action={pedirLeitura.bind(null, id)}>
            <SubmitButton pendente="Pedindo…" disabled={andando} className={pronta ? BTN2 : BTN}>
              {pronta ? "Gerar de novo" : "Gerar leitura"}
            </SubmitButton>
          </form>
          {pronta && (
            <form action={publicarLeitura.bind(null, id, pronta.id, !pronta.publicada_em)}>
              <SubmitButton pendente="Salvando…" className={pronta.publicada_em ? BTN2 : BTN}>
                {pronta.publicada_em ? "Tirar do ar" : "Publicar link para o cliente"}
              </SubmitButton>
            </form>
          )}
          {pronta?.publicada_em && (
            <Link href={`/l/${pronta.slug}`} target="_blank" className="text-sm text-purple underline">
              Abrir link público
            </Link>
          )}
        </div>
        {andando && (
          <p className="text-sm text-muted">
            A leitura está sendo gerada. Leva alguns minutos: atualize a página para ver.
          </p>
        )}
        {ultima?.status === "falhou" && <p className="text-sm text-red-300">A última geração falhou: {ultima.erro}</p>}
      </header>

      <section className="rounded-3xl bg-surface border border-border p-6 flex flex-col gap-3">
        <h2 className="text-white font-medium">Fotos da entrega</h2>
        <p className="text-sm text-muted">
          A primeira é a capa; as outras abrem os capítulos, na ordem. Quem tiver o link do arquivo consegue ver a foto,
          então não suba material confidencial.
        </p>
        {fotos.length > 0 && (
          <ul className="flex flex-wrap gap-3">
            {fotos.map((f, k) => (
              <li key={f.caminho} className="w-32 flex flex-col gap-1">
                <img src={urlDaFoto(f.caminho)} alt="" className="h-24 w-32 rounded-xl object-cover" />
                <span className="text-xs text-muted truncate">{k === 0 ? "Capa · " : ""}{f.credito}</span>
                <form action={removerFoto.bind(null, id, f.caminho)}>
                  <SubmitButton pendente="Removendo…" className="text-xs text-muted underline">
                    Remover
                  </SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        )}
        {projeto.tenant_id && <FotoUpload projetoId={id} tenantId={projeto.tenant_id} />}
      </section>

      {corpo?.conteudo && pronta && (
        <LeituraView
          c={corpo.conteudo as Conteudo}
          marca={(projeto.marca as unknown as { nome: string } | null)?.nome ?? ""}
          titulo={projeto.titulo}
          data={pronta.concluida_em}
          fotos={fotos}
        />
      )}
    </main>
  );
}
