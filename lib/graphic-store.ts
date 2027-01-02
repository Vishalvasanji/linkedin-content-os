import {get,put,list,del} from "@vercel/blob";
import {createHash} from "node:crypto";
import {ConnectorError} from "./connector";
import type {ContentItem} from "./types";

const hash=(input:string|Buffer)=>createHash("sha256").update(input).digest("hex");
function root(i:ContentItem){
  return "review/"+hash(JSON.stringify([i.fileId,i.updatedAt,i.finalPost]));
}
const unavailable=()=>new ConnectorError("Shared graphic unavailable. Refresh to try again.",503,"STORAGE_UNAVAILABLE");
const conflict=()=>new ConnectorError("The graphic changed. Refresh and review the latest image.",409,"MEDIA_REQUIRED");
type Art={digest:string;alt:string;bytes:Buffer;revision:number;approved:boolean};

// Each caption version has its own sequence. Two concurrent decisions compete
// for the same next slot. Neither can overwrite a newer decision.
async function revisions(i:ContentItem){
  const prefix=root(i)+"/";
  const ids:number[]=[];
  let cursor:string|undefined;
  try{
    do{
      const page=await list({prefix,cursor,limit:1000});
      for(const b of page.blobs){
        const suffix=b.pathname.slice(prefix.length);
        if(!b.pathname.startsWith(prefix)||!/^\d{10}\.json$/.test(suffix))throw unavailable();
        ids.push(Number(suffix.slice(0,10)));
      }
      if(page.hasMore&&(!page.cursor||page.cursor===cursor))throw unavailable();
      cursor=page.hasMore?page.cursor:undefined;
    }while(cursor);
    return ids.sort((a,b)=>b-a);
  }catch{throw unavailable()}
}
function pathFor(i:ContentItem,n:number){
  return root(i)+(n?"/"+String(n).padStart(10,"0"):"")+".json";
}
export async function latestRevision(i:ContentItem){
  return (await revisions(i))[0]??0;
}
export async function currentArt(i:ContentItem):Promise<Art|null>{
  const revision=await latestRevision(i);
  try{
    const r=await get(pathFor(i,revision),{access:"private",useCache:false});
    // A single-file record from the original app is revision zero.
    if(!r&&!revision)return null;
    if(!r||r.statusCode!==200||r.blob.size>5500000)throw unavailable();
    const v=await new Response(r.stream).json();
    const bytes=Buffer.from(v.png,"base64");
    if(!bytes.length||hash(bytes)!==v.digest||typeof v.alt!=="string"||
       (revision&&(v.revision!==revision||typeof v.approved!=="boolean")))throw unavailable();
    return {digest:v.digest,alt:v.alt,bytes,revision,approved:revision>0&&v.approved===true};
  }catch{throw unavailable()}
}

export async function requireCurrent(i:ContentItem,digest:string){
  const art=await currentArt(i);
  if(!art?.approved||art.digest!==digest)throw conflict();
}

async function append(i:ContentItem,prior:Art|null,bytes:Buffer,alt:string,approved:boolean){
  const revision=(prior?.revision??0)+1;
  const digest=hash(bytes);
  const data=JSON.stringify({digest,alt,png:bytes.toString("base64"),revision,approved});
  try{
    await put(pathFor(i,revision),data,{access:"private",contentType:"application/json",
      addRandomSuffix:false,allowOverwrite:false});
  }catch{
    // Resolve a lost response or a competing write from durable state below.
  }
  const saved=await currentArt(i);
  if(!saved||saved.revision<revision)throw unavailable();
  if(!prior)return saved;
  if(saved.revision!==revision||saved.digest!==digest||saved.approved!==approved)throw conflict();
  return saved;
}

export async function approveArt(i:ContentItem,digest:string){
  const shown=await currentArt(i);
  if(!shown||shown.digest!==digest)throw conflict();
  const saved=shown.approved?shown:await append(i,shown,shown.bytes,shown.alt,true);
  // Readback verified the exact approved bytes. Only older records from
  // this caption are eligible. Cleanup failure never undoes an approval.
  const ids=await revisions(i);
  if(ids[0]!==saved.revision)throw conflict();
  const obsolete=[0,...ids.filter(n=>n<saved.revision)].map(n=>pathFor(i,n));
  try{await del(obsolete)}
  catch{console.warn("Prior graphic cleanup deferred")}
  return saved;
}

export async function saveArt(i:ContentItem,bytes:Buffer,alt:string,expected:string){
  if(bytes.length<45||bytes.length>4000000||bytes.subarray(0,16).toString("hex")!=="89504e470d0a1a0a0000000d49484452"||
      bytes.readUInt32BE(16)!==1080||bytes.readUInt32BE(20)!==1350||
      bytes.subarray(-12).toString("hex")!=="0000000049454e44ae426082")
    throw new ConnectorError("Use a 1080 × 1350 PNG up to 4 MB.",400,"IMAGE_FORMAT");
  const digest=hash(bytes);
  const prior=await currentArt(i);
  if(prior?.digest===digest||(!expected&&prior))return prior;
  if((prior?.digest??"")!==expected)throw conflict();
  return append(i,prior,bytes,alt,false);
}
