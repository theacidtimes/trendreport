// Gera UMA leitura do listening. Chamado pelo worker da fila (processar-fila.ts).
import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";
import { executarLeitura } from "../lib/listening/gerarLeitura";

if (!(globalThis as { WebSocket?: unknown }).WebSocket) {
  (globalThis as { WebSocket?: unknown }).WebSocket = WebSocket as unknown;
}

async function main() {
  const id = process.env.LISTENING_LEITURA_ID;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!id || !url || !key) throw new Error("LISTENING_LEITURA_ID, SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são obrigatórios.");
  const supabase = createClient(url, key, { realtime: { transport: WebSocket as never } });
  if (!(await executarLeitura(supabase, id))) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
