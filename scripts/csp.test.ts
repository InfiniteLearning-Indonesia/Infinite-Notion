import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildCsp, injectCsp, inlineScriptHashes } from "./csp";

/** Vitest dijalankan dari folder frontend. */
const indexHtml = () => readFileSync(join(process.cwd(), "index.html"), "utf8");

const sources = {
  apiUrl: "https://notion-api.contoh.id",
  collabUrl: "wss://notion-api.contoh.id/collab",
};

function directives(policy: string): Map<string, string[]> {
  return new Map(
    policy.split("; ").map((part) => {
      const [name = "", ...values] = part.split(" ");
      return [name, values];
    }),
  );
}

describe("buildCsp", () => {
  it("membatasi koneksi ke host API dan collab saja", () => {
    const csp = directives(buildCsp(sources, []));
    expect(csp.get("connect-src")).toEqual([
      "'self'",
      "https://notion-api.contoh.id",
      "wss://notion-api.contoh.id",
    ]);
    expect(csp.get("default-src")).toEqual(["'self'"]);
    expect(csp.get("object-src")).toEqual(["'none'"]);
    expect(csp.get("base-uri")).toEqual(["'self'"]);
  });

  it("script hanya dari aplikasi sendiri dan hash yang diberikan, tanpa eval atau inline", () => {
    const csp = directives(buildCsp(sources, ["'sha256-abc='"]));
    expect(csp.get("script-src")).toEqual(["'self'", "'sha256-abc='"]);
    const policy = buildCsp(sources, []);
    expect(policy).not.toContain("unsafe-eval");
    expect(csp.get("script-src")).not.toContain("'unsafe-inline'");
  });

  it("gambar boleh dari API dan situs https lain (cover dari URL luar)", () => {
    const csp = directives(buildCsp(sources, []));
    expect(csp.get("img-src")).toEqual(
      expect.arrayContaining(["'self'", "data:", "blob:", "https:"]),
    );
  });

  it("API http di lokal tetap tercantum, dan host yang sama tidak diulang", () => {
    const csp = directives(
      buildCsp({ apiUrl: "http://localhost:3101", collabUrl: "ws://localhost:3102" }, []),
    );
    expect(csp.get("img-src")).toContain("http://localhost:3101");
    expect(csp.get("connect-src")).toEqual([
      "'self'",
      "http://localhost:3101",
      "ws://localhost:3102",
    ]);
  });

  it("menolak env yang kosong atau salah protokol, supaya build gagal lebih awal", () => {
    expect(() => buildCsp({ ...sources, apiUrl: "" }, [])).toThrow(/VITE_API_URL/);
    expect(() => buildCsp({ ...sources, collabUrl: "https://x.id" }, [])).toThrow(
      /VITE_COLLAB_URL/,
    );
    expect(() => buildCsp({ ...sources, apiUrl: "bukan url" }, [])).toThrow(/VITE_API_URL/);
  });
});

describe("inlineScriptHashes", () => {
  it("meng-hash isi script inline apa adanya dan melewati script ber-src", () => {
    const body = "\n  console.log(1);\n";
    const html = `<script>${body}</script><script type="module" src="/a.js"></script>`;
    const expected = createHash("sha256").update(body).digest("base64");
    expect(inlineScriptHashes(html)).toEqual([`'sha256-${expected}'`]);
  });

  it("menemukan script tema di index.html", () => {
    expect(inlineScriptHashes(indexHtml())).toHaveLength(1);
  });
});

describe("injectCsp", () => {
  it("menaruh meta CSP setelah charset dan sebelum script tema", () => {
    const html = indexHtml();
    const result = injectCsp(html, sources);
    const meta = result.indexOf('http-equiv="Content-Security-Policy"');
    expect(meta).toBeGreaterThan(result.indexOf("<meta charset"));
    expect(meta).toBeLessThan(result.indexOf("<script>"));
    expect(result).toContain(inlineScriptHashes(html)[0]);
  });

  it("gagal jika index.html tidak punya meta charset", () => {
    expect(() => injectCsp("<head></head>", sources)).toThrow(/charset/);
  });
});
