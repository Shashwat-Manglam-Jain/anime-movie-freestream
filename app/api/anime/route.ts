import { NextRequest, NextResponse } from "next/server";

interface NormalizedItem {
  id: string;
  title: string;
  poster: string;
  score: number | string | null;
  year: number | string | null;
  genres: string[];
  href: string;
  type?: string;
  hasSub?: boolean;
  hasDub?: boolean;
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const type = searchParams.get("type") || "all";
  const page = Number(searchParams.get("page")) || 1;

  try {
    const anilistFormat =
      type === "series" ? "TV" : type === "movie" ? "MOVIE" : undefined;
    const anilistStatus = type === "latest" ? "RELEASING" : undefined;
    const anilistQuery = `query($page:Int,$perPage:Int,$sort:[MediaSort],$format:MediaFormat,$status:MediaStatus){Page(page:$page,perPage:$perPage){pageInfo{hasNextPage}media(type:ANIME,sort:$sort,format:$format,status:$status,isAdult:false){id idMal title{romaji english}coverImage{large}meanScore seasonYear format genres}}}`;
    const variables: Record<string, unknown> = {
      page, perPage: 24,
      sort: ["TRENDING_DESC", "POPULARITY_DESC"],
    };
    if (anilistFormat) variables.format = anilistFormat;
    if (anilistStatus) variables.status = anilistStatus;

    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: anilistQuery, variables }),
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 300 },
    });
    if (!res.ok) throw new Error("AniList fetch failed");
    const json = await res.json();
    const pageData = json.data?.Page;
    const items: NormalizedItem[] = (pageData?.media || []).map(
      (a: any) => ({
        id: String(a.idMal || a.id),
        title: a.title.english || a.title.romaji,
        poster: a.coverImage.large,
        score: a.meanScore ? (a.meanScore / 10).toFixed(1) : null,
        year: a.seasonYear,
        genres: a.genres || [],
        href: `/watch/mal/${a.idMal || a.id}/1/sub`,
        type: a.format || undefined,
      })
    );
    return NextResponse.json({
      items,
      hasMore: pageData?.pageInfo?.hasNextPage || false,
    });
  } catch {
    return NextResponse.json({ items: [], hasMore: false }, { status: 500 });
  }
}
