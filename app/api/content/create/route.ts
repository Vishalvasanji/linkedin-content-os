import { mutate } from "@/lib/mutation";
import { failure } from "@/lib/api";
export async function POST(request: Request) {
  try {return await mutate(request,"createPost");} catch(error) {return failure(error);}
}
