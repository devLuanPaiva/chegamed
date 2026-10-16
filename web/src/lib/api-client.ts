import { logJson, serializeError } from "@/lib/logger";

function parseJson(body: BodyInit | null | undefined): unknown {
  if (typeof body !== "string") {
    return null;
  }

  try {
    return JSON.parse(body);
  } catch {
    return "[corpo não-JSON]";
  }
}

export interface ApiFieldError {
  code: string;
  field: string | null;
  detail: string;
}

export interface ApiSuccessBody<T> {
  success: true;
  message: string;
  data: T;
}

interface ApiErrorBody {
  status: string;
  message: string;
  data: unknown;
  errors: ApiFieldError[];
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly errors: ApiFieldError[];

  constructor(status: number, message: string, errors: ApiFieldError[]) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.errors = errors;
  }

  fieldError(field: string): string | undefined {
    return this.errors.find((error) => error.field === field)?.detail;
  }

  hasCode(code: string): boolean {
    return this.errors.some((error) => error.code === code);
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = process.env.API_BASE_URL;

  if (!baseUrl) {
    throw new Error("A variável de ambiente API_BASE_URL não está configurada.");
  }

  const url = `${baseUrl}${path}`;
  const method = init?.method ?? "GET";
  const startedAt = Date.now();

  logJson("info", "api.request", { method, url, body: parseJson(init?.body) });

  let response: Response;

  try {
    response = await fetch(url, {
      ...init,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
      },
    });
  } catch (error) {
    logJson("error", "api.network-error", {
      method,
      url,
      durationMs: Date.now() - startedAt,
      error: serializeError(error),
    });
    throw error;
  }

  const body = await response.json().catch(() => null);

  logJson(response.ok ? "info" : "warn", "api.response", {
    method,
    url,
    status: response.status,
    durationMs: Date.now() - startedAt,
    body,
  });

  if (!response.ok) {
    const errorBody = body as ApiErrorBody | null;
    throw new ApiClientError(
      response.status,
      errorBody?.message ?? "Não foi possível completar a solicitação.",
      errorBody?.errors ?? [],
    );
  }

  return (body as ApiSuccessBody<T>).data;
}
