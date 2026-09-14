import { callConnector, normalizeStatus } from "@/lib/connector";
import { failure, success } from "@/lib/api";

export const dynamic = "force-dynamic";
export async function GET() {
  try { return success(normalizeStatus(await callConnector("status"))); }
  catch (error) { return failure(error); }
}
