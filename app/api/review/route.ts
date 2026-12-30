import { indexList } from "@/lib/index-store";
import { failure, success } from "@/lib/api";

export const dynamic = "force-dynamic";
export async function GET() {
  try { return success((await indexList()).map(item=>({...item,finalPost:""}))); }
  catch(error) { return failure(error); }
}
