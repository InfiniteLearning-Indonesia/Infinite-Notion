/** Error dari API dengan bentuk baku `{ error: { code, message, details } }`. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type ErrorBody = {
  error?: { code?: string; message?: string; details?: Record<string, unknown> };
};

/** Mengubah respons gagal menjadi ApiError, walau body-nya bukan bentuk baku. */
export function toApiError(response: Response, body: unknown): ApiError {
  const error = (body as ErrorBody | undefined)?.error;
  return new ApiError(
    response.status,
    error?.code ?? "UNKNOWN",
    error?.message ?? `Permintaan gagal (${response.status})`,
    error?.details ?? {},
  );
}
