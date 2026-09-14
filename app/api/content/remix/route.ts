import { failure } from "@/lib/api";
import { mutate } from "@/lib/mutation";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function POST(request: Request) { try { return await mutate(request, "remixPost"); } catch (error) { return failure(error); } }
