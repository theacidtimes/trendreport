import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import Sidebar from "@/components/Sidebar";
import Panorama from "@/components/radar/Panorama";
import PublicLinkButton from "@/components/admin/PublicLinkButton";
import { checkIsAdmin } from "@/lib/admin";
import { contarSinais, lerDrops } from "@/lib/radar/panorama";
import type { Marca } from "@/lib/types";

export default async function PanoramaPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase
    .from("marcas")
    .select("id, nome, yaml_conhecimento")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const marca = data as Marca;

  const [isAdmin, drops, fontes] = await Promise.all([
    checkIsAdmin(supabase),
    lerDrops(supabase, marca.id),
    contarSinais(supabase, marca.id),
  ]);

  return (
    <div className="min-h-screen bg-bg">
      <Sidebar userEmail={user.email} isAdmin={isAdmin} />

      <main className="md:pl-20">
        <div className="max-w-6xl mx-auto px-6 py-10 md:py-14 flex flex-col gap-8">
          <div className="flex flex-col gap-4">
            <Link href="/dashboard/radar" className="inline-flex items-center gap-2 text-sm text-muted hover:text-white w-fit">
              <ArrowLeft className="w-4 h-4" /> Trend Radar
            </Link>
            <div className="flex items-end justify-between gap-4 flex-wrap">
              <div className="flex flex-col gap-2">
                <span className="kicker text-muted-2">Panorama</span>
                <h1 className="font-serif text-white font-medium text-3xl md:text-4xl leading-tight">{marca.nome}</h1>
                <p className="text-muted text-sm max-w-2xl leading-relaxed">
                  O que está acontecendo na cultura em volta da marca, somado desde a primeira varredura.
                </p>
              </div>
              <PublicLinkButton marcaId={marca.id} />
            </div>
          </div>

          <Panorama key={marca.id} drops={drops} fontes={fontes} agora={Date.now()} />
        </div>
      </main>
    </div>
  );
}
