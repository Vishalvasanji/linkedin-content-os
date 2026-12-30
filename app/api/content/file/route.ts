import { indexRead } from "@/lib/index-store";
import { ConnectorError } from "@/lib/connector";
import { failure, success } from "@/lib/api";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) throw new ConnectorError("id is required.", 400, "INVALID_REQUEST");
    return success(await indexRead(id));
  } catch (error) { return failure(error); }
}
