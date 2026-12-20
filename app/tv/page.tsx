"use client";

import { useState, useMemo, useCallback } from "react";
import { ContentCard } from "@/components/content-card";
import { TOP_TV_SHOWS } from "@/lib/curated";

type Tab = "all" | "latest" | "top_rated";

const TABS: { label: string; value: Tab }[] = [
  { label: "All", value: "all" },
  { label: "Latest", value: "latest" },
  { label: "Top Rated", value: "top_rated" },
];

const PAGE_SIZE = 24;

interface CinemetaResult {
  imdbId: string;
  title: string;
  year: number | null;
  poster: string | null;
  genres: string[];
}

export default function TvPage() {
  const [tab, setTab] = useState<Tab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [apiResults, setApiResults] = useState<CinemetaResult[]>([]);
  const [searching, setSearching] = useState(false);

  const sorted = useMemo(() => {
    let list = [...TOP_TV_SHOWS];
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter((s) => s.title.toLowerCase().includes(q));
    }
    if (tab === "latest") {
      list = list.filter((s) => s.year >= 2022);
      list.sort((a, b) => b.year - a.year);
    } else if (tab === "top_rated") {
      list.sort((a, b) => parseFloat(b.rating) - parseFloat(a.rating));
    }
    return list;
  }, [tab, searchQuery]);

  const visible = sorted.slice(0, visibleCount);
  const hasMore = visibleCount < sorted.length;

  const searchApi = useCallback(async (q: string) => {
    setSearching(true);
    try {
      const res = await fetch(`/api/cinemeta?type=series&q=${encodeURIComponent(q)}`, {
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const data = await res.json();
        const curatedImdbIds = new Set(TOP_TV_SHOWS.map((s) => s.imdbId));
        setApiResults(
          (data.results || []).filter((r: CinemetaResult) => !curatedImdbIds.has(r.imdbId))
        );
      }
    } catch {
      // ignore
    } finally {
      setSearching(false);
    }
  }, []);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) return;
    setSearchQuery(q);
    setVisibleCount(PAGE_SIZE);
    setApiResults([]);
    searchApi(q);
  }

  function clearSearch() {
    setSearchInput("");
    setSearchQuery("");
    setApiResults([]);
    setVisibleCount(PAGE_SIZE);
  }

  const totalResults = sorted.length + apiResults.length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-black bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
          TV Shows
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Browse and stream TV shows
        </p>
      </div>

      <form onSubmit={handleSearch} className="flex gap-2 mb-6">
        <input
          type="text"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search any TV show..."
          className="flex-1 rounded-lg border border-border bg-black/5 dark:bg-white/5 px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-violet-500/50 focus:bg-black/10 dark:focus:bg-white/10 transition-colors"
        />
        <button
          type="submit"
          disabled={!searchInput.trim()}
          className="rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Search
        </button>
        {searchQuery && (
          <button
            type="button"
            onClick={clearSearch}
            className="rounded-lg bg-black/5 dark:bg-white/5 px-3 py-2.5 text-sm text-muted-foreground hover:bg-black/10 dark:hover:bg-white/10 hover:text-foreground transition-colors"
          >
            Clear
          </button>
        )}
      </form>

      {!searchQuery && (
        <div className="flex gap-1 rounded-lg bg-black/5 dark:bg-white/5 p-1 mb-6 w-fit">
          {TABS.map((t) => (
            <button
              key={t.value}
              onClick={() => { setTab(t.value); setVisibleCount(PAGE_SIZE); }}
              className={`rounded-md px-4 py-2 text-sm font-medium transition-all ${
                tab === t.value
                  ? "bg-violet-600 text-white shadow-lg shadow-violet-500/20"
                  : "text-muted-foreground hover:text-foreground hover:bg-black/5 dark:hover:bg-white/5"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {searchQuery && (totalResults > 0 || searching) && (
        <p className="mb-4 text-sm text-muted-foreground">
          Results for &quot;{searchQuery}&quot;
          {!searching && <> &middot; {totalResults} found</>}
          {searching && <> &middot; searching...</>}
        </p>
      )}

      {totalResults === 0 && !searching ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <p className="text-sm">
            {searchQuery
              ? `No TV shows found for "${searchQuery}"`
              : "No TV shows available"}
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 md:gap-4">
            {visible.map((item) => (
              <ContentCard
                key={item.tmdbId}
                title={item.title}
                poster={item.poster}
                score={item.rating}
                year={item.year}
                type="TV"
                href={`/tv-show/${item.tmdbId}`}
              />
            ))}
            {searchQuery && apiResults.map((item) => (
              <ContentCard
                key={item.imdbId}
                title={item.title}
                poster={item.poster || ""}
                score={null}
                year={item.year || undefined}
                type="TV"
                href={`/tv-show/${item.imdbId}`}
              />
            ))}
          </div>

          {searching && (
            <div className="mt-6 flex justify-center">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <div className="h-4 w-4 rounded-full border-2 border-violet-500 border-t-transparent animate-spin" />
                Searching online...
              </div>
            </div>
          )}

          {hasMore && !searchQuery && (
            <div className="mt-8 flex justify-center py-4">
              <button
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className="rounded-lg bg-violet-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-violet-500 transition-colors"
              >
                Load More ({sorted.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
