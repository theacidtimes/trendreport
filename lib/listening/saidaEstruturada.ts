// O Sonnet 5.5 recusa ferramenta obrigatória (tool_choice "tool"/"any" volta
// 400). A resposta em JSON vem por saída estruturada, que exige
// additionalProperties:false em todo objeto do schema.
import type Anthropic from "@anthropic-ai/sdk";

export function fecharSchema(s: unknown): { [k: string]: unknown } {
  const fechar = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(fechar);
    if (!v || typeof v !== "object") return v;
    const o: Record<string, unknown> = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fechar(x)]));
    if (o.type === "object") o.additionalProperties = false;
    return o;
  };
  return fechar(s) as { [k: string]: unknown };
}

export function lerResposta(res: Anthropic.Message): unknown {
  if (res.stop_reason === "max_tokens") throw new Error("A resposta da IA passou do tamanho máximo e veio cortada.");
  if (res.stop_reason === "refusal") throw new Error("A IA recusou o pedido.");
  const bloco = res.content.find((c) => c.type === "text");
  if (!bloco || bloco.type !== "text") throw new Error("A IA não devolveu resposta.");
  return JSON.parse(bloco.text);
}
