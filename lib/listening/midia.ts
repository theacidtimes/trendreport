// Mídia da entrega: capas de vídeo e fotos subidas pela planner. Puro.

export type Foto = { caminho: string; credito: string };

/** id do vídeo na URL do TikTok; null para qualquer outra coisa. */
export function idDoVideo(url: string | null | undefined): string | null {
  return url?.match(/^https:\/\/(?:www\.)?tiktok\.com\/@[^/]*\/video\/(\d{8,})/)?.[1] ?? null;
}

const idDoYouTube = (url: string | null | undefined): string | null =>
  url?.match(/^https:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})/)?.[1] ?? null;

export type CapaDeVideo = { chave: string; rede: "TikTok" | "YouTube"; src: string };

/** Capa e rede de um vídeo; null para o que não é vídeo. A do YouTube tem endereço fixo. */
export function capaDoVideo(url: string | null | undefined): CapaDeVideo | null {
  const tt = idDoVideo(url);
  if (tt) return { chave: tt, rede: "TikTok", src: `/api/capa?v=${encodeURIComponent(url!)}` };
  const yt = idDoYouTube(url);
  return yt ? { chave: yt, rede: "YouTube", src: `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` } : null;
}

export function lerFotos(v: unknown): Foto[] {
  return Array.isArray(v)
    ? v.filter((f): f is Foto => !!f && typeof f.caminho === "string" && typeof f.credito === "string")
    : [];
}

export const urlDaFoto = (caminho: string) =>
  `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/listening-fotos/${caminho}`;
