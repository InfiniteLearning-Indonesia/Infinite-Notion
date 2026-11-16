import { describe, expect, it } from "vitest";
import {
  groupEmojis,
  loadEmojiGroups,
  MAX_EMOJI_VERSION,
  searchEmojis,
  versionsByHexcode,
} from "./emoji-data";
import { pageStrings } from "./strings";

const raw = [
  { group: 1, label: "astronaut", order: 30, tags: ["rocket", "space"], unicode: "🧑‍🚀" },
  { group: 5, label: "rocket", order: 40, tags: ["launch", "space"], unicode: "🚀" },
  { group: 5, label: "toy rocket ship", order: 41, tags: ["play"], unicode: "🛸" },
  { group: 3, label: "dog face", order: 20, tags: ["pet", "animal"], unicode: "🐶" },
  { group: 0, label: "grinning face", order: 2, tags: ["smile", "happy"], unicode: "😀" },
  { group: 0, label: "winking face", order: 1, tags: ["flirt"], unicode: "😉" },
  { group: 2, label: "light skin tone", order: 5, unicode: "🏻" },
  { label: "regional indicator A", unicode: "🇦" },
];

describe("groupEmojis", () => {
  it("mengelompokkan per grup dan mengurutkan menurut urutan Unicode", () => {
    const groups = groupEmojis(raw);
    expect(groups.map((group) => group.id)).toEqual([0, 1, 3, 5]);
    expect(groups[0]?.emojis.map((emoji) => emoji.emoji)).toEqual(["😉", "😀"]);
  });

  it("melewati komponen warna kulit dan entri tanpa grup", () => {
    const all = groupEmojis(raw).flatMap((group) => group.emojis.map((emoji) => emoji.emoji));
    expect(all).not.toContain("🏻");
    expect(all).not.toContain("🇦");
  });
});

describe("searchEmojis", () => {
  const groups = groupEmojis(raw);

  it("mencari di nama dan kata kunci, tanpa membedakan huruf besar", () => {
    expect(searchEmojis(groups, "HAPPY", 10).map((emoji) => emoji.emoji)).toEqual(["😀"]);
    expect(searchEmojis(groups, "face", 10)).toHaveLength(3);
  });

  it("semua kata harus cocok", () => {
    expect(searchEmojis(groups, "face pet", 10).map((emoji) => emoji.emoji)).toEqual(["🐶"]);
    expect(searchEmojis(groups, "face kucing", 10)).toEqual([]);
  });

  it("nama yang diawali kueri lebih dulu, lalu nama yang mengandung, lalu kata kunci", () => {
    expect(searchEmojis(groups, "rocket", 10).map((emoji) => emoji.emoji)).toEqual([
      "🚀",
      "🛸",
      "🧑‍🚀",
    ]);
  });

  it("dibatasi sejumlah yang diminta, dan kueri kosong tidak mengembalikan apa pun", () => {
    expect(searchEmojis(groups, "face", 2)).toHaveLength(2);
    expect(searchEmojis(groups, "  ", 10)).toEqual([]);
  });
});

describe("loadEmojiGroups", () => {
  it("memuat data emoji sungguhan, dan setiap grupnya punya nama Bahasa Indonesia", async () => {
    const groups = await loadEmojiGroups();
    expect(groups.length).toBeGreaterThanOrEqual(8);
    for (const group of groups) {
      expect(pageStrings.iconGroups[group.id], `grup ${group.id}`).toBeTruthy();
      expect(group.emojis.length).toBeGreaterThan(50);
    }
    expect(searchEmojis(groups, "rocket", 5)[0]?.emoji).toBe("🚀");
  });

  it("emoji yang lebih baru dari batas versi tidak ditampilkan", async () => {
    const all = (await loadEmojiGroups()).flatMap((group) => group.emojis.map((e) => e.emoji));
    expect(all).toContain("🫠"); // Emoji 14
    expect(all).not.toContain("🫫"); // Emoji 18: kotak kosong di Windows
  });
});

describe("versionsByHexcode", () => {
  it("memetakan hexcode ke nomor versinya", () => {
    const map = versionsByHexcode({ "0.6": ["1F600"], "15.0": ["1FAE8"], "18.0": ["1FAEA"] });
    expect(map.get("1F600")).toBe(0.6);
    expect((map.get("1FAE8") ?? 0) <= MAX_EMOJI_VERSION).toBe(true);
    expect((map.get("1FAEA") ?? 0) <= MAX_EMOJI_VERSION).toBe(false);
  });
});
