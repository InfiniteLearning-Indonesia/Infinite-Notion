import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// jsdom tidak mengimplementasikan scrollTo, padahal router memanggilnya saat navigasi.
window.scrollTo = vi.fn();

afterEach(() => {
  cleanup();
});
