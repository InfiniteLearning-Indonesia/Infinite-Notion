export type Emoji = {
  emoji: string;
  /** Nama dalam bahasa Inggris (emojibase tidak punya data Bahasa Indonesia). */
  label: string;
  /** Nama dan kata kunci, huruf kecil, untuk pencarian. */
  keywords: string;
};

export type EmojiGroup = { id: number; emojis: Emoji[] };

type RawEmoji = { group?: number; label: string; order?: number; tags?: string[]; unicode: string };

/** Grup emojibase yang ditampilkan, berurutan. Grup 2 (komponen warna kulit) dilewati. */
export const EMOJI_GROUP_ORDER = [0, 1, 3, 4, 5, 6, 7, 8, 9] as const;

export function groupEmojis(raw: readonly RawEmoji[]): EmojiGroup[] {
  const byGroup = new Map<number, Emoji[]>();
  const sorted = [...raw].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  for (const item of sorted) {
    if (item.group === undefined) continue;
    const list = byGroup.get(item.group) ?? [];
    list.push({
      emoji: item.unicode,
      label: item.label,
      keywords: [item.label, ...(item.tags ?? [])].join(" ").toLowerCase(),
    });
    byGroup.set(item.group, list);
  }
  return EMOJI_GROUP_ORDER.flatMap((id) => {
    const emojis = byGroup.get(id);
    return emojis ? [{ id, emojis }] : [];
  });
}

/**
 * Emoji yang nama atau kata kuncinya mengandung semua kata di `query`. Yang namanya diawali
 * kueri lebih dulu, lalu yang namanya mengandung kueri, lalu yang cocok hanya di kata kunci:
 * "rocket" harus menemukan roket sebelum astronaut.
 */
export function searchEmojis(groups: readonly EmojiGroup[], query: string, limit: number): Emoji[] {
  const phrase = query.toLowerCase().trim();
  const words = phrase.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const ranked: Emoji[][] = [[], [], []];
  for (const group of groups) {
    for (const emoji of group.emojis) {
      if (!words.every((word) => emoji.keywords.includes(word))) continue;
      const label = emoji.label.toLowerCase();
      const rank = label.startsWith(phrase) ? 0 : words.every((w) => label.includes(w)) ? 1 : 2;
      ranked[rank]?.push(emoji);
    }
  }
  return ranked.flat().slice(0, limit);
}

/**
 * Versi Emoji terbaru yang ditampilkan di pemilih. Emoji yang lebih baru belum ada di font
 * emoji banyak perangkat (Windows 11 sampai Emoji 15.0) dan tampil sebagai kotak kosong, juga
 * bagi anggota lain yang melihat ikon itu. Naikkan setelah perangkat tim mendukungnya.
 *
 * Mendeteksi dukungan langsung di perangkat (menggambar tiap emoji ke canvas) sudah dicoba,
 * tetapi butuh sekitar 5 detik untuk seluruh emoji.
 */
export const MAX_EMOJI_VERSION = 15;

/** Peta hexcode → versi Emoji, dari daftar versi emojibase (`{ "15.0": ["1FAE8", ...] }`). */
export function versionsByHexcode(
  versions: Record<string, readonly string[]>,
): Map<string, number> {
  const map = new Map<string, number>();
  for (const [version, hexcodes] of Object.entries(versions)) {
    for (const hexcode of hexcodes) map.set(hexcode, Number(version));
  }
  return map;
}

let cache: Promise<EmojiGroup[]> | null = null;

/**
 * Daftar emoji per grup. Datanya (sekitar 660 kB sebelum dikompresi) dimuat sebagai chunk
 * terpisah saat pemilih ikon pertama kali dibuka, lalu disimpan selama sesi.
 */
export function loadEmojiGroups(): Promise<EmojiGroup[]> {
  cache ??= Promise.all([
    import("emojibase-data/en/compact.json"),
    import("emojibase-data/versions/emoji.json"),
  ])
    .then(([emojis, versions]) => {
      const versionOf = versionsByHexcode(versions.default as Record<string, string[]>);
      const shown = (emojis.default as (RawEmoji & { hexcode: string })[]).filter(
        (item) => (versionOf.get(item.hexcode) ?? 0) <= MAX_EMOJI_VERSION,
      );
      return groupEmojis(shown);
    })
    .catch((error: unknown) => {
      // Jangan menyimpan kegagalan: pembukaan berikutnya mencoba mengunduh lagi.
      cache = null;
      throw error;
    });
  return cache;
}
