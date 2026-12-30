import { indexList } from "@/lib/index-store";
import { failure, success } from "@/lib/api";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const query=new URL(request.url).searchParams;
    const week=query.get("week"), status=query.get("status");
    return success((await indexList()).filter(i=>(!week||i.week===week)&&(!status||i.status===status)));
  } catch (error) {return failure(error);}
}
