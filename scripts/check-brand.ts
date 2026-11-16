// Penjaga aturan brand: ungu (#8a3dff / --brand) tidak boleh menjadi warna teks.
// Dijalankan oleh `bun run lint`. Node 24 menjalankan file .ts ini langsung.
import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type Violation = { line: number; match: string; rule: string };

const RULES: ReadonlyArray<{ rule: string; pattern: RegExp }> = [
  // Kelas Tailwind text-brand, text-brand-soft, text-brand/50, dan sejenisnya.
  { rule: "utilitas text-brand", pattern: /(?<![\w-])text-brand\b[\w/-]*/gi },
  // Nilai arbitrer: text-[#8a3dff], text-[#8A3DFFcc].
  { rule: "text-[#8a3dff]", pattern: /(?<![\w-])text-\[\s*#8a3dff[0-9a-f]{0,2}\s*\]/gi },
  // Variabel arbitrer: text-[var(--brand)], text-[color:var(--brand)], text-(--brand).
  {
    rule: "text-[var(--brand)]",
    pattern:
      /(?<![\w-])text-(?:\[\s*(?:color:)?\s*var\(\s*--brand[^)]*\)\s*\]|\(\s*(?:color:)?\s*--brand[\w-]*\s*\))/gi,
  },
  // CSS atau style inline: `color: var(--brand)`, `color: "#8a3dff"`.
  // background-color, border-color, outline-color, caret-color dan sejenisnya tetap boleh.
  {
    rule: "properti color memakai warna brand",
    pattern: /(?<![\w-])color\s*:\s*["'`]?\s*(?:var\(\s*--brand[^)]*\)|#8a3dff)/gi,
  },
  {
    rule: "text-fill-color memakai warna brand",
    pattern: /text-fill-color\s*:\s*["'`]?\s*(?:var\(\s*--brand[^)]*\)|#8a3dff)/gi,
  },
];

/** Mencari pemakaian warna brand sebagai warna teks di dalam satu isi file. */
export function findBrandTextViolations(content: string): Violation[] {
  const violations: Violation[] = [];
  const lines = content.split(/\r?\n/);
  lines.forEach((text, index) => {
    for (const { rule, pattern } of RULES) {
      for (const found of text.matchAll(pattern)) {
        violations.push({ line: index + 1, match: found[0], rule });
      }
    }
  });
  return violations;
}

function main(): number {
  const files = [...globSync("src/**/*.{ts,tsx,css}"), "index.html"];
  let total = 0;
  for (const file of files) {
    for (const v of findBrandTextViolations(readFileSync(file, "utf8"))) {
      total += 1;
      console.error(`${file.replaceAll("\\", "/")}:${v.line}  ${v.match}  (${v.rule})`);
    }
  }
  if (total > 0) {
    console.error(
      `\n${total} pelanggaran: ungu brand tidak boleh menjadi warna teks. Pakai bg-brand, border-brand, ring-brand, atau outline-brand.`,
    );
    return 1;
  }
  console.log(`check-brand: ${files.length} file diperiksa, tidak ada teks berwarna ungu.`);
  return 0;
}

const invokedDirectly =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) process.exit(main());
