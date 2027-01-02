// Used only on the authenticated deployment. Keep copy, images and digests out of URLs.
async function sharedGraphic(post,action='read',next=null,prior=''){
 const form=new FormData();
 for(const [k,v] of Object.entries({action,fileId:post.fileId,version:post.updatedAt,text:post.finalPost,prior}))form.set(k,v);
 if(next){form.set('graphic',next.blob,'graphic.png');form.set('alt',next.alt)}
 const r=await fetch('/api/graphic',{method:'POST',headers:{'X-Review-Action':'graphic'},cache:'no-store',body:form});
 if(r.ok&&r.headers.get('content-type')==='image/png'){
  const blob=await r.blob(),digest=await Studio.digest(blob);
  if(digest!==r.headers.get('x-graphic-digest'))throw Error('Image verification failed. Refresh the post.');
  const bitmap=await createImageBitmap(blob);bitmap.close();
  return {blob,digest,revision:Number(r.headers.get('x-graphic-revision')),receipt:r.headers.get('x-graphic-approval')||'',alt:decodeURIComponent(r.headers.get('x-graphic-alt')||'')};
 }
 const data=await r.json().catch(()=>null);
 if(!data?.success||!r.ok)throw Error(data?.error||'Refresh to reconnect to the review app.');
 if(action==='revision')return data.data.revision;
 if(action==='check')return data.data.digest;
 if(action==='read'&&data.data.digest==='')return null;
 throw Error('Could not verify the current graphic.');
}

function announceGraphic(){
 try{const channel=new BroadcastChannel('post-review-graphics');channel.postMessage('refresh');channel.close()}catch{}
}
