import { describe, expect, it } from "vitest";
import { buttonVariants } from "./button";

describe("buttonVariants", () => {
  it("varian outline memakai bingkai terlihat, bukan border-transparent bawaan", () => {
    const classes = buttonVariants({ variant: "outline" }).split(" ");
    expect(classes).toContain("border-border");
    expect(classes).not.toContain("border-transparent");
  });

  it("kelas tambahan menimpa kelas bawaan yang bentrok", () => {
    const classes = buttonVariants({ variant: "outline", className: "h-10" }).split(" ");
    expect(classes).toContain("h-10");
    expect(classes).not.toContain("h-8");
  });
});
