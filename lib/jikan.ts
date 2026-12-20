import { JikanSearchResponse, JikanAnime } from "./types";

const BASE_URL = "https://api.jikan.moe/v4";
const JIKAN_TIMEOUT_MS = 5000;

function jikanFetch(url: string, revalidate: number): Promise<Response> {
  return fetch(url, {
    next: { revalidate },
    signal: AbortSignal.timeout(JIKAN_TIMEOUT_MS),
  });
}

export async function searchAnime(
  query: string,
  page: number = 1,
  limit: number = 24
): Promise<JikanSearchResponse> {
  const res = await jikanFetch(
    `${BASE_URL}/anime?q=${encodeURIComponent(query)}&page=${page}&limit=${limit}&sfw=true`,
    60
  );
  if (!res.ok) throw new Error("Failed to search anime");
  return res.json();
}

export async function getTopAnime(
  page: number = 1,
  limit: number = 24,
  type?: "tv" | "movie" | "ova" | "special"
): Promise<JikanSearchResponse> {
  const typeParam = type ? `&type=${type}` : "";
  const res = await jikanFetch(
    `${BASE_URL}/top/anime?page=${page}&limit=${limit}&sfw=true${typeParam}`,
    3600
  );
  if (!res.ok) throw new Error("Failed to fetch top anime");
  return res.json();
}

export async function getAnimeById(malId: number): Promise<JikanAnime> {
  const res = await jikanFetch(`${BASE_URL}/anime/${malId}`, 3600);
  if (!res.ok) throw new Error("Failed to fetch anime details");
  const data = await res.json();
  return data.data;
}

export async function getAnimeEpisodeCount(malId: number): Promise<number> {
  const res = await jikanFetch(`${BASE_URL}/anime/${malId}/episodes?page=1`, 3600);
  if (!res.ok) return 0;
  const data = await res.json();
  const lastPage = data.pagination?.last_visible_page || 1;
  if (lastPage <= 1) {
    return (data.data || []).length;
  }
  const lastRes = await jikanFetch(`${BASE_URL}/anime/${malId}/episodes?page=${lastPage}`, 3600);
  if (!lastRes.ok) return lastPage * 100;
  const lastData = await lastRes.json();
  return (lastPage - 1) * 100 + (lastData.data || []).length;
}

export interface AnimeRelation {
  relation: string;
  entry: { mal_id: number; type: string; name: string; url: string }[];
}

export async function getAnimeRelations(
  malId: number
): Promise<AnimeRelation[]> {
  const res = await jikanFetch(`${BASE_URL}/anime/${malId}/relations`, 3600);
  if (!res.ok) return [];
  const data = await res.json();
  return data.data || [];
}

export interface AnimeRecommendation {
  mal_id: number;
  title: string;
  images: { jpg: { large_image_url: string }; webp?: { large_image_url: string } };
  url: string;
}

export async function getAnimeRecommendations(
  malId: number
): Promise<AnimeRecommendation[]> {
  const res = await jikanFetch(`${BASE_URL}/anime/${malId}/recommendations`, 3600);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.data || []).slice(0, 12).map((r: any) => r.entry);
}

export interface SeasonEntry {
  mal_id: number;
  name: string;
  position: "prequel" | "current" | "sequel";
}

const SEASON_CHAIN_MAX_HOPS = 3;
const CHAIN_TIMEOUT_MS = 6000;

async function fetchRelationEntries(
  malId: number
): Promise<{ prequels: { mal_id: number; name: string }[]; sequels: { mal_id: number; name: string }[] }> {
  const res = await jikanFetch(`${BASE_URL}/anime/${malId}/relations`, 3600);
  if (!res.ok) return { prequels: [], sequels: [] };
  const data = await res.json();
  const relations: AnimeRelation[] = data.data || [];

  const prequels: { mal_id: number; name: string }[] = [];
  const sequels: { mal_id: number; name: string }[] = [];

  for (const rel of relations) {
    if (rel.relation === "Prequel") {
      for (const e of rel.entry) {
        if (e.type === "anime") prequels.push({ mal_id: e.mal_id, name: e.name });
      }
    } else if (rel.relation === "Sequel") {
      for (const e of rel.entry) {
        if (e.type === "anime") sequels.push({ mal_id: e.mal_id, name: e.name });
      }
    }
  }

  return { prequels, sequels };
}

async function buildSeasonChain(malId: number): Promise<SeasonEntry[]> {
  const visited = new Set<number>();
  visited.add(malId);

  const prequelChain: { mal_id: number; name: string }[] = [];
  let currentId = malId;
  for (let hop = 0; hop < SEASON_CHAIN_MAX_HOPS; hop++) {
    const { prequels } = await fetchRelationEntries(currentId);
    const next = prequels.find((p) => !visited.has(p.mal_id));
    if (!next) break;
    visited.add(next.mal_id);
    prequelChain.unshift(next);
    currentId = next.mal_id;
  }

  const sequelChain: { mal_id: number; name: string }[] = [];
  currentId = malId;
  for (let hop = 0; hop < SEASON_CHAIN_MAX_HOPS; hop++) {
    const { sequels } = await fetchRelationEntries(currentId);
    const next = sequels.find((s) => !visited.has(s.mal_id));
    if (!next) break;
    visited.add(next.mal_id);
    sequelChain.push(next);
    currentId = next.mal_id;
  }

  let currentName = "";
  try {
    const res = await jikanFetch(`${BASE_URL}/anime/${malId}`, 3600);
    if (res.ok) {
      const data = await res.json();
      currentName = data.data?.title || "";
    }
  } catch {}

  return [
    ...prequelChain.map((e) => ({ mal_id: e.mal_id, name: e.name, position: "prequel" as const })),
    { mal_id: malId, name: currentName, position: "current" as const },
    ...sequelChain.map((e) => ({ mal_id: e.mal_id, name: e.name, position: "sequel" as const })),
  ];
}

export async function getAnimeSeasonChain(malId: number): Promise<SeasonEntry[]> {
  return Promise.race([
    buildSeasonChain(malId),
    new Promise<SeasonEntry[]>((resolve) =>
      setTimeout(() => resolve([]), CHAIN_TIMEOUT_MS)
    ),
  ]);
}
