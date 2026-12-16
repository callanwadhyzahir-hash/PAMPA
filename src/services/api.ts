const apiBaseUrl = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001").replace(/\/$/, "");

export interface ApiErrorResponse {
  details?: unknown;
  message?: string | string[];
  [key: string]: unknown;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly response?: ApiErrorResponse,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getErrorMessage(response?: ApiErrorResponse): string {
  if (typeof response?.message === "string") {
    return response.message;
  }

  if (Array.isArray(response?.message)) {
    return response.message.join(". ");
  }

  return "No se pudo completar la solicitud.";
}

async function getErrorResponse(response: Response): Promise<ApiErrorResponse | undefined> {
  try {
    const body: unknown = await response.json();
    return isApiErrorResponse(body) ? body : undefined;
  } catch {
    return undefined;
  }
}

/** Auth calls that make sense without a session: a 401 there is an answer. */
const SESSIONLESS_PATHS = [
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/verify-email",
  "/auth/resend-verification",
  "/auth/forgot-password",
  "/auth/reset-password",
];

let refreshing: Promise<void> | null = null;

/** One refresh at a time: every request that hits a 401 waits for the same one. */
function refreshSession(): Promise<void> {
  refreshing ??= apiFetch<void>("/auth/refresh", { method: "POST" }, false).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function apiFetch<T>(
  path: string,
  init?: RequestInit,
  allowRefresh = true,
): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...init,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError("No fue posible conectarse con el servidor.", 0);
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      allowRefresh &&
      !SESSIONLESS_PATHS.includes(path)
    ) {
      let refreshed = false;
      try {
        await refreshSession();
        refreshed = true;
      } catch (error) {
        // Only a 401 means the session is over. A network or server failure
        // must not look like a logout, so it surfaces as itself.
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
      }
      if (refreshed) return apiFetch<T>(path, init, false);
    }
    const errorResponse = await getErrorResponse(response);
    throw new ApiError(
      getErrorMessage(errorResponse),
      response.status,
      errorResponse,
      errorResponse?.details,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export { apiFetch };
