import { callConnector, normalizeItem, normalizeList, ConnectorError } from "@/lib/connector";
import { failure, success } from "@/lib/api";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const week = url.searchParams.get("week") ?? undefined;
    const status = url.searchParams.get("status") ?? undefined;
    let items = normalizeList(await callConnector("list", { params: { folder: "workingAssets", week, status } }));
    items = await Promise.all(items.map(async (item) => {
      if (item.finalPost && item.status !== "Not Started" && item.updatedAt !== new Date(0).toISOString()) return item;
      const canonical = normalizeItem(await callConnector("file", { params: { id: item.fileId, fileId: item.fileId } }));
      if (!canonical) throw new ConnectorError("A Drive review package returned malformed content.", 502, "MALFORMED_RESPONSE");
      return canonical;
    }));
    items = items.filter((item) => (!week || item.week === week) && (!status || item.status === status));
    return success(items);
  } catch (error) { return failure(error); }
}
