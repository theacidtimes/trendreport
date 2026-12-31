import { notFound } from "next/navigation";
import { Radar } from "lucide-react";
import { createClient } from "@supabase/supabase-js";
import Panorama from "@/components/radar/Panorama";
import { anonimizar, contarSinais, lerDrops } from "@/lib/radar/panorama";
import type { Marca } from "@/lib/types";

// Página pública (fora do matcher do middleware, que só guarda /dashboard): o time de
// planejamento abre pelo link sem login. O uuid da marca no path é o token de acesso —
// mesmo modelo de "link com slug" dos reports. Lê via service role no servidor, escopado
// à marca do link, e nunca expõe o DNA (só nome/produto), drops de outros clientes,
// texto bruto coletado (só a contagem por fonte) nem @ de perfil nos textos dos drops.
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function serviceDb() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export default async function PainelPublico(
  props: {
    params: Promise<{ id: string }>;
  }
) {
  const params = await props.params;
  if (!UUID_RE.test(params.id)) notFound();

  const supabase = serviceDb();

  const { data: marcaData } = await supabase
    .from("marcas")
    .select("id, nome, yaml_conhecimento")
    .eq("id", params.id)
    .maybeSingle();

  if (!marcaData) notFound();
  const marca = marcaData as Marca;

  const [todos, fontes] = await Promise.all([
    lerDrops(supabase, marca.id),
    contarSinais(supabase, marca.id),
  ]);
  const drops = todos.map(anonimizar);

  const atualizado = drops[0]?.created_at
    ? new Date(drops[0].created_at).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Sao_Paulo",
      })
    : null;

  return (
    <div className="min-h-screen bg-bg">
      <div className="max-w-6xl mx-auto px-6 py-10 md:py-14 flex flex-col gap-8">
        <header className="flex flex-col gap-1">
          <span className="flex items-center gap-2 text-lime text-xs uppercase tracking-[0.14em] font-medium">
            <Radar className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />
            Trend Radar
          </span>
          <h1 className="font-serif text-white font-medium text-4xl leading-tight">
            {marca.nome}
          </h1>
          <p className="text-muted text-sm">
            {marca.yaml_conhecimento?.produto || "Sinais culturais organizados em drops de oportunidade."}
          </p>
          {atualizado && (
            <p className="text-muted/70 text-xs mt-1 tabular-nums">Atualizado em {atualizado}</p>
          )}
        </header>

        <Panorama drops={drops} fontes={fontes} agora={Date.now()} semNotas />
      </div>
    </div>
  );
}
