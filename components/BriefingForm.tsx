"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Plus, TriangleAlert, Upload, X } from "lucide-react";
import * as yaml from "js-yaml";
import { createClient } from "@/lib/supabase/client";
import { mercadoDe } from "@/lib/mercados";
import {
  useBriefingState,
  type BriefingState,
} from "@/components/briefing/useBriefingState";
import AutoTextarea from "@/components/AutoTextarea";

type MarcaOption = { id: string; nome: string; pais: string | null };

// Cada país é uma marca separada ("G-Shock CO"), então o país do report sai da
// marca escolhida e nada mais na tela dizia isso: escolher "G-Shock" pensando em
// LATAM gerava um report do Brasil sem aviso. O sufixo de país é detalhe de
// cadastro e não vai pro nome do cliente no report.
function nomeSemPais(m: MarcaOption): string {
  return m.pais ? m.nome.replace(new RegExp(`\\s+${m.pais}$`, "i"), "") : m.nome;
}
function rotuloMarca(m: MarcaOption): string {
  return `${nomeSemPais(m)} · ${mercadoDe(m.pais).nome}`;
}

export default function BriefingForm({
  onLoadingChange,
  state,
}: {
  onLoadingChange?: (loading: boolean) => void;
  state?: BriefingState;
}) {
  const router = useRouter();

  // Controlado quando o modal passa um estado compartilhado (pra o assistente
  // preencher junto); senão, gerencia o próprio (uso avulso em /dashboard/new).
  const internal = useBriefingState();
  const {
    cliente,
    setCliente,
    tom,
    setTom,
    data,
    setData,
    contexto,
    setContexto,
    memes,
    setMemes,
    quero,
    setQuero,
  } = state ?? internal;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [maisAberto, setMaisAberto] = useState(false);

  // Marca cadastrada (DNA oficial) vs. report avulso (só briefing).
  // "" = ninguém escolheu ainda (bloqueia o envio quando há marcas cadastradas);
  // AVULSO = a pessoa decidiu conscientemente gerar sem DNA. Antes "" era o
  // avulso por padrão, e foi assim que dois reports da Vivo saíram sem o DNA da
  // marca (e sem o "evitar tom político" que mora nele) sem ninguém perceber.
  const AVULSO = "avulso";
  const [marcas, setMarcas] = useState<MarcaOption[]>([]);
  const [marcaId, setMarcaId] = useState("");
  const marcaPendente = marcas.length > 0 && marcaId === "";

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("marcas")
      .select("id, nome, pais:yaml_conhecimento->>pais")
      .order("nome", { ascending: true })
      .then(({ data }) => {
        if (!data) return;
        const lista = data as MarcaOption[];
        setMarcas(lista);
        // Tenant com uma marca só: ela já vem escolhida. Report avulso vira
        // exceção consciente (a pessoa troca pra "avulso"), não o default por
        // esquecimento — foi assim que dois reports da Vivo saíram sem o DNA
        // (e sem o "evitar tom político" que está nele).
        if (lista.length === 1) {
          setMarcaId((atual) => atual || lista[0].id);
          setCliente((atual) => atual || nomeSemPais(lista[0]));
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ao escolher uma marca cadastrada, o cliente passa a ser o nome dela (o DNA é
  // a fonte). Ao voltar pra avulso, libera o campo pra digitar à mão.
  function handleMarcaChange(id: string) {
    setMarcaId(id);
    const marca = marcas.find((m) => m.id === id);
    if (marca) setCliente(nomeSemPais(marca));
    // Avulso: libera o campo Cliente e apaga o nome herdado de uma marca que a
    // pessoa acabou de desmarcar, senão o report sai "avulso" com nome de marca.
    if (id === AVULSO) setCliente("");
  }

  function setLoadingState(next: boolean) {
    setLoading(next);
    onLoadingChange?.(next);
  }

  function updateMeme(index: number, value: string) {
    setMemes((prev) => prev.map((m, i) => (i === index ? value : m)));
  }

  function addMeme() {
    setMemes((prev) => [...prev, ""]);
  }

  function removeMeme(index: number) {
    setMemes((prev) => (prev.length === 1 ? [""] : prev.filter((_, i) => i !== index)));
  }

  async function handleYamlUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // permite reenviar o mesmo arquivo
    if (!file) return;

    setError("");
    try {
      const text = await file.text();
      const parsed = yaml.load(text);

      if (!parsed || typeof parsed !== "object") {
        setError("Arquivo YAML inválido.");
        return;
      }

      const b = parsed as Record<string, unknown>;
      const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

      if (b.data != null) setData(str(b.data));
      if (b.cliente != null) setCliente(str(b.cliente));
      if (b.tom != null) setTom(str(b.tom));
      if (b.contexto != null) setContexto(str(b.contexto));
      if (b.quero != null) setQuero(str(b.quero));

      if (Array.isArray(b.memes_que_vi)) {
        const list = b.memes_que_vi.map(str).filter(Boolean);
        setMemes(list.length > 0 ? list : [""]);
      }
    } catch {
      setError("Não foi possível ler o YAML. Confira o formato.");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    // Uma mensagem só com TUDO que falta, em vez de descobrir um campo por
    // tentativa. Marca conta como obrigatória quando o tenant tem marca
    // cadastrada: sem ela o report perde o DNA inteiro.
    const faltando: string[] = [];
    if (marcaPendente) faltando.push("Marca");
    if (!cliente.trim()) faltando.push("Cliente");
    if (!contexto.trim()) faltando.push("Contexto");
    if (faltando.length) {
      setError(
        `Faltam campos obrigatórios: ${faltando.join(", ")}.` +
          (marcaPendente
            ? " Escolha a marca cadastrada (ou marque \"Report avulso\" de propósito)."
            : "")
      );
      return;
    }

    // Montamos o objeto só com os campos preenchidos e deixamos o js-yaml
    // serializar — assim indentação, dois-pontos e caracteres especiais
    // saem sempre válidos, sem o analista precisar saber o que é YAML.
    const briefingObj: Record<string, unknown> = {};
    if (data) briefingObj.data = data;
    briefingObj.cliente = cliente.trim();
    if (tom.trim()) briefingObj.tom = tom.trim();
    if (contexto.trim()) briefingObj.contexto = contexto.trim();

    const memesLimpos = memes.map((m) => m.trim()).filter(Boolean);
    if (memesLimpos.length > 0) briefingObj.memes_que_vi = memesLimpos;

    if (quero.trim()) briefingObj.quero = quero.trim();

    const briefing = yaml.dump(briefingObj, { lineWidth: -1 });

    setLoadingState(true);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          briefing,
          marcaId: marcaId && marcaId !== AVULSO ? marcaId : null,
        }),
      });

      const resData = await res.json();

      if (!res.ok) {
        const base = resData.error ?? "Erro ao gerar relatório.";
        setError(resData.detail ? `${base} — ${resData.detail}` : base);
        setLoadingState(false);
        return;
      }

      // Navega direto pro /dashboard/[slug] assim que a linha "pending" existe —
      // é lá que mora o loader real, ligado ao progresso de verdade da geração
      // (ver PendingReport). Nada de animação de "concluído" falsa aqui, pra não
      // parecer que terminou e reiniciar de novo na página seguinte.
      router.push(`/dashboard/${resData.slug}`);
    } catch {
      setError("Erro de rede ao gerar relatório.");
      setLoadingState(false);
    }
  }

  // Opcional já preenchido (assistente ou arquivo) não pode ficar escondido.
  const temOpcional = !!tom.trim() || memes.some((m) => m.trim());
  // Com marca escolhida o nome vem dela; o campo só existe no report avulso.
  const pedeCliente = marcaId === AVULSO || marcas.length === 0;
  const rotulo = "text-muted text-[11px] uppercase tracking-[0.1em] font-medium font-body";
  const nota = "text-muted/60 normal-case tracking-normal";

  const fieldClass =
    "bg-surface border border-border text-white text-[15px] rounded-xl p-4 outline-none focus:border-lime transition-colors placeholder:text-muted/70 disabled:opacity-60 font-body";

  return (
    <>
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        {marcas.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <label className="text-muted text-[11px] uppercase tracking-[0.1em] font-medium font-body">
              Marca <span className="text-muted/60 normal-case tracking-normal">(usa o DNA cadastrado)</span>
            </label>
            <select
              value={marcaId}
              onChange={(e) => handleMarcaChange(e.target.value)}
              disabled={loading}
              className={`${fieldClass} [color-scheme:dark] cursor-pointer ${
                marcaPendente ? "border-amber-400/60" : ""
              }`}
            >
              <option value="" disabled>
                Selecione a marca
              </option>
              {marcas.map((m) => (
                <option key={m.id} value={m.id}>
                  {rotuloMarca(m)}
                </option>
              ))}
              <option value={AVULSO}>Report avulso (sem marca)</option>
            </select>
            {marcaPendente ? (
              <span className="text-amber-300 text-[12px] flex items-center gap-1.5">
                <TriangleAlert className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                Campo obrigatório: sem marca, o report sai sem o DNA cadastrado (tom, produto e o que evitar).
              </span>
            ) : marcaId === AVULSO ? (
              <span className="text-amber-300 text-[12px] flex items-center gap-1.5">
                <TriangleAlert className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                Report avulso: o modelo só vai saber o que estiver no briefing. Nenhum DNA de marca é aplicado.
              </span>
            ) : (
              <span className="text-muted/70 text-[12px]">
                {(() => {
                  const m = marcas.find((x) => x.id === marcaId);
                  if (!m) return null;
                  const mercado = mercadoDe(m.pais);
                  return (
                    <>
                      <span className="text-white/80">
                        Coleta e escrita: {mercado.nome}, em {mercado.idioma === "es" ? "espanhol" : "português"}.
                      </span>{" "}
                    </>
                  );
                })()}
                Com marca, radar e report bebem do mesmo DNA. O briefing segue valendo pro contexto da edição.
              </span>
            )}
          </div>
        )}

        {pedeCliente && (
          <div className="flex flex-col gap-1.5">
            <label className={rotulo}>
              Cliente <span className={nota}>(obrigatório)</span>
            </label>
            <AutoTextarea
              umaLinha
              value={cliente}
              onChange={(e) => setCliente(e.target.value)}
              placeholder="Nome do cliente"
              disabled={loading}
              className={fieldClass}
            />
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label className={rotulo}>
            O que está acontecendo <span className={nota}>(obrigatório)</span>
          </label>
          <AutoTextarea
            value={contexto}
            onChange={(e) => setContexto(e.target.value)}
            disabled={loading}
            rows={4}
            className={fieldClass}
          />
          <span className="text-muted/70 text-[12px]">
            Ex.: Brasil 3x0 Escócia ontem, Vini Jr fez 2 gols. Próximo jogo dia 29/06. Calor de 33°C.
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className={rotulo}>
            O que você quer deste report <span className={nota}>(opcional)</span>
          </label>
          <AutoTextarea
            value={quero}
            onChange={(e) => setQuero(e.target.value)}
            disabled={loading}
            className={fieldClass}
          />
          <span className="text-muted/70 text-[12px]">
            Ex.: Conectar o calor extremo com internet em casa, antes do jogo de segunda.
          </span>
        </div>

        <details
          open={maisAberto || temOpcional}
          onToggle={(e) => setMaisAberto(e.currentTarget.open)}
          className="rounded-xl border border-border px-4 py-3"
        >
          <summary className="cursor-pointer text-sm text-white font-medium">
            Mais opções <span className="text-muted font-normal">: data, tom, memes e importar arquivo</span>
          </summary>
          <div className="flex flex-col gap-4 pt-4">
            <div className="flex flex-col gap-1.5">
              <label className={rotulo}>Data</label>
              <input
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
                disabled={loading}
                className={`${fieldClass} [color-scheme:dark]`}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className={rotulo}>
                Tom <span className={nota}>(só se for diferente do tom da marca)</span>
              </label>
              <AutoTextarea
                umaLinha
                value={tom}
                onChange={(e) => setTom(e.target.value)}
                disabled={loading}
                className={fieldClass}
              />
            </div>

            <div className="flex flex-col gap-2">
              <label className={rotulo}>Memes que você viu</label>
              <div className="flex flex-col gap-2">
                {memes.map((meme, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <AutoTextarea
                      umaLinha
                      value={meme}
                      onChange={(e) => updateMeme(i, e.target.value)}
                      disabled={loading}
                      className={`${fieldClass} flex-1 min-w-0`}
                    />
                    <button
                      type="button"
                      onClick={() => removeMeme(i)}
                      disabled={loading}
                      aria-label="Remover meme"
                      className="shrink-0 w-11 h-11 rounded-xl border border-border text-muted hover:text-white hover:border-lime/40 transition-colors flex items-center justify-center disabled:opacity-60"
                    >
                      <X className="w-4 h-4" strokeWidth={2} />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={addMeme}
                disabled={loading}
                className="self-start flex items-center gap-1.5 text-sm text-muted hover:text-lime transition-colors font-body disabled:opacity-60"
              >
                <Plus className="w-4 h-4" strokeWidth={2.5} />
                Adicionar meme
              </button>
            </div>

            <label className="flex items-center gap-2 text-sm text-muted hover:text-lime cursor-pointer w-fit">
              <Upload className="w-4 h-4 shrink-0" strokeWidth={2} />
              Importar briefing pronto (arquivo .yaml)
              <input
                type="file"
                accept=".yaml,.yml,text/yaml,application/x-yaml"
                onChange={handleYamlUpload}
                disabled={loading}
                className="sr-only"
              />
            </label>
          </div>
        </details>

        <button
          type="submit"
          disabled={loading}
          className="self-end bg-lime text-black font-semibold text-sm tracking-[-0.01em] h-11 px-6 rounded-full inline-flex items-center justify-center gap-2 hover:brightness-105 transition-[filter] disabled:opacity-70 disabled:pointer-events-none"
        >
          {loading ? (
            <>
              Enviando briefing...
              <Loader2 className="w-[18px] h-[18px] animate-spin" strokeWidth={2.5} />
            </>
          ) : (
            <>
              Gerar relatório
              <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.5} />
            </>
          )}
        </button>
      </form>

      {error && (
        <p className="text-red-400 text-sm flex items-center gap-2">
          <TriangleAlert className="w-4 h-4 shrink-0" strokeWidth={2} />
          {error}
        </p>
      )}
    </>
  );
}
