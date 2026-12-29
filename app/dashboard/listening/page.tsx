import Link from "next/link";
import { Ear, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import SubmitButton from "@/components/listening/SubmitButton";
import AutoTextarea from "@/components/AutoTextarea";
import { criarProjeto } from "./actions";

const STATUS: Record<string, string> = {
  rascunho: "Em alimentação",
  pronto: "Pronto para rodar",
  rodando: "Rodando",
  concluido: "Concluído",
  falhou: "Falhou",
};

const FIELD =
  "w-full rounded-xl bg-surface-2 border border-border px-3.5 py-2.5 text-sm text-white placeholder:text-muted/60 focus:outline-none focus:border-purple/50 transition-colors";

export default async function ListeningPage() {
  const supabase = await createClient();
  const [{ data: marcas }, { data: projetos }] = await Promise.all([
    supabase.from("marcas").select("id, nome").order("nome", { ascending: true }),
    supabase
      .from("listening_projeto")
      .select("id, titulo, status, prazo, created_at, marca:marcas(nome)")
      .order("created_at", { ascending: false }),
  ]);

  return (
    <div className="max-w-3xl mx-auto px-6 py-10 flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <span className="inline-flex items-center gap-2 text-muted text-xs uppercase tracking-[0.12em] font-medium">
          <Ear className="w-4 h-4" strokeWidth={1.75} /> Listening
        </span>
        <h1 className="font-serif text-white font-medium text-3xl">Estudos de listening</h1>
        <p className="text-muted text-sm leading-relaxed max-w-xl">
          O estudo roda sob demanda. Antes, o planejamento alimenta o sistema com briefing, material do
          cliente, hipóteses e fontes. A coleta só é liberada quando o portão de prontidão fecha.
        </p>
      </header>

      <form action={criarProjeto} className="rounded-3xl bg-surface border border-border p-5 flex flex-col gap-3">
        <span className="text-white text-sm font-medium">Novo estudo</span>
        <div className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-start">
          <select name="marca_id" required defaultValue="" className={FIELD}>
            <option value="" disabled>
              Marca
            </option>
            {(marcas ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
          <AutoTextarea umaLinha name="titulo" required placeholder="Título do estudo" className={FIELD} />
          <SubmitButton
            pendente="Criando…"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-purple text-white text-sm font-medium px-5 py-2.5 hover:opacity-90 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed"
          >
            Criar
          </SubmitButton>
        </div>
      </form>

      <section className="flex flex-col gap-2">
        {(projetos ?? []).length === 0 && (
          <p className="text-muted text-sm">Nenhum estudo ainda. Crie o primeiro acima.</p>
        )}
        {(projetos ?? []).map((p) => {
          const marca = p.marca as unknown as { nome: string } | null;
          return (
            <Link
              key={p.id}
              href={`/dashboard/listening/${p.id}`}
              className="group rounded-2xl bg-surface border border-border px-5 py-4 flex items-center gap-4 hover:border-purple/50 transition-colors"
            >
              <div className="flex-1 min-w-0">
                <div className="text-white text-sm font-medium break-words">{p.titulo}</div>
                <div className="text-muted text-xs mt-0.5">
                  {marca?.nome ?? "—"} · {STATUS[p.status] ?? p.status}
                  {p.prazo ? ` · prazo ${new Date(p.prazo + "T12:00:00").toLocaleDateString("pt-BR")}` : ""}
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-muted group-hover:text-white transition-colors" />
            </Link>
          );
        })}
      </section>
    </div>
  );
}
