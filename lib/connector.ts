import type { ConnectorStatus, ContentItem, ContentStatus, Weekday } from "./types";

const ALLOWED_DAYS = new Set<Weekday>(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
const ALLOWED_STATUSES = new Set<ContentStatus>([
  "Not Started", "Generating", "Needs Recording", "Ready for Review", "Approved", "Rejected", "Published"
]);

export class ConnectorError extends Error {
  constructor(message: string, public status = 502, public code = "CONNECTOR_ERROR") {
    super(message);
  }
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
