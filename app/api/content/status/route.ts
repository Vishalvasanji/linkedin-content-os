import {indexList} from "@/lib/index-store";
import {failure,success} from "@/lib/api";
export const dynamic="force-dynamic";
export async function GET() {
  try {
    const list=await indexList();
    return success({healthy:true,lastSync:new Date().toISOString(),message:"Content Index connected",counts:{workingAssets:list.length}});
  } catch(error) {return failure(error);}
}
