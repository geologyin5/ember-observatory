"use strict";
(async()=>{
 const $=id=>document.getElementById(id), get=async p=>{const r=await fetch(p);if(!r.ok)throw Error(p);return r.json()};
 const color={recovered:"#68dfb1",missed:"#ffad78",measured:"#9dcaff"};
 const el=(tag,str)=>{const e=document.createElement(tag);if(str!==undefined)e.textContent=str;return e};
 try{
 const [bench,cat,evo]=await Promise.all(["data/benchmark-cases.json","data/cases.json","data/evolution.json"].map(get));
 const errors=[];
 const archive=(await Promise.all(cat.cases.map(async c=>{try{
 const d=await get("data/"+c.path);
 if(d.id!==c.id||d.width!==1024||d.height!==1024)throw Error("Incompatible image plane");
 const valid=p=>Number.isInteger(p.frame)&&p.frame>=0&&p.frame<d.frames.length&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<d.width&&p.y>=0&&p.y<d.height;
 const refs=(d.reference||[]).filter(valid).sort((a,b)=>a.frame-b.frame);
 if(!refs.length)throw Error("No reference positions");
 const measured=new Map((d.measured||[]).filter(valid).map(p=>[p.frame,p]));
 return {c,d,refs,measured};
 }catch(e){errors.push(c.id);return null}}))).filter(Boolean);
 const known=new Map(bench.records.map(r=>[r.id,r]));
 const usable=archive.filter(a=>known.has(a.c.id));
 const outcome=(record,arm)=>{
 if(arm==="broad")return record.baseline;
 const base=!!record.stages.profile;
 const a=evo.arms.find(x=>x.id===arm);
 return (a?(base&&!a.losses.includes(record.id))||a.gains.includes(record.id):base)?"recovered":"missed";
 };
 const controls=["atlas-arm","atlas-filter","atlas-case","atlas-zoom","atlas-measure"];
 let visible=[],exportRows=[];
 const canvas=$("atlas-map"),ctx=canvas.getContext("2d"),size=760,pad=60,plot=size-pad*2;
 function render(){
 const arm=$("atlas-arm").value,filter=$("atlas-filter").value;
 const recovered=bench.records.filter(r=>outcome(r,arm)==="recovered").length;
 const filtered=bench.records.filter(r=>filter==="all"||outcome(r,arm)===filter);
 const ids=new Set(filtered.map(r=>r.id)),available=usable.filter(a=>ids.has(a.c.id));
 const focus=$("atlas-case"),selected=focus.value;
 focus.replaceChildren(new Option("All available trajectories","all"),...available.map(a=>new Option(a.c.id.toUpperCase(),a.c.id)));
 focus.value=available.some(a=>a.c.id===selected)?selected:"all";
 visible=available.filter(a=>focus.value==="all"||a.c.id===focus.value);
 $("atlas-total").textContent=recovered+" / "+bench.records.length;
 $("atlas-coverage").textContent=available.length+" / "+filtered.length;
 $("atlas-points").textContent=visible.reduce((s,a)=>s+a.refs.length,0);
 $("atlas-message").textContent=filtered.length+" benchmark records match; "+(filtered.length-available.length)+" have no compatible published coordinates. "+visible.length+" mapped case(s) in view."+(errors.length?" Could not plot: "+errors.join(", ")+".":"");
 const points=visible.flatMap(a=>a.refs.concat($("atlas-measure").checked?[...a.measured.values()]:[]));
 let x0=0,y0=0,span=1024;
 if($("atlas-zoom").value==="fit"&&points.length){
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 span=Math.min(1024,Math.max(64,(Math.max(maxX-minX,maxY-minY)+48)));
 x0=Math.max(0,Math.min(1024-span,(minX+maxX-span)/2));y0=Math.max(0,Math.min(1024-span,(minY+maxY-span)/2));
 }
 const X=x=>pad+(x-x0)/span*plot,Y=y=>pad+(y-y0)/span*plot;
 ctx.fillStyle="#090e16";ctx.fillRect(0,0,size,size);ctx.font="16px system-ui";ctx.lineWidth=1;
 for(let i=0;i<=4;i++){
 const n=pad+i*plot/4;ctx.strokeStyle="#263443";ctx.beginPath();ctx.moveTo(n,pad);ctx.lineTo(n,size-pad);ctx.moveTo(pad,n);ctx.lineTo(size-pad,n);ctx.stroke();
 ctx.fillStyle="#aab5c3";ctx.textAlign="center";ctx.fillText(Math.round(x0+i*span/4),n,size-pad+24);ctx.textAlign="right";ctx.fillText(Math.round(y0+i*span/4),pad-9,n+5);
 }
 ctx.textAlign="center";ctx.fillText("X (pixels)",size/2,size-9);ctx.save();ctx.translate(15,size/2);ctx.rotate(-Math.PI/2);ctx.fillText("Y (pixels)",0,0);ctx.restore();
 ctx.save();ctx.beginPath();ctx.rect(pad-1,pad-1,plot+2,plot+2);ctx.clip();
 for(const a of visible){
 const c=color[outcome(known.get(a.c.id),arm)];ctx.strokeStyle=c;ctx.fillStyle=c;ctx.lineWidth=3;ctx.beginPath();
 a.refs.forEach((p,i)=>i?ctx.lineTo(X(p.x),Y(p.y)):ctx.moveTo(X(p.x),Y(p.y)));ctx.stroke();
 for(const p of a.refs){ctx.beginPath();ctx.arc(X(p.x),Y(p.y),2.8,0,Math.PI*2);ctx.fill()}
 const first=a.refs[0],last=a.refs.at(-1);ctx.fillRect(X(first.x)-5,Y(first.y)-5,10,10);ctx.beginPath();ctx.arc(X(last.x),Y(last.y),6,0,Math.PI*2);ctx.fill();
 if($("atlas-measure").checked){ctx.strokeStyle=color.measured;ctx.lineWidth=2;for(const m of a.measured.values()){ctx.beginPath();ctx.arc(X(m.x),Y(m.y),5,0,Math.PI*2);ctx.stroke()}}
 }
 ctx.restore();
 for(const a of visible){let last=a.refs.at(-1);ctx.font="bold 15px system-ui";ctx.fillStyle=color[outcome(known.get(a.c.id),arm)];ctx.textAlign=X(last.x)>size/2?"right":"left";ctx.fillText(a.c.id.toUpperCase(),Math.min(size-pad-6,Math.max(pad+6,X(last.x)+(X(last.x)>size/2?-9:9))),Math.max(pad+15,Math.min(size-pad-8,Y(last.y)-10)))}
 if(!visible.length){ctx.textAlign="center";ctx.fillStyle="#aab5c3";ctx.fillText("No mapped trajectories for this selection",size/2,size/2)}
 const list=$("atlas-list");list.replaceChildren();
 for(const a of available){
 const b=el("button",a.c.id.toUpperCase()+" · "+(outcome(known.get(a.c.id),arm)==="recovered"?"Recovered":"Not recovered"));
 b.type="button";b.style.borderLeft="4px solid "+color[outcome(known.get(a.c.id),arm)];b.setAttribute("aria-pressed",String(focus.value===a.c.id));b.onclick=()=>{focus.value=a.c.id;render()};list.append(b);
 }
 const detail=$("atlas-detail");detail.replaceChildren();
 const a=visible.length===1?visible[0]:null;
 if(a){
 const refByFrame=new Map(a.refs.map(p=>[p.frame,p])),offsets=[...a.measured.values()].filter(p=>refByFrame.has(p.frame)).map(m=>{const p=refByFrame.get(m.frame);return Math.hypot(m.x-p.x,m.y-p.y)});
 const image=el("img");image.src="data/"+a.c.path.replace(/[^/]+$/,"")+a.d.frames[0].layers.raw;image.alt="First archived SOHO/LASCO exposure for "+a.c.id;image.loading="lazy";image.className="atlas-preview";
 const link=el("a","Inspect original exposures in Investigation Lab →");link.href="laboratory.html?case="+encodeURIComponent(a.c.id);
 detail.append(el("h3",a.c.id.toUpperCase()+" · "+a.c.date),image,el("p",a.refs.length+" labelled positions; "+offsets.length+" matched archived measurements."),el("p",offsets.length?"Mean position offset: "+(offsets.reduce((s,x)=>s+x,0)/offsets.length).toFixed(2)+" px. Maximum: "+Math.max(...offsets).toFixed(2)+" px.":"No matching detector measurements in this export."),el("small","Measurement source: "+a.d.version+". The selected endpoint changes outcome labels, not archived positions."),el("p"),link);
 }else detail.append(el("p",available.length?"Select a case to isolate its trajectory, view an observation and inspect measurement offsets.":"No compatible published paths in this subset."));
 const body=$("atlas-rows");body.replaceChildren();exportRows=[];
 const fmt=v=>Number.isFinite(v)?v.toFixed(3):"";
 for(const a of visible)for(const p of a.refs){
 const m=a.measured.get(p.frame),err=m?Math.hypot(p.x-m.x,p.y-m.y):null,utc=a.d.frames[p.frame].utc;
 const vals=[a.c.id.toUpperCase(),p.frame+1,fmt(p.x),fmt(p.y),fmt(m?.x),fmt(m?.y),fmt(err)];
 const tr=body.insertRow();vals.forEach(v=>tr.insertCell().textContent=v);
 exportRows.push([a.c.id,arm,outcome(known.get(a.c.id),arm),p.frame,utc,fmt(p.x),fmt(p.y),fmt(m?.x),fmt(m?.y),fmt(err),a.d.version]);
 }
 $("atlas-export").disabled=!exportRows.length;
 }
 for(const id of controls)$(id).addEventListener("change",render);
 $("atlas-export").addEventListener("click",()=>{const q=v=>'"'+String(v??"").replaceAll('"','""')+'"';const csv=[["case","outcome_endpoint","outcome","frame_zero_based","utc","reference_x_px","reference_y_px","archived_measured_x_px","archived_measured_y_px","offset_px","measurement_version"],...exportRows].map(r=>r.map(q).join(",")).join("\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=el("a");a.href=url;a.download="ember-recovery-atlas.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
 render();
 }catch(e){$("atlas-message").textContent="Atlas data could not be loaded. Refresh to retry.";console.error(e)}
})();