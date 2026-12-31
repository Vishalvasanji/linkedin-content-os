import {beforeEach,expect,it,vi} from "vitest";
import type {ContentItem} from "./types";
import {currentArt,requireCurrent,saveArt} from "./graphic-store";
const fake=vi.hoisted(()=>({get:vi.fn(),put:vi.fn()}));
vi.mock("@vercel/blob",()=>fake);
const copy={fileId:"sample",updatedAt:"v1",finalPost:"Approved text"} as ContentItem;
const png=(fill:number)=>{
 const b=Buffer.alloc(48,fill);
 Buffer.from("89504e470d0a1a0a0000000d49484452","hex").copy(b);
 b.writeUInt32BE(1080,16);b.writeUInt32BE(1350,20);
 Buffer.from("0000000049454e44ae426082","hex").copy(b,b.length-12);
 return b;
};
beforeEach(()=>{
 const db=new Map<string,{data:string,etag:string}>();
 vi.resetAllMocks();
 fake.get.mockImplementation(async key=>{
   const r=db.get(key);
   return r?{statusCode:200,blob:{etag:r.etag,size:r.data.length},stream:new Response(r.data).body}:null;
 });
 fake.put.mockImplementation(async(key,data,opts)=>{
   if(opts.access!=="private"||opts.ifMatch!==db.get(key)?.etag)throw Error("conditional write failed");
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
