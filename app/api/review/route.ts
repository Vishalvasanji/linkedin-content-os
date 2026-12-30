import { callConnector, normalizeList } from "@/lib/connector";
import { failure, success } from "@/lib/api";

export const dynamic = "force-dynamic";

// Load lightweight file metadata first. Resolve full document text on demand.
export async function GET() {
  try {
    const files = normalizeList(await callConnector("list", { params: { folder: "workingAssets" } }));
    return success(files.filter(f => !/short.form video/i.test(f.title) && f.status !== "Needs Recording")
      .map(f => ({ ...f, finalPost: "" })).sort((a,b) => b.plannedDate.localeCompare(a.plannedDate)));
  } catch (error) { return failure(error); }
}
