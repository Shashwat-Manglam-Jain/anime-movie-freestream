import { getTrendingAnime } from "@/lib/anilist";
import { TOP_MOVIES, TOP_TV_SHOWS } from "@/lib/curated";
import { FeaturedCarousel, type FeaturedItem } from "@/components/featured-carousel";
import { ContentCard } from "@/components/content-card";
import { ContentRow } from "@/components/content-row";
import { ContinueWatching } from "@/components/continue-watching";
import { HomeReadingRows } from "@/components/home-reading-rows";

const IMG_ORIGINAL = "https://image.tmdb.org/t/p/original";

export default async function HomePage() {
  const [topAnimeResult, recentAnimeResult] = await Promise.allSettled([
    getTrendingAnime(1, 12),
    getTrendingAnime(1, 12, undefined, "RELEASING"),
  ]);

  const topAnime = topAnimeResult.status === "fulfilled" ? topAnimeResult.value : { data: [] };
  const recentAnime = recentAnimeResult.status === "fulfilled" ? recentAnimeResult.value : { data: [] };

  const featured: FeaturedItem[] = [];

  if (topAnime.data.length > 0) {
    for (const a of topAnime.data.slice(0, 3)) {
      featured.push({
        title: a.title_english || a.title,
        year: a.year || 0,
        rating: String(a.score || "N/A"),
        genre: a.genres?.map((g) => g.name).join(", ") || "",
        poster: a.images.webp?.large_image_url || a.images.jpg.large_image_url,
        href: `/watch/mal/${a.mal_id}/1/sub`,
        type: "anime",
      });
    }
  }

  for (const m of [...TOP_MOVIES].sort((a, b) => b.year - a.year).slice(0, 4)) {
    const posterPath = m.poster.split("/w500/")[1];
    featured.push({
      title: m.title, year: m.year, rating: m.rating, genre: m.genre,
      poster: posterPath ? `${IMG_ORIGINAL}/${posterPath}` : m.poster,
      href: `/movie/${m.tmdbId}`, type: "movie",
    });
  }

  for (const s of [...TOP_TV_SHOWS].sort((a, b) => b.year - a.year).slice(0, 3)) {
    const posterPath = s.poster.split("/w500/")[1];
    featured.push({
      title: s.title, year: s.year, rating: s.rating, genre: s.genre,
      poster: posterPath ? `${IMG_ORIGINAL}/${posterPath}` : s.poster,
      href: `/tv-show/${s.tmdbId}`, type: "tv",
    });
  }

  const movieItems = TOP_MOVIES.map((m) => ({ id: m.tmdbId, title: m.title, poster: m.poster, rating: m.rating, year: m.year }));
  const tvItems = TOP_TV_SHOWS.map((s) => ({ id: s.tmdbId, title: s.title, poster: s.poster, rating: s.rating, year: s.year }));

  return (
    <div>
      <FeaturedCarousel items={featured} />

      <div className="mx-auto max-w-7xl px-4 space-y-14 pb-20 -mt-2">
        <ContinueWatching />

        {topAnime.data.length > 0 && (
          <ContentRow title="Top Anime Charts" href="/anime">
            {topAnime.data.map((anime) => (
              <ContentCard
                key={anime.mal_id}
                title={anime.title_english || anime.title}
                poster={
                  anime.images.webp?.large_image_url ||
                  anime.images.jpg.large_image_url
                }
                score={anime.score}
                year={anime.year}
                genres={anime.genres?.map((g) => g.name)}
                href={`/watch/mal/${anime.mal_id}/1/sub`}
              />
            ))}
          </ContentRow>
        )}

        {recentAnime.data.length > 0 && (
          <ContentRow title="Currently Airing Anime" href="/anime?type=latest">
            {recentAnime.data.map((anime) => (
              <ContentCard
                key={anime.mal_id}
                title={anime.title_english || anime.title}
                poster={anime.images.webp?.large_image_url || anime.images.jpg.large_image_url}
                score={anime.score}
                year={anime.year}
                genres={anime.genres?.map((g) => g.name)}
                href={`/watch/mal/${anime.mal_id}/1/sub`}
              />
            ))}
          </ContentRow>
        )}

        <HomeReadingRows />

        <ContentRow title="Trending Movies" href="/movies">
          {movieItems.slice(0, 18).map((movie) => (
            <ContentCard
              key={movie.id}
              title={movie.title}
              poster={movie.poster}
              score={movie.rating}
              year={movie.year}
              type="Movie"
              href={`/movie/${movie.id}`}
            />
          ))}
        </ContentRow>

        <ContentRow title="Popular TV Shows" href="/tv">
          {tvItems.slice(0, 18).map((show) => (
            <ContentCard
              key={show.id}
              title={show.title}
              poster={show.poster}
              score={show.rating}
              year={show.year}
              type="TV"
              href={`/tv-show/${show.id}`}
            />
          ))}
        </ContentRow>
      </div>
    </div>
  );
}
