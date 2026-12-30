import {indexList} from "@/lib/index-store";
import {failure,success} from "@/lib/api";
export const dynamic="force-dynamic";
export async function GET() {
  try { return success({replace:true,items:await indexList()}); }
  catch(error) {return failure(error);}
}
