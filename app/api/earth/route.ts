import { proxyFetch } from "@/infrastructure/http/fetch";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * The whole planet as a satellite last saw it, clouds and all.
 *
 * NOAA-20 goes round fourteen times to see everywhere once, and NASA lays the
 * strips side by side as they come in. Yesterday is asked for first. A day
 * still missing strips makes a much smaller file, and the one before is used.
 */
const day = (back: number) => new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10);
const FULL = 380_000;

export async function GET() {
  for (const back of [1, 2, 3]) {
    const d = day(back);
    try {
      const r = await proxyFetch(`https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=VIIRS_NOAA20_CorrectedReflectance_TrueColor&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=2048&HEIGHT=1024&FORMAT=image/jpeg&TIME=${d}`, { signal: AbortSignal.timeout(9000) });
      if (!r.ok || !r.headers.get("content-type")?.includes("jpeg")) continue;
      const b = await r.arrayBuffer();
      if (b.byteLength < FULL) continue;
      return new Response(b, { headers: { "content-type": "image/jpeg", "x-earth-day": d, "cache-control": "public, max-age=10800, s-maxage=10800, stale-while-revalidate=86400" } });
    } catch { /* the day before, then */ }
  }
  return new Response(null, { status: 204, headers: { "cache-control": "public, max-age=600" } });
}
