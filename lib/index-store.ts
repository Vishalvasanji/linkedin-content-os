import { ConnectorError } from "./connector";
import type { ContentItem } from "./types";

type SheetAction = "list" | "read" | "create" | "edit" | "approve" | "reject";
type SheetInput = {id?:string; version?:string; text?:string};
export async function callIndex(action:SheetAction, input:SheetInput={}) {
  const url = process.env.CONTENT_INDEX_URL;
  const secret = process.env.CONTENT_INDEX_SECRET;
  if (!url || !secret) throw new ConnectorError("The private Google Sheet connection is not configured.",503,"NOT_CONFIGURED");
  const unavailable = new ConnectorError("Content Index unavailable. Refresh before continuing.",503,"INDEX_UNAVAILABLE");
  let result;
  try {
    // Body only. Apps Script redirects the response to a one-time download URL.
    const response = await fetch(url,{method:"POST",cache:"no-store",redirect:"follow",
      headers:{"Content-Type":"text/plain;charset=utf-8"},signal:AbortSignal.timeout(25000),
      body:JSON.stringify({...input,action,secret})});
    if(!response.ok) throw unavailable;
    result=await response.json();
  } catch { throw unavailable; }
  if(result?.error==="MISSING") throw new ConnectorError("Post removed from the Content Index.",404,"NOT_FOUND");
  if(result?.error==="CONFLICT") throw new ConnectorError("The sheet changed. Refresh before continuing.",409,"CONFLICT");
  if(result?.error==="DUPLICATE") throw new ConnectorError("Resolve duplicate Content IDs in the sheet first.",409,"DUPLICATE_ID");
  if(result?.error==="SCHEMA") throw new ConnectorError("Check the Content Index and Draft History headers.",503,"SCHEMA");
  if(result?.source!=="Content Index") throw unavailable;
  return result.data;
}

export function indexItem(raw:unknown):ContentItem {
  const row = raw as ContentItem;
  if (!row || typeof row.id!=="string" || !row.id.trim() || row.id!==row.fileId ||
      typeof row.finalPost!=="string" || !["Ready for Review","Approved","Rejected"].includes(row.status) ||
      typeof row.updatedAt!=="string" || !row.updatedAt || typeof row.title!=="string")
    throw new ConnectorError("Invalid Content Index record.",502,"INVALID_ROW");
  const reviewPackageUrl = /^https:\/\/(?:docs|drive)\.google\.com\//i.test(row.reviewPackageUrl) ? row.reviewPackageUrl : "";
  const d=new Date(row.plannedDate+"T12:00:00Z");
  const valid=!isNaN(d.valueOf());
  const day=valid ? ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][d.getUTCDay()] as ContentItem["day"] : row.day;
  let week=row.week;
  if(valid && !week) {
    d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));
    const y=d.getUTCFullYear();
    const n=Math.ceil(((d.getTime()-Date.UTC(y,0,1))/86400000+1)/7);
    week=y+"-W"+String(n).padStart(2,"0");
  }
  // The entire Final Post cell is copy, even if a paragraph resembles a heading.
  return {...row,day,week,reviewPackageUrl};
}
export async function indexList() {
  const data=await callIndex("list");
  if(!Array.isArray(data)) throw new ConnectorError("Invalid Content Index response.",502,"INVALID_LIST");
  const items=data.map(indexItem);
  if(new Set(items.map(i=>i.id)).size!==items.length) throw new ConnectorError("Duplicate Content IDs.",409,"DUPLICATE_ID");
  return items.sort((a,b)=>String(b.plannedDate).localeCompare(String(a.plannedDate)));
}
export async function indexRead(id:string) {
  const post=indexItem(await callIndex("read",{id}));
  if(post.id!==id) throw new ConnectorError("Wrong Content Index row.",409,"CONFLICT");
  return post;
}
