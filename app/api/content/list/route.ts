import { callConnector, normalizeItem, normalizeList } from "@/lib/connector";
import { failure, success } from "@/lib/api";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const week = url.searchParams.get("week") ?? undefined;
    const status = url.searchParams.get("status") ?? undefined;
    let items = normalizeList(await callConnector("list", { params: { week, status } }));
    items = items.filter((item) => (!week || item.week === week) && (!status || item.status === status));
    if (week) {
      items = await Promise.all(items.map(async (item) => {
        if (item.finalPost && item.updatedAt !== new Date(0).toISOString()) return item;
        try { return normalizeItem(await callConnector("file", { params: { id: item.fileId, fileId: item.fileId } })) ?? item; }
        catch { return item; }
      }));
    }
    return success(items);
  } catch (error) { return failure(error); }
}
