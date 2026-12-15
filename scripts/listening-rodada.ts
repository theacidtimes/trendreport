import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";
import { executarRodada } from "../lib/listening/rodar";

// Executa UMA rodada de coleta do listening. Chamado pelo worker da fila
// (scripts/processar-fila.ts) em processo separado, como o gerador de report:
// uma rodada que estoura memória ou lança não derruba o worker.
//
// Uso: LISTENING_RODADA_ID=<uuid> tsx scripts/listening-rodada.ts

if (!(globalThis as { WebSocket?: unknown }).WebSocket) {
  (globalThis as { WebSocket?: unknown }).WebSocket = WebSocket as unknown;
}

async function main() {
  const id = process.env.LISTENING_RODADA_ID;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!id) throw new Error("LISTENING_RODADA_ID é obrigatório.");
  if (!url || !key) throw new Error("SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são obrigatórios.");
  if (!process.env.APIFY_TOKEN) throw new Error("APIFY_TOKEN é obrigatório.");

  const supabase = createClient(url, key, { realtime: { transport: WebSocket as never } });
  const ok = await executarRodada(supabase, id);
  if (!ok) process.exitCode = 1;
}

main().catch((e) => {
  console.error("[LISTENING] erro fatal:", e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
});
