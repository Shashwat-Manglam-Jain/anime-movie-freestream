import type { JikanAnime, JikanSearchResponse } from "./types";
import type { AnimeRelation, AnimeRecommendation, SeasonEntry } from "./jikan";

const ANILIST_URL = "https://graphql.anilist.co";
const TIMEOUT_MS = 5000;

async function query<T>(gql: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(ANILIST_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: gql, variables }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    next: { revalidate: 300 },
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors[0].message);
  return json.data;
}

const MEDIA_FIELDS = `
  id idMal
  title { romaji english native }
  coverImage { extraLarge large color }
  bannerImage
  description(asHtml: false)
  episodes status format season seasonYear
  duration genres meanScore popularity isAdult
  nextAiringEpisode { episode timeUntilAiring airingAt }
  studios(isMain: true) { nodes { id name isAnimationStudio } }
`;

const DETAIL_QUERY = `
query($id: Int, $idMal: Int) {
  Media(id: $id, idMal: $idMal, type: ANIME) {
    ${MEDIA_FIELDS}
    relations {
      edges {
        relationType
        node { id idMal title { romaji english } coverImage { large color } type format }
      }
    }
    recommendations(perPage: 12) {
      nodes {
        mediaRecommendation {
          id idMal title { romaji english } coverImage { large color } meanScore format
        }
      }
    }
  }
}`;

const SEARCH_QUERY = `
query($search: String, $page: Int, $perPage: Int) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { hasNextPage lastPage }
    media(search: $search, type: ANIME, sort: SEARCH_MATCH, isAdult: false) {
      ${MEDIA_FIELDS}
    }
  }
}`;

const TRENDING_QUERY = `
query($page: Int, $perPage: Int, $sort: [MediaSort], $format: MediaFormat, $status: MediaStatus) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { hasNextPage lastPage }
    media(type: ANIME, sort: $sort, format: $format, status: $status, isAdult: false) {
      ${MEDIA_FIELDS}
    }
  }
}`;

interface AniListMedia {
  id: number;
  idMal: number | null;
  title: { romaji: string; english: string | null; native: string | null };
  coverImage: { extraLarge: string; large: string; color: string | null };
  bannerImage: string | null;
  description: string | null;
  episodes: number | null;
  status: string | null;
  format: string | null;
  season: string | null;
  seasonYear: number | null;
  duration: number | null;
  genres: string[];
  meanScore: number | null;
  popularity: number | null;
  isAdult: boolean;
  nextAiringEpisode: { episode: number; timeUntilAiring: number; airingAt: number } | null;
  studios: { nodes: { id: number; name: string; isAnimationStudio: boolean }[] };
  relations?: {
    edges: {
      relationType: string;
      node: {
        id: number;
        idMal: number | null;
        title: { romaji: string; english: string | null };
        coverImage: { large: string; color: string | null };
        type: string;
        format: string | null;
      };
    }[];
  };
  recommendations?: {
    nodes: {
      mediaRecommendation: {
        id: number;
        idMal: number | null;
        title: { romaji: string; english: string | null };
        coverImage: { large: string; color: string | null };
        meanScore: number | null;
        format: string | null;
      } | null;
    }[];
  };
}

function mediaToJikan(m: AniListMedia): JikanAnime {
  const title = m.title.english || m.title.romaji;
  const img = m.coverImage.large || m.coverImage.extraLarge;
  return {
    mal_id: m.idMal || m.id,
    title,
    title_english: m.title.english,
    title_japanese: m.title.native,
    images: {
      jpg: { image_url: img, large_image_url: img },
      webp: { image_url: img, large_image_url: img },
    },
    score: m.meanScore ? m.meanScore / 10 : null,
    episodes: m.episodes,
    synopsis: m.description,
    status: m.status || "Unknown",
    rating: null,
    year: m.seasonYear,
    genres: m.genres.map((g, i) => ({ mal_id: i, name: g })),
    studios: m.studios.nodes.map((s, i) => ({ mal_id: i, name: s.name })),
    type: m.format || null,
  };
}

const RELATION_MAP: Record<string, string> = {
  PREQUEL: "Prequel",
  SEQUEL: "Sequel",
  PARENT: "Parent Story",
  SIDE_STORY: "Side Story",
  SPIN_OFF: "Spin-Off",
  ALTERNATIVE: "Alternative Version",
  SUMMARY: "Summary",
  FULL_STORY: "Full Story",
};

function extractRelations(media: AniListMedia): AnimeRelation[] {
  if (!media.relations) return [];
  const grouped: Record<string, AnimeRelation> = {};
  for (const edge of media.relations.edges) {
    if (edge.node.type !== "ANIME") continue;
    const rel = RELATION_MAP[edge.relationType] || edge.relationType;
    if (!grouped[rel]) grouped[rel] = { relation: rel, entry: [] };
    grouped[rel].entry.push({
      mal_id: edge.node.idMal || edge.node.id,
      type: "anime",
      name: edge.node.title.english || edge.node.title.romaji,
      url: "",
    });
  }
  return Object.values(grouped);
}

function extractSeasonChain(media: AniListMedia): SeasonEntry[] {
  if (!media.relations) return [];
  const currentId = media.idMal || media.id;
  const currentName = media.title.english || media.title.romaji;

  const prequels: SeasonEntry[] = [];
  const sequels: SeasonEntry[] = [];

  for (const edge of media.relations.edges) {
    if (edge.node.type !== "ANIME") continue;
    const malId = edge.node.idMal || edge.node.id;
    const name = edge.node.title.english || edge.node.title.romaji;
    if (edge.relationType === "PREQUEL") {
      prequels.push({ mal_id: malId, name, position: "prequel" });
    } else if (edge.relationType === "SEQUEL") {
      sequels.push({ mal_id: malId, name, position: "sequel" });
    }
  }

  if (prequels.length === 0 && sequels.length === 0) return [];
  return [
    ...prequels,
    { mal_id: currentId, name: currentName, position: "current" },
    ...sequels,
  ];
}

function extractRecommendations(media: AniListMedia): AnimeRecommendation[] {
  if (!media.recommendations) return [];
  return media.recommendations.nodes
    .filter((n) => n.mediaRecommendation)
    .map((n) => {
      const r = n.mediaRecommendation!;
      const img = r.coverImage.large;
      return {
        mal_id: r.idMal || r.id,
        title: r.title.english || r.title.romaji,
        images: {
          jpg: { large_image_url: img },
          webp: { large_image_url: img },
        },
        url: "",
      };
    });
}

export interface AnimeFullDetail {
  anime: JikanAnime;
  relations: AnimeRelation[];
  recommendations: AnimeRecommendation[];
  seasonChain: SeasonEntry[];
  anilistId: number;
}

export async function getAnimeFullDetail(opts: { malId?: number; anilistId?: number }): Promise<AnimeFullDetail> {
  const variables: Record<string, unknown> = {};
  if (opts.anilistId) variables.id = opts.anilistId;
  else if (opts.malId) variables.idMal = opts.malId;
  else throw new Error("malId or anilistId required");

  const data = await query<{ Media: AniListMedia }>(DETAIL_QUERY, variables);
  const m = data.Media;
  return {
    anime: mediaToJikan(m),
    relations: extractRelations(m),
    recommendations: extractRecommendations(m),
    seasonChain: extractSeasonChain(m),
    anilistId: m.id,
  };
}

export async function searchAnime(
  search: string,
  page: number = 1,
  perPage: number = 24
): Promise<JikanSearchResponse> {
  const data = await query<{ Page: { pageInfo: { hasNextPage: boolean; lastPage: number }; media: AniListMedia[] } }>(
    SEARCH_QUERY, { search, page, perPage }
  );
  return {
    data: data.Page.media.map(mediaToJikan),
    pagination: {
      last_visible_page: data.Page.pageInfo.lastPage,
      has_next_page: data.Page.pageInfo.hasNextPage,
    },
  };
}

export async function getTrendingAnime(
  page: number = 1,
  perPage: number = 24,
  format?: "TV" | "MOVIE" | "OVA" | "SPECIAL",
  status?: "RELEASING" | "FINISHED" | "NOT_YET_RELEASED"
): Promise<JikanSearchResponse> {
  const variables: Record<string, unknown> = {
    page,
    perPage,
    sort: ["TRENDING_DESC", "POPULARITY_DESC"],
  };
  if (format) variables.format = format;
  if (status) variables.status = status;

  const data = await query<{ Page: { pageInfo: { hasNextPage: boolean; lastPage: number }; media: AniListMedia[] } }>(
    TRENDING_QUERY, variables
  );
  return {
    data: data.Page.media.map(mediaToJikan),
    pagination: {
      last_visible_page: data.Page.pageInfo.lastPage,
      has_next_page: data.Page.pageInfo.hasNextPage,
    },
  };
}

export async function getAnilistId(malId: number): Promise<number | null> {
  try {
    const data = await query<{ Media: { id: number } | null }>(
      "query($malId:Int){Media(idMal:$malId,type:ANIME){id}}",
      { malId }
    );
    return data.Media?.id ?? null;
  } catch {
    return null;
  }
}
