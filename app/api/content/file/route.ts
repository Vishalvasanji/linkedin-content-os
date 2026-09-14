import { callConnector, normalizeItem } from "@/lib/connector";
import { ConnectorError } from "@/lib/connector";
import { failure, success } from "@/lib/api";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) throw new ConnectorError("id is required.", 400, "INVALID_REQUEST");
    const item = normalizeItem(await callConnector("file", { params: { id, fileId: id } }));
    if (!item) throw new ConnectorError("The Drive file response was incomplete.", 502, "MALFORMED_RESPONSE");
    return success(item);
  } catch (error) { return failure(error); }
}
