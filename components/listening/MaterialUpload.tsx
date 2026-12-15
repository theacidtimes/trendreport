"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, UploadCloud } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { registrarMaterial } from "@/app/dashboard/listening/actions";

const MAX_MB = 25;
const ACEITOS = ".pdf,.docx,.doc,.pptx,.xlsx,.csv,.txt,.md";

// O arquivo sobe direto para o bucket privado (a policy confere o tenant no
// primeiro segmento do caminho) e só depois a linha é registrada no servidor.
export default function MaterialUpload({ projetoId, tenantId }: { projetoId: string; tenantId: string }) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(files: FileList | null) {
    if (!files?.length) return;
    setErro(null);
    setBusy(true);
    try {
      const supabase = createClient();
      for (const file of Array.from(files)) {
        if (file.size > MAX_MB * 1024 * 1024) throw new Error(`${file.name} passa de ${MAX_MB} MB.`);
        const seguro = file.name.replace(/[^\w.\-]+/g, "_");
        const path = `${tenantId}/${projetoId}/${crypto.randomUUID()}-${seguro}`;
        const { error } = await supabase.storage.from("listening-material").upload(path, file, {
          contentType: file.type || undefined,
        });
        if (error) throw new Error(`${file.name}: ${error.message}`);
        await registrarMaterial(projetoId, {
          nome: file.name,
          mime: file.type,
          bytes: file.size,
          storage_path: path,
        });
      }
      router.refresh();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha no envio.");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={ref}
        type="file"
        multiple
        accept={ACEITOS}
        className="hidden"
        onChange={(e) => enviar(e.target.files)}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => ref.current?.click()}
        className="inline-flex w-fit items-center gap-2 rounded-full bg-surface-2 border border-border text-white text-sm font-medium px-4 py-2 hover:border-purple/50 transition-colors disabled:opacity-60"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
        {busy ? "Enviando…" : "Subir documento"}
      </button>
      <span className="text-muted text-xs">PDF, Word, deck, planilha ou texto, até {MAX_MB} MB cada.</span>
      {erro && <span className="text-red-400 text-xs">{erro}</span>}
    </div>
  );
}
