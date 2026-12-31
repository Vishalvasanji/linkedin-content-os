// One private artboard per approved version. Never interpret model text as markup.
const Studio=(()=>{
 const themes={
  paper:['#f8f6ef','#182937','#fff','#deddd6','#ac6737','#195caa'],
  navy:['#112638','#fffaf1','#1c374e','#365267','#e8b87e','#88c9ff'],
  white:['#fff','#222724','#f4f5f7','#e3e8ea','#a5622f','#155cab'],
  sage:['#e5ece7','#182d2b','#fdfefb','#c8d7cc','#975627','#285f9a']
 };
 const digest=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
 const key=i=>digest(new Blob([JSON.stringify([i.fileId,i.updatedAt,i.finalPost])]));
 function cache(k,value){
  return new Promise((resolve,reject)=>{
   const req=indexedDB.open('review-art-v1',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('proofs');
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{
    const db=req.result,tx=db.transaction('proofs',value?'readwrite':'readonly'),store=tx.objectStore('proofs');
    const op=value?store.put(value,k):store.get(k);
    tx.oncomplete=()=>{db.close();resolve(op.result)};
    tx.onabort=()=>{db.close();reject(tx.error)};
   };
  });
 }
 function plan(text,model,feedback='',old=null){
  const quotes=Array.from(text.matchAll(/[“"]([^”"\n]{3,80})[”"]/g),m=>m[0]).slice(0,2);
  const clean=(v,max)=>typeof v==='string' && v.trim().length<=max && !/[<>\n\r]/.test(v) &&
   (v.match(/[$£€]?\d[\d,.]*%?/g)||[]).every(n=>text.includes(n))?v.trim():'';
  const parts=text.split(/\n+|(?<=[.!?])\s+(?=[A-Z])/).map(s=>s.trim()).filter(s=>s.length>4 && !/^https?:/.test(s));
  const aiMail=/\bAI\b/i.test(text)&&/\be-?mails?\b/i.test(text);
  const short=parts.find(s=>s.length<=62);
  const title=short || (parts[0]||text).slice(0,57).replace(/\s+\S*$/,'')+'…';
  const lead=parts.find(s=>s!==short&&s.length<=125)||'';
  const choice=(v,list,d)=>list.includes(v)?v:d;
  const f=feedback.toLowerCase();
  const next={headline:clean(model?.headline,62)||old?.headline||(aiMail&&quotes.length===2?'Which reply would you send?':title),
    detail:model?.detail===''?'':clean(model?.detail,125)||old?.detail||lead,
    label:clean(model?.label,25)||old?.label||(aiMail?'AI email test':'')||(/\bAI\b/.test(text)?'AI':''),
    theme:choice(model?.theme,Object.keys(themes),old?.theme||'paper'),
    layout:choice(model?.layout,['statement','headline','comparison'],old?.layout||'headline'),
    size:choice(model?.size,['standard','large'],old?.size||'standard'),
    accent:choice(model?.accent,['ochre','blue','none'],old?.accent||'ochre')};
  if(!old&&!feedback&&quotes.length===2){next.layout='comparison';if(!model?.headline)next.headline=aiMail?'Which reply would you send?':'What changed between these examples?'}
  if(/dark|navy|black background|midnight/.test(f))next.theme='navy';
  else if(/white/.test(f))next.theme='white';
  else if(/sage|green background/.test(f))next.theme='sage';
  else if(/cream|warm|paper|light background/.test(f))next.theme='paper';
  if(/bigger|larger|bolder|increase|enlarge/.test(f))next.size='large';
  if(/smaller|shrink|decrease/.test(f))next.size='standard';
  if(/blue/.test(f))next.accent='blue';
  if(/(?:no|remove|drop|hide) (?:the )?(?:line|accent|underline)/.test(f))next.accent='none';
  if(/(?:remove|no|drop|hide) (?:the )?(?:label|topic)/.test(f))next.label='';
  if(/compar|both quotes|both replies/.test(f))next.layout='comparison';
  if(/sans|bold statement/.test(f))next.layout='statement';
  if(/headline only|less text|minimal/.test(f)||(/serif/.test(f)&&!/sans/.test(f)))next.layout='headline';
  if(/headline only|less text|no (?:body|detail|subtitle)/.test(f))next.detail='';
  const explicit=feedback.match(/(?:title|headline)\s*(?:to|:|=|should (?:be|say))\s*["“]?([^"”\n]{3,62})["”]?$/i);
  if(explicit&&clean(explicit[1],62))next.headline=clean(explicit[1],62);
  if(!model&&feedback&&!/larger|bigger|smaller|white|navy|dark|blue|green|sage|warm|cream|paper|light|title|headline|accent|no |compar|bold|sans|serif|minimal|less text/.test(f)&&old)next.layout=old.layout==='headline'?'statement':'headline';
  if(next.layout==='comparison'&&quotes.length!==2)next.layout='headline';
  if(old&&JSON.stringify(next)===JSON.stringify(old))next.theme=old.theme==='paper'?'navy':'paper';
  return {design:next,quotes};
 }
 async function draw(text,model,feedback,old,custom={}) {
  const {design:d,quotes}=plan(text,model,feedback,old);
  if(custom.layout==='comparison'&&quotes.length!==2)throw Error('Comparison needs two short quotes in the approved copy.');
  for(const k of ['headline','detail','label']){
   if(typeof custom[k]==='string'&&(custom[k].match(/[$£€]?\d[\d,.]*%?/g)||[]).some(n=>!text.includes(n)))throw Error('Use figures from the approved copy.');
  }
  if(Object.keys(custom).length){
   const base=feedback?d:old||d;
   Object.assign(d,base,custom);
   if(!d.headline.trim())throw Error('Add a headline to continue.');
  }
  const c=document.createElement('canvas');c.width=1080;c.height=1350;
  const ctx=c.getContext('2d');if(!ctx)throw Error('Canvas unavailable. Choose a graphic instead.');
  const [bg,ink,card,border,copper,blue]=themes[d.theme], accent=d.accent==='blue'?blue:copper;
  const serif='Georgia, "Times New Roman", "Liberation Serif", serif',sans='Arial, "Liberation Sans", sans-serif';
  function box(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  box(0,0,1080,1350,bg);
  const width=s=>ctx.measureText(s).width;
  function fit(value,w,h,max,min,family,bold=true){
   for(let size=max;size>=min;size-=2){
    const font=(bold?'700 ':'400 ')+size+'px '+family;ctx.font=font;
    const lines=[];let line='';
    for(const word of value.split(/\s+/)){
     const chunk=line?line+' '+word:word;
     if(line&&width(chunk)>w){lines.push(line);line=word}else line=chunk;
    }
    if(line)lines.push(line);
    const dy=Math.round(size*1.14);
    if(lines.length*dy<=h && lines.every(l=>width(l)<=w))return {font,lines,dy,size};
   }
   throw Error('This design needs fewer words. Enter a shorter headline or use a custom image.');
  }
  function paint(spec,x,y,highlight){
   ctx.font=spec.font;ctx.fillStyle=ink;
   spec.lines.forEach((line,i)=>{
    const base=y+spec.size*.86+i*spec.dy;
    ctx.fillStyle=ink;ctx.fillText(line,x,base);
    if(highlight&&line.includes(highlight)&&d.accent!=='none'){
     const pos=line.indexOf(highlight);
     box(x+width(line.slice(0,pos)),base+spec.size*.23,width(highlight),5,accent);
    }
   });
  }
  const label=d.label.toUpperCase();
  if(label){
   if(d.accent!=='none')box(80,115,82,7,accent);
   paint(fit(label,790,55,39,35,sans),d.accent==='none'?80:188,100);
  }
  let alt=d.headline;
  if(d.layout==='comparison'){
   const heading=fit(d.headline,918,340,d.size==='large'?132:112,52,serif);
   paint(heading,80,185+(340-heading.lines.length*heading.dy)/2);
   const words=quotes.map(q=>q.split(/\s+/));
   const diff=words[0].findIndex((v,j)=>v!==words[1][j]);
   const size=Math.min(...quotes.map(q=>fit(q,816,218,d.size==='large'?80:68,38,sans,false).size));
   quotes.forEach((q,i)=>{
    const y=555+364*i;
    box(80,y,920,334,border);box(82,y+2,916,330,card);
    const context=text.slice(0,text.indexOf(q)).trim().split('\n').pop()||'';
    const tag=/\b(?:drafts?|generated|wrote)\b/i.test(context)&&/\bAI\b/i.test(text)?'AI draft':
      /\b(?:want|intended|expected)\b/i.test(context)?'Intended reply':'Example '+(i+1);
    paint(fit(tag.toUpperCase(),820,48,36,36,sans),132,y+40);
    const spec=fit(q,816,218,size,38,sans,false);
    paint(spec,132,y+103+(210-spec.lines.length*spec.dy)/2,words[i][diff]);
    alt+=' '+tag+': '+q;
   });
  }else{
   const heading=fit(d.headline,918,d.detail?660:960,d.size==='large'?176:146,60,d.layout==='statement'?sans:serif);
   const detail=d.detail?fit(d.detail,918,378,59,38,sans,false):null;
   const top=167+(1090-heading.dy*heading.lines.length-(detail?detail.dy*detail.lines.length+102:0))/2;
   paint(heading,80,top);
   if(detail){
    const y=top+heading.dy*heading.lines.length;
    if(d.accent!=='none')box(80,y+48,146,6,accent);
    paint(detail,80,y+102);alt+=' '+d.detail;
   }
  }
  const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
  if(!blob||blob.size>4000000)throw Error('Could not export the graphic. Try again.');
  return {blob,design:d,alt,feedback,digest:await digest(blob)};
 }
 return {key,cache,digest,draw,plan};
})();
