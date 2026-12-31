import {get,put} from "@vercel/blob";
import {createHash} from "node:crypto";
import {ConnectorError} from "./connector";
import type {ContentItem} from "./types";

const hash=(input:string|Buffer)=>createHash("sha256").update(input).digest("hex");
function pathFor(i:ContentItem){
  return "review/"+hash(JSON.stringify([i.fileId,i.updatedAt,i.finalPost]))+".json";
}
const unavailable=()=>new ConnectorError("Shared graphic unavailable. Refresh to try again.",503,"STORAGE_UNAVAILABLE");
const conflict=()=>new ConnectorError("The graphic changed. Refresh and review the latest image.",409,"MEDIA_REQUIRED");
type Art={digest:string;alt:string;bytes:Buffer;etag:string};

export async function currentArt(i:ContentItem):Promise<Art|null>{
  try{
    const r=await get(pathFor(i),{access:"private",useCache:false});
    if(!r)return null;
    if(r.statusCode!==200||!r.blob.etag||r.blob.size>5500000)throw unavailable();
    const v=await new Response(r.stream).json();
    const bytes=Buffer.from(v.png,"base64");
    if(!bytes.length||hash(bytes)!==v.digest||typeof v.alt!=="string")throw unavailable();
    return {digest:v.digest,alt:v.alt,bytes,etag:r.blob.etag};
  }catch{throw unavailable()}
}

export async function requireCurrent(i:ContentItem,digest:string){
  if((await currentArt(i))?.digest!==digest)throw conflict();
}

// Never replace a concurrent first render or a newer chat revision.
export async function saveArt(i:ContentItem,bytes:Buffer,alt:string,expected:string){
  if(bytes.length<45||bytes.length>4000000||bytes.subarray(0,16).toString("hex")!=="89504e470d0a1a0a0000000d49484452"||
      bytes.readUInt32BE(16)!==1080||bytes.readUInt32BE(20)!==1350||
      bytes.subarray(-12).toString("hex")!=="0000000049454e44ae426082")
    throw new ConnectorError("Use a 1080 × 1350 PNG up to 4 MB.",400,"IMAGE_FORMAT");
  const digest=hash(bytes);
  const prior=await currentArt(i);
  if(prior?.digest===digest||(!expected&&prior))return prior;
  if((prior?.digest??"")!==expected)throw conflict();
  const data=JSON.stringify({digest,alt,png:bytes.toString("base64")});
  try{
    await put(pathFor(i),data,{access:"private",contentType:"application/json",addRandomSuffix:false,
      ...(prior?{allowOverwrite:true,ifMatch:prior.etag}:{allowOverwrite:false})});
  }catch{
    const winner=await currentArt(i);
    if(winner&&(winner.digest===digest||!expected))return winner;
    if(winner&&winner.digest!==expected)throw conflict();
    throw unavailable();
  }
  const saved=await currentArt(i);
  if(saved?.digest!==digest)throw conflict();
  return saved;
}
