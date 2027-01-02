import {failure,success} from "@/lib/api";
import {ConnectorError} from "@/lib/connector";
import {indexRead} from "@/lib/index-store";
import {mediaReceipt} from "@/lib/editorial";
import {currentArt,saveArt,latestRevision} from "@/lib/graphic-store";

export const dynamic="force-dynamic";
export const maxDuration=60;

export async function POST(request:Request){
  try{
    if(request.headers.get("origin")!==new URL(request.url).origin||
       request.headers.get("x-review-action")!=="graphic")
      throw new ConnectorError("Use the private review app.",403,"INVALID_ORIGIN");
    if(!request.headers.get("content-type")?.startsWith("multipart/form-data")||
       Number(request.headers.get("content-length"))>4200000)
      throw new ConnectorError("Use the graphic review form.",400,"INVALID_FORM");
    const form=await request.formData();
    const id=form.get("fileId"),ver=form.get("version"),text=form.get("text"),action=form.get("action");
    if(typeof id!=="string"||!id||id.length>256||typeof text!=="string"||!text.trim()||text.length>6000||
       typeof ver!=="string"||!ver||ver.startsWith("1970"))
      throw new ConnectorError("Check the post version.",400,"INVALID_FORM");
    const item=await indexRead(id);
    if(item.status!=="Approved"||item.updatedAt!==ver||item.finalPost!==text.replace(/\r\n?/g,"\n"))
      throw new ConnectorError("Copy changed. Refresh and check approval.",409,"STALE_DRAFT");
    if(action==="revision")return success({revision:await latestRevision(item)});
    let art;
    if(action==="read"||action==="check"){
      art=await currentArt(item);
    }else{
      const graphic=form.get("graphic"),alt=form.get("alt"),prior=form.get("prior");
      if(!(graphic instanceof File)||graphic.type!=="image/png"||graphic.size>4000000||
         typeof alt!=="string"||!alt.trim()||alt.length>1000||typeof prior!=="string"||
         !(action==="first"&&prior===""||action==="replace"&&/^[a-f0-9]{64}$/.test(prior)))
        throw new ConnectorError("Check the graphic and previous version.",400,"INVALID_FORM");
      art=await saveArt(item,Buffer.from(await graphic.arrayBuffer()),alt.trim(),prior);
    }
    if(!art||action==="check")return success({digest:art?.digest??""});
    return new Response(new Uint8Array(art.bytes),{headers:{"Content-Type":"image/png","Cache-Control":"private, no-store",
      "X-Graphic-Revision":String(art.revision),
      "X-Graphic-Approval":art.approved?mediaReceipt(item,art.digest):"",
      "X-Graphic-Digest":art.digest,"X-Graphic-Alt":encodeURIComponent(art.alt),"X-Robots-Tag":"noindex, nofollow"}});
  }catch(e){return failure(e)}
}

// Read-only storage readiness. No credentials, post identifiers or file URLs.
export async function GET(){
  try{
    const {get}=await import("@vercel/blob");
    const probe=await get("review/readiness.json",{access:"private",useCache:false});
    await probe?.stream?.cancel();
    return success({ready:true});
  }catch{return success({ready:false})}
}
