import type { Episode, ServerData } from "@/lib/ophim-client";

/** Server có tên chứa thuyết minh — chỉ dùng để loại khỏi UI */
const THUYET_MINH_RE =
  /thuyết\s*minh|thuyet\s*minh|^\s*tm\s*$|\btm\b(?!\w)/i;
const LONG_TIENG_RE = /lồng\s*tiếng|long\s*tiếng|long\s*tieng/i;
const VIETSUB_RE = /vietsub|viet\s*sub|\bvs\b/i;
const PHU_DE_RE = /phụ\s*đề|phu\s*de|^\s*p\s*đ\s*$/i;

/** Badge dưới poster: đọc trường `lang` từ phimapi (vd. "Vietsub + Thuyết Minh"). */
export function posterAudioBadgesFromLang(
  lang: string | undefined | null,
): { sub: boolean; tm: boolean; lt: boolean } {
  if (lang === undefined || lang === null) {
    return { sub: false, tm: false, lt: false };
  }
  const raw = String(lang).trim();
  if (!raw) {
    return { sub: false, tm: false, lt: false };
  }
  let sub = VIETSUB_RE.test(raw) || PHU_DE_RE.test(raw);
  const tm = THUYET_MINH_RE.test(raw);
  const lt = LONG_TIENG_RE.test(raw);
  // Chuỗi lạ từ API: vẫn hiện SUB như mặc định an toàn
  if (!sub && !tm && !lt) {
    sub = true;
  }
  return { sub, tm, lt };
}

export type PlaybackTrack = "vietsub" | "long-tieng" | "thuyet-minh" | "other";

export const TRACK_LABELS: Record<PlaybackTrack, string> = {
  vietsub: "Vietsub",
  "long-tieng": "Lồng tiếng",
  "thuyet-minh": "Thuyết minh",
  other: "Khác",
};

const TRACK_PRIORITY: PlaybackTrack[] = [
  "vietsub",
  "long-tieng",
  "thuyet-minh",
  "other",
];

/**
 * Phân loại nhóm server theo tên (phimapi / KKPhim thường đặt trong `server_name`).
 */
export function classifyPlaybackTrack(serverName: string): PlaybackTrack {
  const raw = (serverName || "").trim();
  if (!raw) return "other";
  if (THUYET_MINH_RE.test(raw)) return "thuyet-minh";
  if (LONG_TIENG_RE.test(raw)) return "long-tieng";
  if (VIETSUB_RE.test(raw)) return "vietsub";
  return "other";
}

/** Thứ tự hiển thị tab: chỉ các track đang có trong API. */
export function listDistinctTracks(episodes: Episode[]): PlaybackTrack[] {
  const seen = new Set<PlaybackTrack>();
  for (const e of episodes || []) {
    seen.add(classifyPlaybackTrack(e.server_name));
  }
  return TRACK_PRIORITY.filter((t) => seen.has(t));
}

/** Chỉ số các nhóm server thuộc cùng một track (vd: 2 mirror Vietsub). */
export function indicesForTrack(
  episodes: Episode[],
  track: PlaybackTrack,
): number[] {
  return (episodes || []).reduce<number[]>((acc, ep, i) => {
    if (classifyPlaybackTrack(ep.server_name) === track) acc.push(i);
    return acc;
  }, []);
}

/** Ưu tiên Vietsub, không có thì track đầu tiên theo TRACK_PRIORITY. */
export function pickDefaultTrack(episodes: Episode[]): PlaybackTrack {
  const tracks = listDistinctTracks(episodes);
  if (tracks.length === 0) return "other";
  const preferred = TRACK_PRIORITY.find((t) => tracks.includes(t));
  return preferred ?? tracks[0] ?? "other";
}

export function parsePlaybackTrackParam(
  raw: string | null,
): PlaybackTrack | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (
    v === "vietsub" ||
    v === "long-tieng" ||
    v === "thuyet-minh" ||
    v === "other"
  ) {
    return v as PlaybackTrack;
  }
  return null;
}

/**
 * Tìm tập trong toàn bộ nhóm server (không chỉ Vietsub).
 */
export function findEpisodeAcrossServers(
  episodes: Episode[],
  tapSlug: string | null | undefined,
): { serverIndex: number; ep: ServerData } | null {
  if (!tapSlug?.trim() || !episodes?.length) return null;
  const needle = tapSlug.trim();
  for (let i = 0; i < episodes.length; i++) {
    const group = episodes[i]?.server_data;
    if (!group?.length) continue;
    const ep = group.find((e) => e.slug === needle);
    if (ep) return { serverIndex: i, ep };
  }
  return null;
}

/**
 * Khi đổi Vietsub ↔ Thuyết minh: giữ cùng tập nếu slug hoặc tên trùng.
 */
export function resolveEpisodeForServerChange(
  serverData: ServerData[] | undefined,
  prev: { slug?: string; name?: string } | null,
): ServerData | null {
  const data = serverData || [];
  if (!data.length) return null;
  const fallback = data[0];
  if (!prev) return fallback ?? null;
  if (prev.slug) {
    const bySlug = data.find((e) => e.slug === prev.slug);
    if (bySlug) return bySlug;
  }
  if (prev.name) {
    const byName = data.find((e) => e.name === prev.name);
    if (byName) return byName;
  }
  return fallback ?? null;
}

export function streamUrlFromServerData(ep: ServerData): string {
  return (ep.link_m3u8 || ep.link_embed || "").trim();
}

/**
 * Chỉ giữ các server phụ đề (Vietsub), ẩn server thuyết minh.
 * @deprecated Dùng khi chỉ cần một danh sách; trang xem phim nên dùng đủ `episodes` + chọn track.
 */
export function filterVietsubEpisodes(episodes: Episode[]): Episode[] {
  if (!episodes?.length) return [];
  const kept = episodes.filter((e) => {
    const name = (e.server_name || "").trim();
    if (!name) return true;
    return !THUYET_MINH_RE.test(name);
  });
  return kept.length > 0 ? kept : episodes;
}

/**
 * Tránh "Tập Tập 1" khi API đã trả name kiểu "Tập 1".
 */
export function formatEpisodeLabel(raw: string): string {
  const n = raw.trim();
  if (!n) return "";
  if (/^full$/i.test(n)) return "Full";
  if (/^tập\b/i.test(n)) return n;
  return `Tập ${n}`;
}
