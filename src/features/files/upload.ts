import { v7 as uuidv7 } from "uuid";
import { ACCOUNT_NOT_ALLOWED, notifyAccessRevoked, notifyUnauthorized } from "@/lib/api/client";
import { clientId } from "@/lib/api/client-id";
import { ApiError } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";
import { env } from "@/lib/env";
import { fileStrings } from "./strings";

export type UploadedFile = components["schemas"]["File"];

export type UploadOptions = {
  pageId: string;
  /** Ukuran terbesar yang diterima server (dari `/api/me`), untuk menolak lebih awal. */
  maxBytes?: number;
  /** Dipanggil selama unggahan berjalan dengan nilai 0 sampai 1. */
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
};

const MB = 1024 * 1024;

/** Pesan untuk user dari sebuah kegagalan unggah. */
export function uploadErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return fileStrings.errors.generic;
  switch (error.code) {
    case "FILE_TOO_LARGE": {
      const maxBytes = Number(error.details.maxBytes);
      return Number.isFinite(maxBytes) && maxBytes > 0
        ? fileStrings.errors.tooLarge(Math.floor(maxBytes / MB))
        : fileStrings.errors.generic;
    }
    case "FILE_EMPTY":
      return fileStrings.errors.empty;
    case "NETWORK":
      return fileStrings.errors.network;
    case "RATE_LIMITED":
      return fileStrings.errors.rateLimited;
    case "PAGE_IN_TRASH":
      return fileStrings.errors.inTrash;
    default:
      return fileStrings.errors.generic;
  }
}

function parseError(xhr: XMLHttpRequest): ApiError {
  try {
    const body = JSON.parse(xhr.responseText) as {
      error?: { code?: string; message?: string; details?: Record<string, unknown> };
    };
    if (body.error?.code) {
      return new ApiError(
        xhr.status,
        body.error.code,
        body.error.message ?? "",
        body.error.details ?? {},
      );
    }
  } catch {
    // Body bukan JSON (misalnya halaman error dari proxy): pakai status saja.
  }
  return new ApiError(xhr.status, "UNKNOWN", `Unggahan gagal (${xhr.status})`);
}

/**
 * Mengunggah satu berkas ke sebuah halaman. Isi berkas dikirim apa adanya sebagai body
 * permintaan. Memakai XMLHttpRequest, bukan `fetch`, karena hanya itu yang melaporkan
 * kemajuan unggahan.
 *
 * Gagal dengan `ApiError`; `uploadErrorMessage` mengubahnya menjadi pesan untuk user.
 */
export function uploadFile(file: File, options: UploadOptions): Promise<UploadedFile> {
  const { pageId, maxBytes, onProgress, signal } = options;

  if (file.size === 0) {
    return Promise.reject(new ApiError(400, "FILE_EMPTY", fileStrings.errors.empty));
  }
  if (maxBytes !== undefined && file.size > maxBytes) {
    return Promise.reject(new ApiError(413, "FILE_TOO_LARGE", "", { maxBytes }));
  }

  return new Promise<UploadedFile>((resolve, reject) => {
    const query = new URLSearchParams({ id: uuidv7(), pageId, name: file.name || "berkas" });
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${env.apiUrl}/api/files?${query}`);
    xhr.withCredentials = true;
    xhr.responseType = "text";
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.setRequestHeader("X-Client-Id", clientId);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          onProgress?.(1);
          resolve(JSON.parse(xhr.responseText) as UploadedFile);
        } catch {
          reject(new ApiError(xhr.status, "UNKNOWN", "Jawaban server tidak terbaca"));
        }
        return;
      }
      if (xhr.status === 401) notifyUnauthorized();
      const error = parseError(xhr);
      if (xhr.status === 403 && error.code === ACCOUNT_NOT_ALLOWED) notifyAccessRevoked();
      reject(error);
    };
    xhr.onerror = () => reject(new ApiError(0, "NETWORK", fileStrings.errors.network));
    xhr.onabort = () => reject(new ApiError(0, "ABORTED", "Unggahan dibatalkan"));

    if (signal) {
      if (signal.aborted) {
        reject(new ApiError(0, "ABORTED", "Unggahan dibatalkan"));
        return;
      }
      signal.addEventListener("abort", () => xhr.abort(), { once: true });
    }
    xhr.send(file);
  });
}
