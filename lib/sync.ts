import type { ContentItem } from "./types";

export function mergeItems(current: ContentItem[], incoming: ContentItem[], deletedIds: ReadonlySet<string> = new Set()) {
  const map = new Map(
    current
      .filter((item) => !deletedIds.has(item.id) && !deletedIds.has(item.fileId))
      .map((item) => [item.fileId, item])
  );
  incoming.forEach((item) => map.set(item.fileId, item));
  return Array.from(map.values());
}
