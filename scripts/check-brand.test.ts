import { describe, expect, it } from "vitest";
import { findBrandTextViolations } from "./check-brand";

const matches = (content: string) => findBrandTextViolations(content).map((v) => v.match);

describe("findBrandTextViolations", () => {
  it.each([
    ['<p className="text-brand">a</p>', "text-brand"],
    ['<p className="hover:text-brand/80">a</p>', "text-brand/80"],
    ['<p className="text-brand-soft">a</p>', "text-brand-soft"],
    ['<p className="text-[#8a3dff]">a</p>', "text-[#8a3dff]"],
    ['<p className="text-[#8A3DFFcc]">a</p>', "text-[#8A3DFFcc]"],
    ['<p className="text-[var(--brand)]">a</p>', "text-[var(--brand)]"],
    ['<p className="text-[color:var(--brand)]">a</p>', "text-[color:var(--brand)]"],
    ['<p className="text-(--brand)">a</p>', "text-(--brand)"],
    [".judul { color: var(--brand); }", "color: var(--brand)"],
    [".judul { color: #8A3DFF; }", "color: #8A3DFF"],
    ['<p style={{ color: "#8a3dff" }}>a</p>', 'color: "#8a3dff'],
    [".judul { -webkit-text-fill-color: var(--brand); }", "text-fill-color: var(--brand)"],
  ])("menolak %s", (content, expected) => {
    expect(matches(content)).toContain(expected);
  });

  it.each([
    '<span className="bg-brand text-white">a</span>',
    '<span className="bg-brand-soft border-brand ring-brand outline-brand">a</span>',
    '<span className="focus-visible:ring-brand">a</span>',
    ".kotak { background-color: var(--brand); }",
    ".kotak { border-color: #8a3dff; outline-color: var(--brand); }",
    ".kotak { caret-color: var(--brand); text-decoration-color: var(--brand); }",
    ":root { --brand: #8a3dff; --ring: var(--brand); }",
    "@utility ring-brand { --tw-ring-color: var(--brand); }",
    '<p className="text-foreground text-muted-foreground">a</p>',
    '<p className="context-brand">a</p>',
  ])("mengizinkan %s", (content) => {
    expect(matches(content)).toEqual([]);
  });

  it("melaporkan nomor baris yang benar", () => {
    const content = ["baris satu", '<p className="text-brand">a</p>', "baris tiga"].join("\n");
    expect(findBrandTextViolations(content)).toEqual([
      { line: 2, match: "text-brand", rule: "utilitas text-brand" },
    ]);
  });
});
