import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./create-client";

describe("createApiClient", () => {
  it("memanggil path bertipe dari spec, ke baseUrl, dengan cookie ikut terkirim", async () => {
    const fetchMock = vi.fn(async (_input: Request) => Response.json({ status: "ok" }));
    const api = createApiClient("http://localhost:3001", fetchMock as unknown as typeof fetch);

    // "/health" hanya lolos typecheck jika ada di schema.d.ts hasil generate.
    const { data, error } = await api.GET("/health");

    expect(error).toBeUndefined();
    expect(data).toEqual({ status: "ok" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const request = fetchMock.mock.calls[0]?.[0];
    expect(request?.url).toBe("http://localhost:3001/health");
    expect(request?.credentials).toBe("include");
  });
});
