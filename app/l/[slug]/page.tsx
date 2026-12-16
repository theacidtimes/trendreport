import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import LeituraView from "@/components/listening/LeituraView";
import { lerFotos } from "@/lib/listening/midia";
import type { Conteudo } from "@/lib/listening/leitura";

// Link público da leitura. A rpc só devolve o que foi publicado, pelo código exato.
export const metadata = { robots: { index: false, follow: false } };

export default async function LeituraPublicaPage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("leitura_publica", { p_slug: slug }).maybeSingle();
  const row = data as { titulo: string; marca: string; conteudo: Conteudo; fotos: unknown; publicada_em: string } | null;
  if (!row) notFound();

  return (
    <main className="min-h-screen">
      <LeituraView c={row.conteudo} marca={row.marca} titulo={row.titulo} data={row.publicada_em} fotos={lerFotos(row.fotos)} />
    </main>
  );
}
