"use client";

import { useSessionStore } from "@/stores/session-store";

const IDENTITY_API_BASE =
  process.env.NEXT_PUBLIC_IDENTITY_API_URL || "http://localhost:3001";
const CATALOG_API_BASE =
  process.env.NEXT_PUBLIC_CATALOG_API_URL || "http://localhost:3003";
const INVENTORY_API_BASE =
  process.env.NEXT_PUBLIC_INVENTORY_API_URL || "http://localhost:3004";
const PROCUREMENT_API_BASE =
  process.env.NEXT_PUBLIC_PROCUREMENT_API_URL || "http://localhost:3005";
const SALES_API_BASE =
  process.env.NEXT_PUBLIC_SALES_API_URL || "http://localhost:3006";
const TENANT_API_BASE =
  process.env.NEXT_PUBLIC_TENANT_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:3002";
const NOTIFICATION_API_BASE =
  process.env.NEXT_PUBLIC_NOTIFICATION_API_URL || "http://localhost:3007";
const REPORTING_API_BASE =
  process.env.NEXT_PUBLIC_REPORTING_API_URL || "http://localhost:3008";

function resolveBaseUrl(path: string): string {
  if (path.startsWith("/api/v1/notifications")) {
    return NOTIFICATION_API_BASE;
  }
  if (path.startsWith("/api/v1/reports")) {
    return REPORTING_API_BASE;
  }
  if (path.startsWith("/api/v1/auth")) {
    return IDENTITY_API_BASE;
  }
  if (path.startsWith("/api/v1/inventory")) {
    return INVENTORY_API_BASE;
  }
  if (path.startsWith("/api/v1/catalog")) {
    return CATALOG_API_BASE;
  }
  if (path.startsWith("/api/v1/procurement")) {
    return PROCUREMENT_API_BASE;
  }
  if (path.startsWith("/api/v1/sales")) {
    return SALES_API_BASE;
  }
  return TENANT_API_BASE;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

async function tryRefreshSession(): Promise<string | null> {
  const { refreshToken, updateTokens, clearSession } = useSessionStore.getState();
  if (!refreshToken) return null;

  const res = await fetch(`${IDENTITY_API_BASE}/api/v1/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });

  if (!res.ok) {
    clearSession();
    return null;
  }

  const data = await res.json();
  updateTokens({
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    context: data.context,
  });
  return data.accessToken as string;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { idempotencyKey?: string; skipAuth?: boolean } = {},
): Promise<T> {
  const { accessToken } = useSessionStore.getState();
  const headers = new Headers(options.headers);

  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("x-correlation-id", crypto.randomUUID());

  if (options.idempotencyKey) {
    headers.set("Idempotency-Key", options.idempotencyKey);
  } else if (options.method && ["POST", "PUT", "PATCH"].includes(options.method.toUpperCase())) {
    headers.set("Idempotency-Key", crypto.randomUUID());
  }

  if (!options.skipAuth && accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const baseUrl = resolveBaseUrl(path);

  let res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && !options.skipAuth) {
    const newAccess = await tryRefreshSession();
    if (newAccess) {
      headers.set("Authorization", `Bearer ${newAccess}`);
      res = await fetch(`${baseUrl}${path}`, { ...options, headers });
    }
  }

  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    let details: unknown;
    try {
      const errBody = await res.json();
      details = errBody;
      errMsg = Array.isArray(errBody.message)
        ? errBody.message.join(", ")
        : errBody.message || errBody.error || errMsg;
    } catch {
      // non-JSON error
    }
    throw new ApiError(res.status, errMsg, details);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}
