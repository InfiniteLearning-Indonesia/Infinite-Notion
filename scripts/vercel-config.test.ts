import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

type HeaderRule = { source: string; headers: { key: string; value: string }[] };
type VercelConfig = {
  rewrites: { source: string; destination: string }[];
  headers: HeaderRule[];
};

// Vitest dijalankan dari folder frontend.
const raw = readFileSync(join(process.cwd(), "vercel.json"), "utf8");
const config = JSON.parse(raw) as VercelConfig;

function headersFor(source: string): Map<string, string> {
  const rule = config.headers.find((each) => each.source === source);
  return new Map(rule?.headers.map((header) => [header.key.toLowerCase(), header.value]));
}

describe("vercel.json", () => {
  it("semua alamat dilayani index.html (SPA)", () => {
    expect(config.rewrites).toContainEqual({ source: "/(.*)", destination: "/index.html" });
  });

  it("mengirim header keamanan di semua alamat, termasuk link view /s/*", () => {
    const all = headersFor("/(.*)");
    expect(all.get("strict-transport-security")).toMatch(/max-age=\d{8,}/);
    expect(all.get("x-content-type-options")).toBe("nosniff");
    expect(all.get("x-frame-options")).toBe("DENY");
    expect(all.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(all.get("permissions-policy")).toContain("camera=()");
  });

  it("aset ber-hash di-cache lama", () => {
    expect(headersFor("/assets/(.*)").get("cache-control")).toContain("immutable");
  });

  it("tidak ada dua aturan yang menetapkan header yang sama (urutan menangnya tidak dijamin)", () => {
    const owners = new Map<string, string>();
    for (const rule of config.headers) {
      for (const { key } of rule.headers) {
        const name = key.toLowerCase();
        expect(
          owners.get(name),
          `${key} ditetapkan di ${owners.get(name)} dan ${rule.source}`,
        ).toBeUndefined();
        owners.set(name, rule.source);
      }
    }
  });

  it("tidak menulis domain langsung; CSP dipasang saat build dari env", () => {
    const { $schema: _schema, ...rest } = JSON.parse(raw) as Record<string, unknown>;
    const body = JSON.stringify(rest).toLowerCase();
    expect(body).not.toContain("://");
    expect(body).not.toContain("infinitelearning");
    expect(body).not.toContain("content-security-policy");
  });
});
