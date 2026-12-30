import { createHash } from "node:crypto";
import { callConnector, normalizeItem, normalizeList } from "../lib/connector";
import type { ContentItem } from "../lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const key = (item: ContentItem) => createHash("sha256").update(item.fileId).digest("hex").slice(0, 24);
const escapeHtml = (s: string) => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const allowed = (item: ContentItem) => ["Ready for Review","Approved"].includes(item.status) && !/short.form video/i.test(item.title);
const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
};

function page(body: string, status = 200) {
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>LinkedIn · Post reader</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f4f5f6;color:#172737;font:16px/1.55 system-ui,sans-serif}
main{max-width:690px;margin:auto;padding:30px 18px 64px}header,.row{display:flex;align-items:center;justify-content:space-between;gap:12px}
header{border-bottom:1px solid #d4dcdf;padding-bottom:16px;margin-bottom:30px}header span{color:#496274;font-size:14px}
b{letter-spacing:-.4px}b i{font-style:normal;color:white;background:#1565a1;padding:0 5px;border-radius:4px;margin-right:8px}
h1{font-size:clamp(25px,6vw,34px);line-height:1.15;letter-spacing:-1px;margin:20px 0}h2{font-size:19px;line-height:1.35;margin:12px 0 0}
a{color:#175a89;text-decoration:none;font-weight:600;padding:12px 0}
article,.item{display:block;background:white;border:1px solid #dce3e7;border-radius:16px;margin:14px 0;padding:clamp(18px,4vw,28px);overflow-wrap:anywhere;color:inherit}
.item:hover,.item:focus-visible{border-color:#175a89}.item small,article small{color:#386279;font-weight:600}time{color:#536370;font-size:14px;font-weight:400}
p{margin:8px 0;color:#536370}.copy{white-space:pre-wrap;font-size:17px;margin-top:20px;line-height:1.6;color:#172737}
</style></head><body><main><header><b><i>in</i>LinkedIn</b><span>Read only</span></header>${body}</main></body></html>`,{status,headers});
}

function meta(item: ContentItem) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(item.plannedDate)
    ? new Date(item.plannedDate+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"}) : "";
  return `<div class="row"><small>${escapeHtml(item.status)}</small><time>${date}</time></div>`;
}

async function read(item: ContentItem) {
  const current = normalizeItem(await callConnector("file", { params: { id:item.fileId, fileId:item.fileId }, retry:false }));
  return current && current.fileId === item.fileId && allowed(current) ? current : null;
}

export async function GET(request: Request) {
  try {
    const list = normalizeList(await callConnector("list",{params:{folder:"workingAssets"},retry:false}))
      .filter(i=>allowed(i) || i.status==="Not Started").sort((a,b)=>b.plannedDate.localeCompare(a.plannedDate));
    const selected = new URL(request.url).searchParams.get("post");
    if (selected !== null) {
      const source = list.find(i=>key(i)===selected);
      const item = source && await read(source);
      const back = '<a href="/">← All posts</a>';
      if (!item || !item.finalPost.trim() || item.finalPost.length>3000 ||
          /^(?:status|content id|primary pillar|proposed publication|media concept|agent.?s? notes|final written post|review package|research, fact check|source links|review notes)\s*[:—-]/im.test(item.finalPost))
        return page(back+'<article>Post unavailable for reading.</article>',404);
      return page(back+'<article>'+meta(item)+'<div class="copy">'+escapeHtml(item.finalPost)+'</div></article>');
    }
    const pageNum = Math.max(0,Math.min(Math.ceil(list.length/10)-1,Number(new URL(request.url).searchParams.get("page"))||0));
    const start = Math.floor(pageNum)*10;
    const subset = list.slice(start,start+10);
    const items = await Promise.all(subset.map(i=>allowed(i)?i:read(i)));
    const entries = items.map(i=>{
      if (!i) return "";
      const title = i.title.replace(/^\d{4}-\d\d-\d\d\s*[—–-]\s*/,"").replace(/\s*[—–-]\s*Gate\s*\d.*$/i,"").trim();
      return `<a class="item" href="/?post=${key(i)}">${meta(i)}<h2>${escapeHtml(title||"LinkedIn post")}</h2></a>`;
    }).join("");
    const prev = start>0 ? '<a href="/?page='+(start/10-1)+'">← Newer</a>' : '<span></span>';
    const next = list.length>start+10 ? '<a href="/?page='+(start/10+1)+'">Older →</a>' : '';
    return page('<div class="row"><h1>LinkedIn posts</h1><a href="/">Refresh</a></div>'+
      (entries||'<article><h2>No posts here yet</h2><p>Drive posts will appear here when they’re ready for review or approved. Drafts saved only on a device stay in the original review app.</p></article>')+
      '<div class="row">'+prev+next+'</div>');
  } catch {
    return page('<article><h2>Couldn’t load posts</h2><p>The Drive connection is unavailable.</p><a href="/">Try again</a></article>',503);
  }
}
