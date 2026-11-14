export type ClientEnv = {
  /** Alamat API backend tanpa garis miring di akhir. */
  apiUrl: string;
  /** Alamat server kolaborasi (WebSocket) tanpa garis miring di akhir. */
  collabUrl: string;
};

function readUrl(
  source: Record<string, unknown>,
  key: string,
  protocols: readonly string[],
  problems: string[],
): string {
  const raw = source[key];
  if (typeof raw !== "string" || raw.trim() === "") {
    problems.push(`${key}: belum diisi`);
    return "";
  }
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    problems.push(`${key}: bukan URL yang valid`);
    return "";
  }
  if (!protocols.includes(url.protocol)) {
    problems.push(`${key}: harus diawali ${protocols.map((p) => `${p}//`).join(" atau ")}`);
    return "";
  }
  return raw.trim().replace(/\/+$/, "");
}

/** Memvalidasi variabel VITE_*. Melempar error yang menyebut setiap variabel bermasalah. */
export function parseClientEnv(source: Record<string, unknown>): ClientEnv {
  const problems: string[] = [];
  const apiUrl = readUrl(source, "VITE_API_URL", ["http:", "https:"], problems);
  const collabUrl = readUrl(source, "VITE_COLLAB_URL", ["ws:", "wss:"], problems);
  if (problems.length > 0) {
    throw new Error(
      `Konfigurasi environment frontend tidak valid:\n${problems.map((p) => `  - ${p}`).join("\n")}`,
    );
  }
  return { apiUrl, collabUrl };
}

export const env = parseClientEnv(import.meta.env);
