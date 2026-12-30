export interface LyricLine {
  timeSec: number;
  text: string;
}

export interface LyricsResult {
  synced: LyricLine[];
  plain: string | null;
}

const cache = new Map<string, LyricsResult | null>();

function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const rawLine of lrc.split(/\r?\n/)) {
    const match = rawLine.match(/^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/);
    if (!match) continue;
    const min = Number(match[1]);
    const sec = Number(match[2]);
    const frac = match[3] ? Number(match[3].padEnd(3, '0')) / 1000 : 0;
    const text = match[4].trim();
    if (text) {
      lines.push({ timeSec: min * 60 + sec + frac, text });
    }
  }
  return lines.sort((a, b) => a.timeSec - b.timeSec);
}

export async function fetchTrackLyrics(
  title: string,
  artist: string,
  album?: string
): Promise<LyricsResult | null> {
  const key = `${title.toLowerCase()}|${artist.toLowerCase()}`;
  if (cache.has(key)) return cache.get(key) ?? null;

  try {
    const params = new URLSearchParams({
      track_name: title,
      artist_name: artist,
    });
    if (album) params.set('album_name', album);

    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`);
    if (res.ok) {
      const data = (await res.json()) as {
        syncedLyrics?: string | null;
        plainLyrics?: string | null;
      };
      const synced = data.syncedLyrics ? parseLrc(data.syncedLyrics) : [];
      const plain = data.plainLyrics?.trim() || null;
      if (synced.length > 0 || plain) {
        const result: LyricsResult = { synced, plain };
        cache.set(key, result);
        return result;
      }
    }

    // Fallback search query
    const q = encodeURIComponent(`${title} ${artist}`.trim());
    const searchRes = await fetch(`https://lrclib.net/api/search?q=${q}`);
    if (searchRes.ok) {
      const list = (await searchRes.json()) as Array<{
        syncedLyrics?: string | null;
        plainLyrics?: string | null;
      }>;
      const best = list.find((it) => it.syncedLyrics) || list[0];
      if (best) {
        const synced = best.syncedLyrics ? parseLrc(best.syncedLyrics) : [];
        const plain = best.plainLyrics?.trim() || null;
        if (synced.length > 0 || plain) {
          const result: LyricsResult = { synced, plain };
          cache.set(key, result);
          return result;
        }
      }
    }
  } catch {
    // offline or blocked
  }

  cache.set(key, null);
  return null;
}
