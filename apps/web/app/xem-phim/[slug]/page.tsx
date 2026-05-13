"use client";

import { useEffect, useState, Suspense, use } from "react";
import { useSearchParams } from "next/navigation";
import { Play, Star, Share2, List, Zap, MessageCircle } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { VideoPlayer } from "@/components/video-player";
import { MovieCarousel } from "@/components/movie-carousel";
import {
  getMovieDetail,
  getLatestMovies,
  type DetailMovie,
  type Episode,
  type ListMovie,
  type ServerData,
} from "@/lib/ophim-client";
import {
  classifyPlaybackTrack,
  findEpisodeAcrossServers,
  formatEpisodeLabel,
  indicesForTrack,
  listDistinctTracks,
  parsePlaybackTrackParam,
  pickDefaultTrack,
  resolveEpisodeForServerChange,
  streamUrlFromServerData,
  TRACK_LABELS,
  type PlaybackTrack,
} from "@/lib/episode-utils";

function WatchPageContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const searchParams = useSearchParams();
  const [movie, setMovie] = useState<DetailMovie | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [latestMovies, setLatestMovies] = useState<ListMovie[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentEpisode, setCurrentEpisode] = useState<{
    name: string;
    url: string;
    slug?: string;
  } | null>(null);
  const [currentServer, setCurrentServer] = useState(0);
  const [playbackTrack, setPlaybackTrack] = useState<PlaybackTrack | null>(
    null,
  );

  const tapParam = searchParams.get("tap");
  const trackParam = parsePlaybackTrackParam(searchParams.get("track"));

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [movieRes, latestRes] = await Promise.all([
          getMovieDetail(slug),
          getLatestMovies(1),
        ]);

        if (movieRes && movieRes.status) {
          setMovie(movieRes.movie);
          const raw = movieRes.episodes || [];
          setEpisodes(raw);

          const placement = findEpisodeAcrossServers(raw, tapParam);
          const tracksPresent = listDistinctTracks(raw);

          if (placement) {
            const tr = classifyPlaybackTrack(
              raw[placement.serverIndex]?.server_name ?? "",
            );
            setPlaybackTrack(tr);
            setCurrentServer(placement.serverIndex);
            setCurrentEpisode({
              name: placement.ep.name,
              url: streamUrlFromServerData(placement.ep),
              slug: placement.ep.slug,
            });
          } else {
            const tr =
              trackParam && tracksPresent.includes(trackParam)
                ? trackParam
                : pickDefaultTrack(raw);
            setPlaybackTrack(tr);
            const mirrors = indicesForTrack(raw, tr);
            const idx = mirrors[0] ?? 0;
            setCurrentServer(idx);
            const first = raw[idx]?.server_data?.[0];
            if (first) {
              setCurrentEpisode({
                name: first.name,
                url: streamUrlFromServerData(first),
                slug: first.slug,
              });
            } else {
              setCurrentEpisode(null);
            }
          }
        }

        if (latestRes && latestRes.status) {
          setLatestMovies(latestRes.items);
        }
      } catch (error) {
        console.error("Failed to fetch data", error);
      } finally {
        setLoading(false);
      }
    };
    if (slug) fetchData();
  }, [slug, tapParam, trackParam]);

  const availableTracks = listDistinctTracks(episodes);

  const handlePlaybackTrackChange = (track: PlaybackTrack) => {
    const mirrors = indicesForTrack(episodes, track);
    if (!mirrors.length) return;
    setPlaybackTrack(track);
    const newIdx = mirrors[0] ?? 0;
    const data = episodes[newIdx]?.server_data;
    const ep = resolveEpisodeForServerChange(data, {
      slug: currentEpisode?.slug,
      name: currentEpisode?.name,
    });
    setCurrentServer(newIdx);
    if (ep) {
      setCurrentEpisode({
        name: ep.name,
        url: streamUrlFromServerData(ep),
        slug: ep.slug,
      });
    }
  };

  const handleMirrorServerChange = (globalIndex: number) => {
    const data = episodes[globalIndex]?.server_data;
    const ep = resolveEpisodeForServerChange(data, {
      slug: currentEpisode?.slug,
      name: currentEpisode?.name,
    });
    setCurrentServer(globalIndex);
    const tr = classifyPlaybackTrack(episodes[globalIndex]?.server_name || "");
    setPlaybackTrack(tr);
    if (ep) {
      setCurrentEpisode({
        name: ep.name,
        url: streamUrlFromServerData(ep),
        slug: ep.slug,
      });
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-[#0b0d14] text-white flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-14 h-14 border-4 border-[#8c52ff] border-t-transparent rounded-full animate-spin"></div>
          <p className="text-[#8c52ff] font-black uppercase tracking-widest text-sm animate-pulse">
            Đang đồng bộ luồng phát...
          </p>
        </div>
      </main>
    );
  }

  if (!movie) return null;

  const transformListMovies = (list: ListMovie[]) => {
    return list.map((m) => ({
      id: m._id,
      title: m.name,
      originalTitle: m.origin_name,
      posterUrl: m.poster_url,
      slug: m.slug,
      year: m.year,
      quality: "HD",
      language: "Vietsub",
      isSeries: false,
    }));
  };

  const suggestedMovies = transformListMovies(latestMovies);

  return (
    <main className="min-h-screen bg-[#0b0d14] text-white pt-20 overflow-x-hidden">
      <div className="container mx-auto px-4 lg:px-12 py-8">
        {/* Breadcrumbs */}
        <div className="flex items-center gap-2 text-[10px] font-bold text-white/30 uppercase tracking-widest mb-6">
          <Link href="/" className="hover:text-white transition-colors">
            TwoCine
          </Link>
          <span>/</span>
          <Link
            href={`/phim/${movie.slug}`}
            className="hover:text-white transition-colors"
          >
            {movie.name}
          </Link>
          <span>/</span>
          <span className="text-[#8c52ff]">
            {currentEpisode?.name
              ? formatEpisodeLabel(currentEpisode.name)
              : "Full"}
          </span>
        </div>

        <div className="flex flex-col xl:flex-row gap-8">
          {/* Left: Player & Info */}
          <div className="flex-1 min-w-0">
            {/* Player Wrapper */}
            <div className="relative group/player mb-6">
              {currentEpisode?.url && (
                <VideoPlayer
                  key={`${currentEpisode.slug ?? currentEpisode.url}-${currentServer}`}
                  url={currentEpisode.url}
                  poster={movie.thumb_url}
                  title={`${movie.name} - ${formatEpisodeLabel(currentEpisode.name)}`}
                />
              )}
            </div>

            {/* Vietsub / Thuyết minh / Lồng tiếng */}
            {playbackTrack && availableTracks.length > 1 ? (
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-white/35">
                  Bản phim
                </span>
                <div className="flex flex-wrap gap-2">
                  {availableTracks.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handlePlaybackTrackChange(t)}
                      className={`rounded-full px-4 py-2 text-[10px] font-black uppercase tracking-widest transition-all ${
                        playbackTrack === t
                          ? "bg-[#8c52ff] text-black shadow-[0_0_18px_rgba(255,216,117,0.35)]"
                          : "bg-white/5 text-white/45 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {TRACK_LABELS[t]}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Player Controls / Bar */}
            <div className="bg-[#191b24] p-5 rounded-xl border border-white/5 flex flex-wrap items-center justify-between gap-6 mb-8">
              <div className="flex items-center gap-4">
                <h1 className="text-xl md:text-2xl font-black uppercase tracking-tighter">
                  {movie.name}
                  {currentEpisode?.name ? (
                    <span className="text-[#8c52ff]">
                      {" "}
                      — {formatEpisodeLabel(currentEpisode.name)}
                    </span>
                  ) : null}
                </h1>
              </div>
              <div className="flex items-center gap-3">
                <button className="flex items-center gap-2 px-5 py-2.5 bg-white/5 hover:bg-white/10 rounded-full border border-white/10 transition-all">
                  <Share2 size={16} />
                  <span className="text-[10px] font-black uppercase tracking-widest">
                    Chia sẻ
                  </span>
                </button>
                <button className="flex items-center gap-2 px-5 py-2.5 bg-[#8c52ff] text-black rounded-full font-black uppercase text-[10px] tracking-widest hover:scale-105 transition-all">
                  <Star size={14} className="fill-black" />
                  Thêm vào TwoCine
                </button>
              </div>
            </div>

            {/* Servers & Episodes Mobile (Shown only if multiple servers) */}
            <div className="xl:hidden mb-8 space-y-6">
              <EpisodeList
                episodes={episodes}
                currentEpisode={currentEpisode}
                slug={movie.slug}
                currentServer={currentServer}
                playbackTrack={playbackTrack}
                onMirrorServerChange={handleMirrorServerChange}
              />
            </div>

            {/* Description Section */}
            <div className="bg-[#191b24] p-8 rounded-2xl border border-white/5 relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
                <Play size={120} className="text-white fill-white" />
              </div>
              <div className="relative z-10">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-1.5 h-6 bg-[#8c52ff] rounded-full" />
                  <h3 className="text-lg font-black uppercase tracking-widest">
                    Chi tiết phim
                  </h3>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 mb-8 text-[12px] font-bold uppercase tracking-widest text-white/40">
                  <div className="space-y-1">
                    <span>Năm sản xuất</span>
                    <p className="text-white text-sm">{movie.year}</p>
                  </div>
                  <div className="space-y-1">
                    <span>Định dạng</span>
                    <p className="text-[#8c52ff] text-sm">{movie.quality}</p>
                  </div>
                  <div className="space-y-1">
                    <span>Trạng thái</span>
                    <p className="text-white text-sm">
                      {movie.episode_current}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <span>Quốc gia</span>
                    <p className="text-white text-sm">
                      {movie.country?.[0]?.name}
                    </p>
                  </div>
                </div>
                <div
                  className="text-white/60 text-sm leading-relaxed max-w-4xl"
                  dangerouslySetInnerHTML={{ __html: movie.content }}
                />
              </div>
            </div>
          </div>

          {/* Right: Sidebar - Episode List & Ranking */}
          <div className="w-full xl:w-[380px] space-y-8 flex-shrink-0">
            {/* Server & Episode Selector */}
            <div className="hidden xl:block">
              <EpisodeList
                episodes={episodes}
                currentEpisode={currentEpisode}
                slug={movie.slug}
                currentServer={currentServer}
                playbackTrack={playbackTrack}
                onMirrorServerChange={handleMirrorServerChange}
              />
            </div>

            {/* Support / Chatbox placeholder */}
            <div className="bg-[#191b24] rounded-2xl border border-white/5 p-6 shadow-2xl overflow-hidden relative">
              <div className="absolute -right-4 -top-4 w-24 h-24 bg-blue-500/10 rounded-full blur-2xl" />
              <div className="relative z-10">
                <div className="flex items-center gap-3 mb-4">
                  <MessageCircle className="text-blue-400" size={20} />
                  <h3 className="text-sm font-black uppercase tracking-widest">
                    Cộng đồng TwoCine
                  </h3>
                </div>
                <p className="text-xs text-white/40 leading-relaxed mb-6 italic">
                  &quot;Phim mượt lắm, admin cập nhật tập mới nhanh ghê. Mọi
                  người xem vui vẻ nhé!&quot;
                </p>
                <button className="w-full h-11 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-black uppercase text-[10px] tracking-widest transition-all">
                  Tham gia Telegram
                </button>
              </div>
            </div>

            {/* Top Ranking Sidebar */}
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                  <Zap className="text-[#8c52ff] fill-[#8c52ff]" size={16} />
                  Xem nhiều nhất
                </h3>
              </div>
              <div className="space-y-4">
                {suggestedMovies.slice(0, 5).map((m) => (
                  <Link
                    key={m.id}
                    href={`/phim/${m.slug}`}
                    className="flex gap-4 group cursor-pointer"
                  >
                    <div className="relative w-16 h-20 rounded-lg overflow-hidden flex-shrink-0 border border-white/5">
                      <Image
                        src={m.posterUrl}
                        alt={m.title}
                        fill
                        sizes="64px"
                        className="object-cover transition-transform group-hover:scale-110"
                      />
                    </div>
                    <div className="flex flex-col justify-center gap-1">
                      <h4 className="text-xs font-black uppercase tracking-tight line-clamp-1 group-hover:text-[#8c52ff] transition-colors">
                        {m.title}
                      </h4>
                      <p className="text-[10px] font-bold text-white/30 uppercase">
                        {m.year} • {m.quality}
                      </p>
                      <div className="flex items-center gap-1 mt-1">
                        <Star
                          className="text-[#8c52ff] fill-[#8c52ff]"
                          size={10}
                        />
                        <span className="text-[9px] font-black text-[#8c52ff]">
                          10.0
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Carousels */}
        <div className="mt-20">
          <MovieCarousel title="Có thể bạn quan tâm" items={suggestedMovies} />
        </div>
      </div>
    </main>
  );
}

interface EpisodeListProps {
  episodes: Episode[];
  currentEpisode: { name: string; url: string; slug?: string } | null;
  slug: string;
  currentServer: number;
  playbackTrack: PlaybackTrack | null;
  onMirrorServerChange: (serverIndex: number) => void;
}

function episodeShortLabel(name: string, max = 22): string {
  const n = name.trim();
  if (n.length <= max) return n;
  return `${n.slice(0, max - 1)}…`;
}

function EpisodeList({
  episodes,
  currentEpisode,
  slug,
  currentServer,
  playbackTrack,
  onMirrorServerChange,
}: EpisodeListProps) {
  if (!episodes || episodes.length === 0) return null;

  const mirrorIndices =
    playbackTrack != null
      ? indicesForTrack(episodes, playbackTrack)
      : [currentServer];
  const showMirrors = mirrorIndices.length > 1;

  const trackQuery =
    playbackTrack != null ? `&track=${encodeURIComponent(playbackTrack)}` : "";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <List className="text-[#8c52ff]" size={18} />
          <h3 className="text-sm font-black uppercase tracking-widest">
            Danh sách tập
          </h3>
        </div>
        {showMirrors ? (
          <div className="flex flex-wrap gap-2 justify-end">
            {mirrorIndices.map((globalIdx) => (
              <button
                key={`mirror-${globalIdx}`}
                type="button"
                title={episodes[globalIdx]?.server_name}
                onClick={() => onMirrorServerChange(globalIdx)}
                className={`max-w-[200px] truncate px-3 py-1.5 rounded text-[9px] font-black uppercase tracking-widest transition-all ${currentServer === globalIdx ? "bg-[#8c52ff] text-black shadow-[0_0_15px_rgba(255,216,117,0.3)]" : "bg-white/5 text-white/40 hover:text-white"}`}
              >
                {episodeShortLabel(
                  episodes[globalIdx]?.server_name || `SV ${globalIdx + 1}`,
                  28,
                )}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="bg-[#191b24] p-4 rounded-2xl border border-white/5 max-h-[400px] overflow-y-auto custom-scrollbar">
        <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-5 xl:grid-cols-4 gap-2.5">
          {episodes[currentServer]?.server_data.map((ep: ServerData) => (
            <Link
              key={ep.slug}
              href={`/xem-phim/${slug}?tap=${encodeURIComponent(ep.slug)}${trackQuery}`}
              className={`h-11 flex items-center justify-center rounded-xl text-xs font-black transition-all border ${
                (currentEpisode?.slug && currentEpisode.slug === ep.slug) ||
                (!currentEpisode?.slug && currentEpisode?.name === ep.name)
                  ? "bg-[#8c52ff] text-black border-[#8c52ff] shadow-[0_0_15px_rgba(255,216,117,0.2)]"
                  : "bg-white/5 text-white/50 border-white/5 hover:border-[#8c52ff]/40 hover:text-[#8c52ff]"
              }`}
            >
              {formatEpisodeLabel(ep.name)}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function WatchPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#0b0d14] text-white flex items-center justify-center">
          <div className="w-10 h-10 border-4 border-[#8c52ff] border-t-transparent rounded-full animate-spin"></div>
        </main>
      }
    >
      <WatchPageContent params={params} />
    </Suspense>
  );
}
