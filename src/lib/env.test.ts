import { describe, expect, it } from "vitest";
import { parseClientEnv } from "./env";

const valid = {
  VITE_API_URL: "http://localhost:3001",
  VITE_COLLAB_URL: "ws://localhost:3002",
};

describe("parseClientEnv", () => {
  it("menerima konfigurasi lokal", () => {
    expect(parseClientEnv(valid)).toEqual({
      apiUrl: "http://localhost:3001",
      collabUrl: "ws://localhost:3002",
    });
  });

  it("menerima https dan wss untuk produksi", () => {
    expect(
      parseClientEnv({
        VITE_API_URL: "https://notion-api.infinitelearning.id",
        VITE_COLLAB_URL: "wss://notion-api.infinitelearning.id/collab",
      }),
    ).toEqual({
      apiUrl: "https://notion-api.infinitelearning.id",
      collabUrl: "wss://notion-api.infinitelearning.id/collab",
    });
  });

  it("membuang garis miring di akhir", () => {
    const env = parseClientEnv({
      VITE_API_URL: "http://localhost:3001/",
      VITE_COLLAB_URL: "ws://localhost:3002//",
    });
    expect(env.apiUrl).toBe("http://localhost:3001");
    expect(env.collabUrl).toBe("ws://localhost:3002");
  });

  it("menolak variabel yang kosong dan menyebut namanya", () => {
    expect(() => parseClientEnv({ ...valid, VITE_API_URL: "" })).toThrowError(
      /VITE_API_URL: belum diisi/,
    );
    expect(() => parseClientEnv({ VITE_API_URL: valid.VITE_API_URL })).toThrowError(
      /VITE_COLLAB_URL: belum diisi/,
    );
  });

  it("menolak protokol yang salah", () => {
    expect(() => parseClientEnv({ ...valid, VITE_API_URL: "ws://localhost:3001" })).toThrowError(
      /VITE_API_URL/,
    );
    expect(() =>
      parseClientEnv({ ...valid, VITE_COLLAB_URL: "http://localhost:3002" }),
    ).toThrowError(/VITE_COLLAB_URL/);
  });

  it("melaporkan semua variabel bermasalah sekaligus", () => {
    expect(() => parseClientEnv({})).toThrowError(/VITE_API_URL[\s\S]*VITE_COLLAB_URL/);
  });
});
