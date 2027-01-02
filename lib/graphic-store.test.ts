import {beforeEach,expect,it,vi} from "vitest";
import type {ContentItem} from "./types";
import {currentArt,requireCurrent,saveArt,approveArt} from "./graphic-store";
const fake=vi.hoisted(()=>({get:vi.fn(),put:vi.fn(),list:vi.fn(),del:vi.fn()}));
vi.mock("@vercel/blob",()=>fake);
const copy={fileId:"sample",updatedAt:"v1",finalPost:"Approved text"} as ContentItem;
const png=(fill:number)=>{
 const b=Buffer.alloc(48,fill);
 Buffer.from("89504e470d0a1a0a0000000d49484452","hex").copy(b);
 b.writeUInt32BE(1080,16);b.writeUInt32BE(1350,20);
 Buffer.from("0000000049454e44ae426082","hex").copy(b,b.length-12);
 return b;
};
const db=new Map<string,{data:string,etag:string}>();
beforeEach(()=>{
 db.clear();
 vi.resetAllMocks();
 fake.list.mockImplementation(async({prefix})=>({
   hasMore:false,blobs:[...db.keys()].filter(k=>k.startsWith(prefix)).map(pathname=>({pathname}))
 }));
 fake.del.mockImplementation(async(keys:string[])=>keys.forEach(k=>db.delete(k)));
 fake.get.mockImplementation(async key=>{
   const r=db.get(key);
   return r?{statusCode:200,blob:{etag:r.etag,size:r.data.length},stream:new Response(r.data).body}:null;
 });
 fake.put.mockImplementation(async(key,data,opts)=>{
   if(opts.access!=="private"||opts.allowOverwrite!==false||db.has(key))throw Error("conditional write failed");
   db.set(key,{data,etag:crypto.randomUUID()});
 });
});
it("keeps the first render, switches only the matching version and invalidates old approvals",async()=>{
 const first=await saveArt(copy,png(1),"First","");
 expect((await saveArt(copy,png(2),"Concurrent","")).digest).toBe(first.digest);
 const final=await saveArt(copy,png(3),"Selection",first.digest);
 expect((await currentArt(copy))?.digest).toBe(final.digest);
 await expect(requireCurrent(copy,first.digest)).rejects.toMatchObject({code:"MEDIA_REQUIRED"});
 await expect(saveArt(copy,png(2),"Stale",first.digest)).rejects.toMatchObject({code:"MEDIA_REQUIRED"});
 expect(fake.put).toHaveBeenCalledTimes(2);
 expect(await currentArt({...copy,updatedAt:"v2"})).toBeNull();
 expect(await currentArt({...copy,finalPost:"Revised"})).toBeNull();
});
it("never treats an unavailable store as a missing graphic",async()=>{
 fake.get.mockRejectedValueOnce(Error("offline"));
 await expect(saveArt(copy,png(1),"Test","")).rejects.toMatchObject({code:"STORAGE_UNAVAILABLE"});
 expect(fake.put).not.toHaveBeenCalled();
});

it("restores the approved image, removes old proofs only after approval and protects other posts",async()=>{
 const other={...copy,fileId:"second"};
 const unrelated=await saveArt(other,png(5),"Other","");
 const a=await saveArt(copy,png(1),"A","");
 const b=await saveArt(copy,png(2),"B",a.digest);
 await expect(approveArt(copy,a.digest)).rejects.toMatchObject({code:"MEDIA_REQUIRED"});
 await expect(requireCurrent(copy,b.digest)).rejects.toMatchObject({code:"MEDIA_REQUIRED"});
 expect(db.size).toBe(3);
 await approveArt(copy,b.digest);
 await requireCurrent(copy,b.digest);
 expect(await currentArt(copy)).toMatchObject({approved:true,digest:b.digest,alt:"B"});
 expect(db.size).toBe(2);
 const c=await saveArt(copy,png(3),"C",b.digest);
 expect(c.approved).toBe(false);
 expect(db.size).toBe(3);
 await expect(requireCurrent(copy,b.digest)).rejects.toMatchObject({code:"MEDIA_REQUIRED"});
 await approveArt(copy,c.digest);
 expect((await currentArt(other))?.digest).toBe(unrelated.digest);
 expect(db.size).toBe(2);
});
it("migrates the legacy single proof and keeps it on a failed approval",async()=>{
 const a=await saveArt(copy,png(1),"Original","");
 const [path,value]=[...db.entries()][0];
 const legacy=path.split("/").slice(0,2).join("/")+".json";
 db.clear();db.set(legacy,value);
 expect((await currentArt(copy))?.revision).toBe(0);
 const b=await saveArt(copy,png(2),"New",a.digest);
 fake.put.mockRejectedValueOnce(Error("offline"));
 await expect(approveArt(copy,b.digest)).rejects.toMatchObject({code:"STORAGE_UNAVAILABLE"});
 expect(fake.del).not.toHaveBeenCalled();
 expect(db.has(legacy)).toBe(true);
 await approveArt(copy,b.digest);
 expect(db.has(legacy)).toBe(false);
 expect(db.size).toBe(1);
});
it("never overwrites the winner of two simultaneous revisions",async()=>{
 const a=await saveArt(copy,png(1),"A","");
 const results=await Promise.allSettled([saveArt(copy,png(2),"B",a.digest),saveArt(copy,png(3),"C",a.digest)]);
 expect(results.filter(x=>x.status==="fulfilled").length).toBe(1);
 expect(db.size).toBe(2);
});
it("fails closed when listing is unavailable",async()=>{
 fake.list.mockRejectedValueOnce(Error("offline"));
 await expect(saveArt(copy,png(1),"Test","")).rejects.toMatchObject({code:"STORAGE_UNAVAILABLE"});
 expect(fake.put).not.toHaveBeenCalled();
});
