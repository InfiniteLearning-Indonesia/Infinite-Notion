import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { ApiError, toApiError } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

export type ShareLink = NonNullable<components["schemas"]["ShareLink"]>;
export type ShareView = components["schemas"]["ShareView"];

/** Sama dengan batas di backend (`SHARE_PASSWORD_MIN_LENGTH`). */
export const SHARE_PASSWORD_MIN_LENGTH = 8;

// --- Pemilik workspace: status dan pengelolaan link sebuah halaman ------------------------

export const shareStatusQueryKey = (pageId: string) => ["share-status", pageId] as const;

export const shareStatusQueryOptions = (pageId: string) =>
  queryOptions({
    queryKey: shareStatusQueryKey(pageId),
    queryFn: async (): Promise<ShareLink | null> => {
      const { data, error, response } = await api.GET("/api/pages/{id}/share", {
        params: { path: { id: pageId } },
      });
      if (!data) throw toApiError(response, error);
      return data.link;
    },
  });

/** Membuat link, mengganti password, atau membuat ulang alamatnya. */
export async function saveShareLink(
  pageId: string,
  body: { password?: string; regenerate?: boolean },
): Promise<ShareLink> {
  try {
    const { data, error, response } = await api.PUT("/api/pages/{id}/share", {
      params: { path: { id: pageId } },
      body,
    });
    if (!data?.link) throw toApiError(response, error);
    return data.link;
  } catch (err) {
    throw err instanceof ApiError ? err : new ApiError(0, "NETWORK", "Server tidak terjangkau");
  }
}

export async function revokeShareLink(pageId: string): Promise<void> {
  try {
    const { error, response } = await api.DELETE("/api/pages/{id}/share", {
      params: { path: { id: pageId } },
    });
    if (!response.ok) throw toApiError(response, error);
  } catch (err) {
    throw err instanceof ApiError ? err : new ApiError(0, "NETWORK", "Server tidak terjangkau");
  }
}

/** Alamat link yang dibagikan ke orang lain. */
export function shareUrl(token: string, origin: string = window.location.origin): string {
  return `${origin}/s/${token}`;
}

// --- Orang tanpa akun: membuka link ----------------------------------------------------

/** Keadaan link dari sudut pandang perangkat ini. */
export type ShareState =
  | { status: "open"; view: ShareView }
  | { status: "locked" }
  | { status: "missing" };

export const shareViewQueryKey = (token: string) => ["share-view", token] as const;

export const shareViewQueryOptions = (token: string) =>
  queryOptions({
    queryKey: shareViewQueryKey(token),
    queryFn: async (): Promise<ShareState> => {
      const { data, error, response } = await api.GET("/api/share/{token}", {
        params: { path: { token } },
      });
      if (data) return { status: "open", view: data };
      if (response.status === 401) return { status: "locked" };
      if (response.status === 404 || response.status === 400) return { status: "missing" };
      throw toApiError(response, error);
    },
    // Keadaan link bisa berubah kapan saja (dicabut, password diganti); selalu periksa ulang.
    staleTime: 0,
    retry: 1,
  });

/** Memasukkan password. Berhasil: perangkat ini mendapat akses dan isi halamannya. */
export async function unlockShare(token: string, password: string): Promise<ShareState> {
  const { data, error, response } = await api.POST("/api/share/{token}/unlock", {
    params: { path: { token } },
    body: { password },
  });
  if (data) return { status: "open", view: data };
  if (response.status === 404) return { status: "missing" };
  throw toApiError(response, error);
}
