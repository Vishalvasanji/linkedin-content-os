import {callIndex,indexRead,indexItem} from "./index-store";
import { ConnectorError } from "./connector";
import { readJson, requiredString, success } from "./api";
import type { ContentItem } from "./types";

const DAY_CODES: Record<ContentItem["day"], string> = {
  Monday: "MON",
  Tuesday: "TUE",
  Wednesday: "WED",
  Thursday: "THU",
  Friday: "FRI",
  Saturday: "SAT",
  Sunday: "SUN"
};

export function contentIdFor(item: Pick<ContentItem, "id" | "fileId" | "week" | "day">): string {
  return item.id !== item.fileId ? item.id : `${item.week}-${DAY_CODES[item.day]}`;
}

export async function mutate(request: Request, action: "createPost" | "updatePost" | "approvePost" | "rejectPost") {
  if (request.headers.get("origin") !== new URL(request.url).origin) throw new ConnectorError("Open the review page before editing.", 403, "INVALID_ORIGIN");
  const body = await readJson(request);
  const fileId = requiredString(body, "fileId", 256);
  if (action === "createPost") {
    if (!/^MANUAL-[0-9a-f-]{36}$/.test(fileId)) throw new ConnectorError("Invalid draft ID.",400,"INVALID_REQUEST");
    const text=requiredString(body,"finalPost",3000);
    const created=indexItem(await callIndex("create",{id:fileId,text}));
    if(created.id!==fileId || created.status!=="Ready for Review" || created.finalPost!==text)
      throw new ConnectorError("Could not verify new sheet row.",409,"UNVERIFIED_COPY");
    return success(created,201);
  }
  const expectedUpdatedAt = requiredString(body,"expectedUpdatedAt",256);
  const current = await indexRead(fileId);
  if (current.updatedAt !== expectedUpdatedAt)
    throw new ConnectorError("The sheet changed. Refresh before continuing.",409,"CONFLICT");
  if (current.status !== "Ready for Review")
    throw new ConnectorError("This version is locked. Start a separate revision.",409,"LOCKED_COPY");
  if (action === "approvePost" && (!current.finalPost.trim() || current.finalPost.length>3000 || body.expectedPost!==current.finalPost))
    throw new ConnectorError("Check this draft before approving.",409,"NOT_READY");
  const expectedPost = action==="updatePost" ? requiredString(body,"finalPost",3000) : current.finalPost;
  const op=action==="updatePost"?"edit":action==="approvePost"?"approve":"reject";
  const expectedStatus=op==="edit"?"Ready for Review":op==="approve"?"Approved":"Rejected";
  const saved = indexItem(await callIndex(op,{id:fileId,version:expectedUpdatedAt,text:expectedPost}));
  if(saved.id!==fileId || saved.finalPost!==expectedPost || saved.status!==expectedStatus)
    throw new ConnectorError("Could not verify the saved sheet version. Refresh before continuing.",409,"UNVERIFIED_COPY");
  return success(saved);
}
