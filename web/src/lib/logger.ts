type LogLevel = "info" | "warn" | "error";

const SENSITIVE_KEYS = new Set(["password", "confirmpassword", "token", "accesstoken", "refreshtoken"]);
const MASKED_KEYS = new Set(["cpf"]);

function maskCpf(value: string): string {
  const digits = value.replaceAll(/\D/g, "");
  return digits.length === 11 ? `${digits.slice(0, 3)}.***.***-${digits.slice(9)}` : "***";
}

export function sanitize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitize);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => {
        const normalizedKey = key.toLowerCase();

        if (SENSITIVE_KEYS.has(normalizedKey)) {
          return [key, "[REDACTED]"];
        }

        if (MASKED_KEYS.has(normalizedKey) && typeof entry === "string") {
          return [key, maskCpf(entry)];
        }

        return [key, sanitize(entry)];
      }),
    );
  }

  return value;
}

export function serializeError(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) {
    return { value: String(error) };
  }

  const cause = (error as { cause?: unknown }).cause;

  return {
    name: error.name,
    message: error.message,
    stack: error.stack,
    ...(cause === undefined ? {} : { cause: serializeError(cause) }),
  };
}

/**
 * Escreve um log em JSON formatado. Senhas são ocultadas e CPFs mascarados antes de
 * qualquer dado ser impresso.
 */
export function logJson(level: LogLevel, event: string, data: Record<string, unknown> = {}): void {
  const entry = JSON.stringify(
    { timestamp: new Date().toISOString(), level, event, ...(sanitize(data) as object) },
    null,
    2,
  );

  if (level === "error") {
    console.error(entry);
  } else if (level === "warn") {
    console.warn(entry);
  } else {
    console.log(entry);
  }
}
