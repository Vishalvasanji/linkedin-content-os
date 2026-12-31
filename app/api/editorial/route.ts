import {failure,readJson,requiredString,success} from "@/lib/api";
import {ConnectorError} from "@/lib/connector";
import {indexRead} from "@/lib/index-store";
import {applyCorrections,assist,basicProof,mediaReceipt} from "@/lib/editorial";

export const dynamic="force-dynamic";
export const maxDuration=60;
export async function POST(request:Request) {
  try {
    if(request.headers.get("origin")!==new URL(request.url).origin)
      throw new ConnectorError("Open the review desk first.",403,"INVALID_ORIGIN");
    if(Number(request.headers.get("content-length"))>32000)
      throw new ConnectorError("Shorten the request.",413,"INVALID_FORM");
    const body=await readJson(request);
    if(body.action==="proof"){
      const original=requiredString(body,"text",3000);
      const clean=basicProof(original);
      const result=await assist(request,"proof",{caption:clean});
      const reviewed=applyCorrections(clean,result?.changes);
      const text=reviewed??clean;
      return success({text:text.length<=3000?text:original,basic:reviewed===null});
    }
    if(body.action!=="design"&&body.action!=="approveGraphic")
      throw new ConnectorError("Unknown review step.",400,"INVALID_FORM");
    const id=requiredString(body,"fileId",256);
    const item=await indexRead(id);
    if(item.status!=="Approved"||!item.finalPost.trim()||item.finalPost!==body.text||item.updatedAt!==body.version)
      throw new ConnectorError("Approval changed. Refresh this post.",409,"STALE_DRAFT");
    if(body.action==="approveGraphic"){
      const digest=requiredString(body,"sha256",64);
      if(!/^[a-f0-9]{64}$/.test(digest))throw new ConnectorError("Check the image first.",400,"IMAGE_FORMAT");
      return success({receipt:mediaReceipt(item,digest)});
    }
    const comments=typeof body.comments==="string"?body.comments.trim().slice(0,600):"";
    const previous=typeof body.previous==="string"?body.previous.slice(0,700):"";
    const design=await assist(request,"design",{caption:item.finalPost,comments,previous});
    return success({design});
  }catch(err){return failure(err);}
}
