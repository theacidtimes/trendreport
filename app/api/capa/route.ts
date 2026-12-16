import { idDoVideo } from "@/lib/listening/midia";

// Capa de um vídeo do TikTok. O endereço da imagem é assinado e vence, então
// não dá para gravar: lê da página pública do vídeo na hora e redireciona (o
// oEmbed não devolve mais a capa). Só aceita URL de vídeo do TikTok e só
// redireciona para o CDN deles.
export async function GET(req: Request) {
  const url = new URL(req.url).searchParams.get("v");
  if (!url || !idDoVideo(url)) return new Response(null, { status: 400 });
  try {
    const r = await fetch(url, {
      headers: { "user-agent": "cccaramelo-faro/1.0" },
      signal: AbortSignal.timeout(8000),
    });
    const achado = (await r.text()).match(/"originCover":"((?:[^"\\]|\\.)+)"/)?.[1];
    const capa = new URL(JSON.parse(`"${achado}"`));
    if (capa.protocol !== "https:" || !/\.tiktokcdn(-[a-z]+)?\.com$/.test(capa.hostname)) throw new Error("host");
    return new Response(null, {
      status: 302,
      headers: { location: capa.href, "cache-control": "public, max-age=3600, s-maxage=3600" },
    });
  } catch {
    return new Response(null, { status: 404 }); // vídeo apagado ou privado
  }
}
