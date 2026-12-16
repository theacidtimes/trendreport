import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import LeituraView from "@/components/listening/LeituraView";
import type { Conteudo } from "@/lib/listening/leitura";

// Link público da leitura. A rpc só devolve o que foi publicado, pelo código exato.
export const metadata = { robots: { index: false, follow: false } };

export default async function LeituraPublicaPage(props: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ aba?: string }>;
}) {
  const { slug } = await props.params;
  const { aba } = await props.searchParams;
  const supabase = await createClient();
  const { data } = await supabase.rpc("leitura_publica", { p_slug: slug }).maybeSingle();
  const row = data as { titulo: string; marca: string; conteudo: Conteudo } | null;
  if (!row) notFound();

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-10 flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <p className="text-xs uppercase tracking-[0.12em] text-muted">{row.marca} · listening</p>
        <h1 className="text-white text-2xl font-semibold">{row.titulo}</h1>
      </header>
      <LeituraView c={row.conteudo} aba={aba} base={`/l/${slug}`} />
    </main>
  );
}
