import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { ApiError, toApiError } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

export type AccessEntry = components["schemas"]["AccessEntry"];
export type AddEmailsResult = components["schemas"]["AddEmailsResult"];

export const accessListQueryKey = ["access-list"] as const;

export const accessListQueryOptions = queryOptions({
  queryKey: accessListQueryKey,
  queryFn: async (): Promise<AccessEntry[]> => {
    const { data, error, response } = await api.GET("/api/admin/allowed-emails");
    if (!data) throw toApiError(response, error);
    return data.entries;
  },
  staleTime: 0,
});

const networkError = () => new ApiError(0, "NETWORK", "Server tidak terjangkau");

export async function addAllowedEmails(emails: string[]): Promise<AddEmailsResult> {
  try {
    const { data, error, response } = await api.POST("/api/admin/allowed-emails", {
      body: { emails },
    });
    if (!data) throw toApiError(response, error);
    return data;
  } catch (err) {
    throw err instanceof ApiError ? err : networkError();
  }
}

export async function removeAllowedEmail(email: string): Promise<void> {
  try {
    const { error, response } = await api.DELETE("/api/admin/allowed-emails/{email}", {
      params: { path: { email } },
    });
    if (!response.ok) throw toApiError(response, error);
  } catch (err) {
    throw err instanceof ApiError ? err : networkError();
  }
}
