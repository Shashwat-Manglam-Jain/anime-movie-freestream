import { NextRequest, NextResponse } from "next/server";

const BASE = "https://v3-cinemeta.strem.io/catalog";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  const type = req.nextUrl.searchParams.get("type") === "series" ? "series" : "movie";

  if (!q) {
    return NextResponse.json({ results: [] });
  }

  try {
    const res = await fetch(
      `${BASE}/${type}/top/search=${encodeURIComponent(q)}.json`,
      { signal: AbortSignal.timeout(5000), cache: "no-store" }
    );

    if (!res.ok) {
      return NextResponse.json({ results: [] });
    }

    const data = await res.json();
    const metas: Array<{
      id: string;
      name: string;
      releaseInfo?: string;
      poster?: string;
      genres?: string[];
    }> = data?.metas || [];

    const results = metas.slice(0, 20).map((m) => ({
      imdbId: m.id,
      title: m.name,
      year: m.releaseInfo ? parseInt(m.releaseInfo, 10) || null : null,
      poster: m.poster || null,
      genres: m.genres || [],
    }));

    return NextResponse.json(
      { results },
      { headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } }
    );
  } catch {
    return NextResponse.json({ results: [] });
  }
}
