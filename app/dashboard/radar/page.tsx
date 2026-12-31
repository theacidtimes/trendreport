import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Radar } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import Sidebar from "@/components/Sidebar";
import { checkIsAdmin } from "@/lib/admin";
import DropsPanel from "@/components/radar/DropsPanel";
import RadarStatus from "@/components/radar/RadarStatus";
import type { Marca } from "@/lib/types";
import { REGIOES, parseRegiao, regiaoDe, type Regiao } from "@/lib/mercados";

export default async function RadarPage(
  props: {
    searchParams: Promise<{ regiao?: string | string[] }>;
  }
) {
  const searchParams = await props.searchParams;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const isAdmin = await checkIsAdmin(supabase);

  const { data } = await supabase
    .from("marcas")
    .select("*")
    .order("created_at", { ascending: false });

  const todas = (data ?? []) as Marca[];

  // Filtro BR / LATAM pela região do país da marca. Só aparece quando existe
  // marca nas duas regiões — com tudo no BR seria um botão que não filtra nada.
  const regiao = parseRegiao(searchParams.regiao);
  const regioesPresentes = new Set(todas.map((m) => regiaoDe(m.yaml_conhecimento?.pais)));
  const mostrarFiltro = regioesPresentes.size > 1;
  const marcas = regiao
    ? todas.filter((m) => regiaoDe(m.yaml_conhecimento?.pais) === regiao)
    : todas;

  // Panorama só de quem tem o que mostrar, com a captura ligada primeiro.
  const { data: contagens } = await supabase.from("marcas").select("id, trends_radar(count)");
  const totalDrops = new Map(
    ((contagens ?? []) as { id: string; trends_radar: { count: number }[] }[]).map(
      (m) => [m.id, m.trends_radar[0]?.count ?? 0]
    )
  );
  const comAcervo = marcas
    .filter((m) => totalDrops.get(m.id))
    .sort(
      (a, b) =>
        Number(b.status_varredura) - Number(a.status_varredura) ||
        a.nome.localeCompare(b.nome, "pt-BR")
    );

  const chip = (label: string, valor: Regiao | null) => {
    const on = regiao === valor;
    return (
      <Link
        key={label}
        href={valor ? `/dashboard/radar?regiao=${valor.toLowerCase()}` : "/dashboard/radar"}
        aria-current={on ? "page" : undefined}
        className={`rounded-full border px-4 py-1.5 text-xs font-semibold tracking-wider transition-colors ${
          on
            ? "bg-white text-black border-white"
            : "text-muted border-border hover:text-white hover:border-white/40"
        }`}
      >
        {label}
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-bg">
      <Sidebar userEmail={user?.email} isAdmin={isAdmin} />

      <main className="md:pl-20">
        <div className="max-w-6xl mx-auto px-6 py-10 md:py-14 flex flex-col gap-8">
          <div className="flex flex-col gap-2">
            <span className="flex items-center gap-2 kicker text-muted-2">
              <Radar className="w-3.5 h-3.5 text-lime shrink-0" strokeWidth={2.5} />
              Monitoramento preditivo
            </span>
            <h1 className="font-serif text-white font-medium text-3xl md:text-4xl leading-tight">
              Trend Radar
            </h1>
            <p className="text-muted text-sm max-w-2xl leading-relaxed">
              Sinais culturais coletados em tempo real e transformados em drops
              de oportunidade por marca. Ative uma marca para iniciar a
              varredura contínua.
            </p>
          </div>

          {mostrarFiltro && (
            <nav aria-label="Região" className="flex items-center gap-2">
              {chip("TODAS", null)}
              {REGIOES.map((r) => chip(r, r))}
            </nav>
          )}

          <section className="flex flex-col gap-3">
            <h2 className="kicker text-muted-2">Status da captura</h2>
            <RadarStatus marcas={marcas} />
          </section>

          {comAcervo.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="kicker text-muted-2">Panorama por marca</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {comAcervo.map((m) => (
                  <Link
                    key={m.id}
                    href={`/dashboard/radar/panorama/${m.id}`}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-white hover:border-white/40 transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${m.status_varredura ? "bg-lime" : "bg-muted-2"}`}
                        title={m.status_varredura ? "Captura ligada" : "Captura desligada"}
                      />
                      <span className="truncate">{m.nome}</span>
                    </span>
                    <span className="flex items-center gap-2 text-muted shrink-0 tabular-nums">
                      {totalDrops.get(m.id)}
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="flex flex-col gap-3">
            <h2 className="kicker text-muted-2">Drops recentes</h2>
            {/* key reseta o filtro de marca interno ao trocar de região. */}
            <DropsPanel
              key={regiao ?? "todas"}
              marcas={marcas}
              escopo={regiao ? marcas.map((m) => m.id) : undefined}
            />
          </section>
        </div>
      </main>
    </div>
  );
}
