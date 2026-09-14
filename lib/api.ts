import { NextResponse } from "next/server";
import { ConnectorError } from "./connector";

export const dynamic = "force-dynamic";

export function success<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status, headers: privateHeaders() });
}

export function failure(error: unknown) {
  const requestId = crypto.randomUUID();
  if (error instanceof ConnectorError) {
    console.error(JSON.stringify({ event: "api_error", requestId, code: error.code, status: error.status, timestamp: new Date().toISOString() }));
    return NextResponse.json({ success: false, error: error.message, code: error.code, requestId }, { status: error.status, headers: privateHeaders() });
  }
  console.error(JSON.stringify({ event: "api_error", requestId, code: "INTERNAL_ERROR", status: 500, timestamp: new Date().toISOString() }));
  return NextResponse.json({ success: false, error: "An unexpected server error occurred.", code: "INTERNAL_ERROR", requestId }, { status: 500, headers: privateHeaders() });
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) throw new ConnectorError("Expected a JSON request body.", 415, "INVALID_REQUEST");
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    return body as Record<string, unknown>;
  } catch {
    throw new ConnectorError("The request body is malformed.", 400, "INVALID_REQUEST");
  }
}

export function requiredString(body: Record<string, unknown>, key: string, max = 20000): string {
  const value = body[key];
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new ConnectorError(`${key} is required.`, 400, "INVALID_REQUEST");
  }
  return value.trim();
}

function privateHeaders() {
  return { "Cache-Control": "private, no-store, max-age=0", "X-Robots-Tag": "noindex, nofollow" };
}
