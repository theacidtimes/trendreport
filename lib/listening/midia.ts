// Mídia da entrega: embeds do TikTok e fotos subidas pela planner. Puro.

export type Foto = { caminho: string; credito: string };

/** id do vídeo na URL do TikTok; null para qualquer outra coisa. */
export function idDoVideo(url: string | null | undefined): string | null {
  return url?.match(/^https:\/\/(?:www\.)?tiktok\.com\/@[^/]*\/video\/(\d{8,})/)?.[1] ?? null;
}

export function lerFotos(v: unknown): Foto[] {
  return Array.isArray(v)
    ? v.filter((f): f is Foto => !!f && typeof f.caminho === "string" && typeof f.credito === "string")
    : [];
}

export const urlDaFoto = (caminho: string) =>
  `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/listening-fotos/${caminho}`;
