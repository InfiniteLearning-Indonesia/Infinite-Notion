import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";

const { notifyUnauthorized } = vi.hoisted(() => ({ notifyUnauthorized: vi.fn() }));

vi.mock("@/lib/env", () => ({
  env: { apiUrl: "https://api.contoh.id", collabUrl: "wss://api.contoh.id/collab" },
}));
vi.mock("@/lib/api/client", () => ({
  notifyUnauthorized,
  notifyAccessRevoked: vi.fn(),
  ACCOUNT_NOT_ALLOWED: "ACCOUNT_NOT_ALLOWED",
}));

const { isUploadedFileUrl, resolveFileUrl } = await import("./file-url");
const { fileStrings } = await import("./strings");
const { uploadErrorMessage, uploadFile } = await import("./upload");

const FILE_ID = "0196f0c2-1c1e-7c3a-9d5e-2f6f3f6f3f6f";

describe("resolveFileUrl", () => {
  it("berkas unggahan diberi host API yang sedang dipakai", () => {
    expect(resolveFileUrl(`/api/files/${FILE_ID}`)).toBe(
      `https://api.contoh.id/api/files/${FILE_ID}`,
    );
  });

  it.each([
    "https://situs-lain.id/gambar.png",
    "data:image/png;base64,AAAA",
    "/api/files/bukan-uuid",
    `/api/files/${FILE_ID}/lagi`,
    `//jahat.id/api/files/${FILE_ID}`,
    "/api/me",
    "",
  ])("alamat lain dikembalikan apa adanya: %j", (url) => {
    expect(isUploadedFileUrl(url)).toBe(false);
    expect(resolveFileUrl(url)).toBe(url);
  });
});

describe("uploadErrorMessage", () => {
  it("berkas terlalu besar menyebut batasnya dalam MB", () => {
    const error = new ApiError(413, "FILE_TOO_LARGE", "", { maxBytes: 25 * 1024 * 1024 });
    expect(uploadErrorMessage(error)).toBe(fileStrings.errors.tooLarge(25));
  });

  it.each([
    ["FILE_EMPTY", fileStrings.errors.empty],
    ["NETWORK", fileStrings.errors.network],
    ["RATE_LIMITED", fileStrings.errors.rateLimited],
    ["PAGE_IN_TRASH", fileStrings.errors.inTrash],
    ["INTERNAL_ERROR", fileStrings.errors.generic],
  ])("kode %s", (code, message) => {
    expect(uploadErrorMessage(new ApiError(500, code, ""))).toBe(message);
  });

  it("error yang bukan dari API memakai pesan umum", () => {
    expect(uploadErrorMessage(new Error("apa pun"))).toBe(fileStrings.errors.generic);
  });
});

describe("uploadFile", () => {
  /** XMLHttpRequest tiruan: mencatat permintaan dan membiarkan test menentukan jawabannya. */
  class FakeXhr {
    static last: FakeXhr | null = null;
    method = "";
    url = "";
    withCredentials = false;
    responseType = "";
    headers: Record<string, string> = {};
    body: unknown = null;
    status = 0;
    responseText = "";
    upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;

    constructor() {
      FakeXhr.last = this;
    }
    open(method: string, url: string) {
      this.method = method;
      this.url = url;
    }
    setRequestHeader(name: string, value: string) {
      this.headers[name] = value;
    }
    send(body: unknown) {
      this.body = body;
    }
    abort() {
      this.onabort?.();
    }
    respond(status: number, body: unknown) {
      this.status = status;
      this.responseText = typeof body === "string" ? body : JSON.stringify(body);
      this.onload?.();
    }
  }

  const file = (size: number, name = "foto.png") =>
    new File([new Uint8Array(size)], name, { type: "image/png" });
  const lastXhr = () => FakeXhr.last as FakeXhr;

  beforeEach(() => {
    FakeXhr.last = null;
    notifyUnauthorized.mockClear();
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("mengirim isi berkas apa adanya ke halaman yang dituju, dengan cookie sesi", async () => {
    const uploaded = { id: FILE_ID, url: `/api/files/${FILE_ID}`, mime: "image/png" };
    const input = file(10, "foto profil.png");
    const promise = uploadFile(input, { pageId: "halaman-1" });
    const xhr = lastXhr();

    const url = new URL(xhr.url);
    expect(xhr.method).toBe("POST");
    expect(`${url.origin}${url.pathname}`).toBe("https://api.contoh.id/api/files");
    expect(url.searchParams.get("pageId")).toBe("halaman-1");
    expect(url.searchParams.get("name")).toBe("foto profil.png");
    expect(url.searchParams.get("id")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
    expect(xhr.withCredentials).toBe(true);
    expect(xhr.headers["Content-Type"]).toBe("application/octet-stream");
    expect(xhr.body).toBe(input);

    xhr.respond(201, uploaded);
    await expect(promise).resolves.toEqual(uploaded);
  });

  it("melaporkan kemajuan dari 0 sampai 1", async () => {
    const seen: number[] = [];
    const promise = uploadFile(file(100), { pageId: "p", onProgress: (value) => seen.push(value) });
    const xhr = lastXhr();
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 25, total: 100 } as ProgressEvent);
    xhr.upload.onprogress?.({ lengthComputable: false, loaded: 50, total: 0 } as ProgressEvent);
    xhr.respond(201, {});
    await promise;
    expect(seen).toEqual([0.25, 1]);
  });

  it("berkas kosong dan berkas terlalu besar ditolak tanpa mengirim apa pun", async () => {
    await expect(uploadFile(file(0), { pageId: "p" })).rejects.toMatchObject({
      code: "FILE_EMPTY",
    });
    await expect(uploadFile(file(11), { pageId: "p", maxBytes: 10 })).rejects.toMatchObject({
      code: "FILE_TOO_LARGE",
      details: { maxBytes: 10 },
    });
    expect(FakeXhr.last).toBeNull();
  });

  it("penolakan server diteruskan sebagai ApiError dengan kodenya", async () => {
    const promise = uploadFile(file(10), { pageId: "p" });
    lastXhr().respond(413, {
      error: { code: "FILE_TOO_LARGE", message: "x", details: { maxBytes: 5 } },
    });
    await expect(promise).rejects.toMatchObject({
      status: 413,
      code: "FILE_TOO_LARGE",
      details: { maxBytes: 5 },
    });
  });

  it("jawaban error yang bukan JSON tetap menjadi ApiError", async () => {
    const promise = uploadFile(file(10), { pageId: "p" });
    lastXhr().respond(502, "<html>Bad Gateway</html>");
    await expect(promise).rejects.toMatchObject({ status: 502, code: "UNKNOWN" });
  });

  it("sesi habis (401) memicu penanganan sesi", async () => {
    const promise = uploadFile(file(10), { pageId: "p" });
    lastXhr().respond(401, { error: { code: "UNAUTHENTICATED", message: "x", details: {} } });
    await expect(promise).rejects.toMatchObject({ status: 401 });
    expect(notifyUnauthorized).toHaveBeenCalledOnce();
  });

  it("jaringan putus dilaporkan sebagai masalah koneksi", async () => {
    const promise = uploadFile(file(10), { pageId: "p" });
    lastXhr().onerror?.();
    await expect(promise).rejects.toMatchObject({ code: "NETWORK" });
  });

  it("bisa dibatalkan", async () => {
    const controller = new AbortController();
    const promise = uploadFile(file(10), { pageId: "p", signal: controller.signal });
    controller.abort();
    await expect(promise).rejects.toMatchObject({ code: "ABORTED" });
  });
});
