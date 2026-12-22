import { cacheLife } from "next/cache";

// CelesTrak refreshes its element sets every ~2 hours and blocks clients that download the same file more often.
// Proxying through this cached route means the deployment fetches it once for every visitor.
const SOURCE = "https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=tle";

async function getCatalog() {
  "use cache";
  cacheLife({ stale: 1800, revalidate: 7200, expire: 86400 });
  const res = await fetch(SOURCE, { headers: { "User-Agent": "orbita-portfolio-demo" } });
  if (!res.ok) throw new Error(`CelesTrak responded ${res.status}`);
  const text = await res.text();
  if (!text.includes("\n1 ")) throw new Error("Unexpected catalog format");
  return text;
}

export async function GET() {
  try {
    return new Response(await getCatalog(), {
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=1800, s-maxage=1800" },
    });
  } catch {
    return new Response("upstream unavailable", { status: 502 });
  }
}
