"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { registrarFoto } from "@/app/dashboard/listening/actions";

// Sobe direto para o bucket (a policy confere o tenant no primeiro segmento).
// O crédito é obrigatório: foto sem crédito não entra na entrega.
export default function FotoUpload({ projetoId, tenantId }: { projetoId: string; tenantId: string }) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [credito, setCredito] = useState("");
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(file: File | undefined) {
    if (!file) return;
    setErro(null);
    setBusy(true);
    try {
      const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[file.type];
      if (!ext) throw new Error("Use JPG, PNG ou WebP.");
      if (file.size > 8 * 1024 * 1024) throw new Error("A foto passa de 8 MB.");
      const caminho = `${tenantId}/${projetoId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await createClient().storage.from("listening-fotos").upload(caminho, file, { contentType: file.type });
      if (error) throw new Error(error.message);
      await registrarFoto(projetoId, { caminho, credito });
      setCredito("");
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
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={credito}
          onChange={(e) => setCredito(e.target.value)}
          placeholder="Crédito da foto (ex.: Divulgação Australian Gold)"
          aria-label="Crédito da foto"
          className="min-w-64 flex-1 rounded-xl bg-surface-2 border border-border px-3.5 py-2 text-sm text-white placeholder:text-muted/60"
        />
        <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => enviar(e.target.files?.[0])} />
        <button
          type="button"
          disabled={busy || !credito.trim()}
          onClick={() => ref.current?.click()}
          className="rounded-full bg-surface-2 border border-border text-white text-sm font-medium px-4 py-2 disabled:opacity-40"
        >
          {busy ? "Enviando…" : "Subir foto"}
        </button>
      </div>
      {erro && <span className="text-red-400 text-xs">{erro}</span>}
    </div>
  );
}
