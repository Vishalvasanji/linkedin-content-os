import { callConnector, unwrapPayload } from "@/lib/connector";
import { failure, success } from "@/lib/api";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const since = new URL(request.url).searchParams.get("since") ?? new Date(0).toISOString();
    return success(unwrapPayload(await callConnector("changes", { params: { since } })));
  } catch (error) { return failure(error); }
}
