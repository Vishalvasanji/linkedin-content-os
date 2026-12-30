import { randomUUID } from "node:crypto";
import type { ConnectorStatus, ContentItem, ContentStatus, Weekday } from "./types";

const MASTER_CONTENT_INDEX_ID = "17PkSdromqJ9CMwBsKt-W6xGXyqi4yDQmNa5acCaQQzM";
const MASTER_CONTENT_INDEX_SHEET = "Content Index";
const ALLOWED_DAYS = new Set<Weekday>(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
const ALLOWED_STATUSES = new Set<ContentStatus>([
  "Not Started", "Generating", "Needs Recording", "Ready for Review", "Approved", "Rejected", "Published"
]);

export class ConnectorError extends Error {
  constructor(message: string, public status = 502, public code = "CONNECTOR_ERROR") {
    super(message);
  }
}

interface ConnectorOptions {
  method?: "GET" | "POST";
  params?: Record<string, string | number | boolean | undefined>;
  body?: Record<string, unknown>;
  retry?: boolean;
}

function config() {
  const url = process.env.LINKEDIN_OS_CONNECTOR_URL;
  const secret = process.env.LINKEDIN_OS_API_SECRET;
  if (!url || !secret) throw new ConnectorError("The Drive connector is not configured.", 503, "NOT_CONFIGURED");
  return { url, secret };
}

export async function callConnector(action: string, options: ConnectorOptions = {}): Promise<unknown> {
  const { url, secret } = config();
  const method = options.method ?? "GET";
  const requestId = randomUUID();
  const endpoint = new URL(url);
  endpoint.searchParams.set("action", action);
  endpoint.searchParams.set("secret", secret);
  endpoint.searchParams.set("apiSecret", secret);
  endpoint.searchParams.set("requestId", requestId);
  endpoint.searchParams.set("masterContentIndexId", MASTER_CONTENT_INDEX_ID);
  endpoint.searchParams.set("sheet", MASTER_CONTENT_INDEX_SHEET);
  for (const [key, value] of Object.entries(options.params ?? {})) {
    if (value !== undefined) endpoint.searchParams.set(key, String(value));
  }

  const attempts = method === "GET" && options.retry !== false ? 2 : 1;
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(endpoint, {
        method,
        redirect: "follow",
        cache: "no-store",
        headers: method === "POST" ? { "Content-Type": "text/plain;charset=utf-8" } : undefined,
        body: method === "POST" ? JSON.stringify({ action, secret, apiSecret: secret, requestId, ...options.body }) : undefined,
        signal: controller.signal
      });
      const text = await response.text();
      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        throw new ConnectorError("The Drive connector returned a malformed response.", 502, "MALFORMED_RESPONSE");
      }
      if (!response.ok) throw new ConnectorError(`Drive connector request failed (${response.status}).`, response.status);
      const record = asRecord(payload);
      if (record.success === false) {
        const message = typeof record.error === "string" ? record.error : "Drive connector rejected the request.";
        if (/unauthor/i.test(message)) throw new ConnectorError("The Drive connector rejected its server credentials.", 401, "UNAUTHORIZED");
        if (/conflict|changed|expectedUpdatedAt/i.test(message)) {
          throw new ConnectorError("This review package changed in Google Drive. Refresh before continuing.", 409, "CONFLICT");
        }
        throw new ConnectorError(message, 502);
      }
      console.info(JSON.stringify({ event: "connector_request", requestId, action, result: "success", timestamp: new Date().toISOString() }));
      return payload;
    } catch (error) {
      lastError = error;
      if (error instanceof ConnectorError && error.status < 500) throw error;
      if (attempt + 1 < attempts) continue;
    } finally {
      clearTimeout(timeout);
    }
  }
  if (lastError instanceof ConnectorError) throw lastError;
  if (lastError instanceof Error && lastError.name === "AbortError") {
    throw new ConnectorError("The Drive connector timed out. Try again.", 504, "TIMEOUT");
  }
  throw new ConnectorError("The Drive connector could not be reached.", 502);
}

export function unwrapPayload(payload: unknown): unknown {
  const record = asRecord(payload);
  if ("data" in record) return record.data;
  if ("result" in record) return record.result;
  return payload;
}

export function normalizeList(payload: unknown): ContentItem[] {
  const value = unwrapPayload(payload);
  const record = asRecord(value);
  const candidates = Array.isArray(value) ? value : firstArray(record.items, record.files, record.content, record.posts, record.results);
  return candidates.map(normalizeItem).filter((item): item is ContentItem => item !== null);
}

export function normalizeItem(payload: unknown): ContentItem | null {
  const value = unwrapPayload(payload);
  const record = asRecord(value);
  const nested = asRecord(record.file ?? record.item ?? record.post ?? value);
  const title = textValue(nested.title, nested.name, nested.fileName, nested.sourcePackage);
  const url = textValue(nested.reviewPackageUrl, nested.review_package_url, nested.url, nested.webViewLink, nested.fileUrl);
  const listedId = textValue(nested.id);
  const explicitFileId = textValue(nested.fileId, nested.driveFileId, nested.drive_file_id, nested.googleDriveFileId);
  const isDriveFile = /application\/vnd\.google-apps\./i.test(textValue(nested.mimeType, nested.mime_type)) || /https:\/\/(?:docs|drive)\.google\.com\//i.test(url);
  const fileId = explicitFileId || (isDriveFile ? listedId : "");
  const id = textValue(nested.contentId, nested.content_id, textValue(nested.content, nested.documentText, nested.text).match(/^Content ID:[ \t]*([\w-]+)/im)?.[1], listedId, fileId);
  const dateHint = normalizeDate(textValue(nested.plannedDate, nested.publicationDate, nested.publication_date, nested.date, dateFromTitle(title)));
  const fromDate = /^\d{4}-\d{2}-\d{2}$/.test(dateHint)
    ? ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][new Date(dateHint+"T12:00:00Z").getUTCDay()] : "";
  const day = titleCase(textValue(fromDate, nested.day, dayFromTitle(title))) as Weekday;
  const content = textValue(nested.finalPost, nested.final_post, nested.body, nested.content, nested.documentText, nested.text, nested.preview);
  const status = titleCase(textValue(nested.status, statusFromContent(content), "Not Started").split(/\s+[—–-]\s+/)[0].trim()) as ContentStatus;
  if (!id || !fileId || !ALLOWED_DAYS.has(day) || !ALLOWED_STATUSES.has(status)) return null;
  const plannedDate = dateHint;
  return {
    id,
    fileId,
    title: title || `${plannedDate} — ${day}`,
    week: textValue(nested.week, nested.weekOf, nested.week_of, weekFromDate(plannedDate)),
    day,
    plannedDate,
    status,
    category: textValue(nested.category, nested.contentCategory, nested.content_category, categoryFromTitle(title)),
    finalPost: extractFinalPost(content),
    reviewPackageUrl: safeDriveUrl(url, fileId),
    updatedAt: textValue(nested.updatedAt, nested.updated_at, nested.modifiedTime, nested.modified_time, new Date(0).toISOString())
  };
}

export function normalizeStatus(payload: unknown): ConnectorStatus {
  const value = asRecord(unwrapPayload(payload));
  const counts = asRecord(value.counts ?? value.fileCounts ?? value.folders);
  return {
    healthy: value.healthy === true || value.connected === true || value.ok === true || value.status === "ok" || value.status === "healthy",
    lastSync: textValue(value.lastSync, value.lastSuccessfulSync, value.last_sync, value.syncedAt) || null,
    counts: {
      contentBrain: folderCount(counts.contentBrain, counts.content_brain, counts.contentBrainFileCount, value.contentBrainFileCount, counts["01 - Content Brain"]),
      workingAssets: folderCount(counts.workingAssets, counts.working_assets, counts.workingAssetsFileCount, value.workingAssetsFileCount, counts["02 - Working Assets"]),
      video: folderCount(counts.video, counts.videoFileCount, value.videoFileCount, counts["03 - Video"]),
      published: folderCount(counts.published, counts.publishedFileCount, value.publishedFileCount, counts["04 - Published"])
    },
    message: textValue(value.message)
  };
}

function asRecord(value: unknown): Record<string, any> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
}
function firstArray(...values: unknown[]): unknown[] { return values.find(Array.isArray) as unknown[] ?? []; }
function textValue(...values: unknown[]): string {
  const found = values.find((value) => typeof value === "string" && value.trim());
  return typeof found === "string" ? found.trim() : "";
}
function numberValue(...values: unknown[]): number {
  const found = values.find((value) => typeof value === "number" || (typeof value === "string" && /^\d+$/.test(value)));
  return found === undefined ? 0 : Number(found);
}
function folderCount(...values: unknown[]): number {
  for (const value of values) {
    const record = asRecord(value);
    const count = numberValue(value, record.itemCount, record.fileCount, record.count);
    if (count || count === 0 && Object.keys(record).some((key) => ["itemCount", "fileCount", "count"].includes(key))) return count;
  }
  return 0;
}
function titleCase(value: string): string {
  return value.toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase()).replace("For Review", "for Review");
}
function dayFromTitle(title: string): string { return title.match(/Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday/i)?.[0] ?? ""; }
function dateFromTitle(title: string): string { return title.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? ""; }
function statusFromContent(content: string): string {
  const value = content.match(/(?:^|\n)\s*Status:\s*([^\n]+)/i)?.[1]?.replace(/\([^)]*\)/g, "").trim() ?? "";
  const status = titleCase(value.split(/\s+[—–-]\s+/)[0].trim()) as ContentStatus;
  return ALLOWED_STATUSES.has(status) ? status : "";
}
function categoryFromTitle(title: string): string {
  const match = title.match(/(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s+(.+?)\s+(?:Review Package)?$/i);
  return match?.[1]?.replace(/^[-—]\s*/, "").replace(/\s+[-—]\s*$/, "") ?? "";
}
function normalizeDate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!match) return value;
  const year = match[3].length === 2 ? `20${match[3]}` : match[3];
  return `${year}-${match[1].padStart(2, "0")}-${match[2].padStart(2, "0")}`;
}
function extractFinalPost(value: string): string {
  if (!value) return "";
  const body = value.replace(/\r/g, "");
  const section = body.match(/^(?:#{1,4}\s*)?(?:final (?:proposed )?(?:written |linkedin )?(?:post|copy)|linkedin (?:post|copy)|post copy)(?:\s*[:—–-][^\n]*)?[ \t]*\n([\s\S]*)$/im);
  // Daily packages have an explicit end marker. A sentence beginning with
  // “Research” or “Media” in the body must survive approval intact.
  if (section && /^Final LinkedIn Post[ \t]*$/im.test(body) && /^Review Notes[ \t]*$/im.test(section[1]))
    return section[1].split(/^Review Notes[ \t]*$/im)[0].trim();
  if (section) return section[1].split(/\n\s*(?:#{1,4}\s*)?(?:selected developments|media\b|graphic concept|agent[’']?s? notes|source[s]?\b|research\b|visual concept|supporting evidence|project fact sheet|self.review|review notes|character count|similarity check)/i)[0].trim();
  if (/^(?:content id|proposed publication|status|primary pillar)\s*:/im.test(body) || /^.+gate 1 review package/im.test(body)) return "";
  return body.trim();
}
function weekFromDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return "";
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7));
  const start = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((date.getTime() - start.getTime()) / 86400000) + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}
function safeDriveUrl(value: string, fileId: string): string {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && ["drive.google.com", "docs.google.com"].includes(url.hostname)) return url.toString();
  } catch {}
  return fileId ? `https://docs.google.com/document/d/${encodeURIComponent(fileId)}/edit` : "";
}
