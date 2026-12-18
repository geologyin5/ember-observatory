"use strict";
(()=>{
const $=id=>document.getElementById(id), fields=["st-x1","st-y1","st-x2","st-y2"], clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let data=null,base="",revision=0,previewRevision=0,frame=0,preview=null,selectionNext=0,result=null;
const plot=$("st-plot"),pctx=plot.getContext("2d"),pc=$("st-preview"),ctx=pc.getContext("2d"),LEFT=120,RIGHT=24,TOP=45,BOTTOM=64;
const fmt=v=>Number.isFinite(v)?v.toFixed(2):"—";
function geometry(a,b,width){
 const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
 if(length<1)throw Error("Choose two distinct endpoints.");
 const n=Math.ceil(length)+1,half=(width-1)/2,points=[];
 for(let j=0;j<n;j++){const t=j/(n-1),x=a.x+t*dx,y=a.y+t*dy,pixels=[];for(let k=-half;k<=half;k++)pixels.push([Math.round(x-k*dy/length),Math.round(y+k*dx/length)]);points.push({x,y,distance:t*length,pixels})}
 return {length,points};
}
function sample(im,w,h,g){return g.points.map(p=>{let sum=0,count=0;for(const [x,y] of p.pixels){if(x<0||y<0||x>=w||y>=h)continue;const i=4*(y*w+x);if(!im[i+3])continue;sum+=.2126*im[i]+.7152*im[i+1]+.0722*im[i+2];count++}return count?sum/count:null})}
function med(xs){const sorted=xs.filter(Number.isFinite).sort((a,b)=>a-b),n=sorted.length;return n?((sorted[(n-1)>>1]+sorted[n>>1])/2):null}
function endpoints(){if(!data)return null;const v=fields.map(id=>$(id).value.trim()===""?NaN:Number($(id).value)); if(v.some((n,i)=>!Number.isInteger(n)||n<0||n>=(i%2?data.height:data.width)))return null;return [{x:v[0],y:v[1]},{x:v[2],y:v[3]}]}
function setEndpoints(a,b){[a.x,a.y,b.x,b.y].forEach((v,i)=>$(fields[i]).value=v);selectionNext=0;invalidate();drawPreview()}
function blank(msg){pctx.fillStyle="#090c12";pctx.fillRect(0,0,plot.width,plot.height);pctx.fillStyle="#aab5c3";pctx.font="18px system-ui";pctx.textAlign="center";pctx.fillText(msg,plot.width/2,plot.height/2);pctx.textAlign="left"}
function invalidate(){revision++;result=null;for(const id of ["st-csv","st-png","st-open"])$(id).disabled=true;$("st-status").textContent="Transect changed. Generate the diagram to sample the current settings."; $("st-metrics").replaceChildren();blank("Generate a transect to view space-time data")}
function drawPreview(){
 ctx.fillStyle="#090c12";ctx.fillRect(0,0,pc.width,pc.height);
 if(!data)return;
 if(preview){ctx.imageSmoothingEnabled=false;ctx.drawImage(preview,0,0,pc.width,pc.height)}
 const ends=endpoints();if(!ends){$("st-selection").textContent="Enter valid integer pixel coordinates within the image.";return}
 const [a,b]=ends, X=x=>(x+.5)*pc.width/data.width,Y=y=>(y+.5)*pc.height/data.height;
 ctx.strokeStyle="#66d6ff";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(X(a.x),Y(a.y));ctx.lineTo(X(b.x),Y(b.y));ctx.stroke();
 for(const [j,p] of ends.entries()){ctx.fillStyle=j?"#ffae6a":"#66d6ff";ctx.beginPath();ctx.arc(X(p.x),Y(p.y),5,0,2*Math.PI);ctx.fill();ctx.font="bold 15px system-ui";ctx.fillText(j?"B":"A",clamp(X(p.x)+7,2,pc.width-16),clamp(Y(p.y)-7,15,pc.height-2))}
 $("st-selection").textContent="Next click: endpoint "+(selectionNext?"B":"A")+" · "+Math.hypot(b.x-a.x,b.y-a.y).toFixed(1)+" px transect.";
}
async function read(url){const img=new Image();img.src=url;await img.decode();return img}
async function showFrame(i){
 if(!data||$("spacetime-panel").hidden)return;
 const token=++previewRevision,d=data;preview=null;drawPreview();$("st-preview-label").textContent="Loading exposure "+(i+1)+"…";
 try{const im=await read(base+d.frames[i].layers.raw);if(token!==previewRevision||d!==data)return;if(im.naturalWidth!==d.width||im.naturalHeight!==d.height)throw Error("Unexpected dimensions");preview=im;drawPreview();$("st-preview-label").textContent="Exposure "+(i+1)+" · "+d.frames[i].utc+" · "+d.width+" × "+d.height+" pixels."}
 catch(e){if(token===previewRevision)$("st-preview-label").textContent="Original preview unavailable."}
}
function setPreset(vertical){if(!data)return;const x=Math.floor(data.width/2),y=Math.floor(data.height/2);setEndpoints(vertical?{x,y:0}:{x:0,y},vertical?{x,y:data.height-1}:{x:data.width-1,y})}
function clear(){revision++;previewRevision++;data=null;result=null;preview=null;for(const id of ["st-csv","st-png","st-open","st-generate"])$(id).disabled=true;ctx.clearRect(0,0,pc.width,pc.height);blank("Select a published case");$("st-status").textContent="Loading observation case…";$("st-metrics").replaceChildren();$("st-preview-label").textContent=""}
function load(d,url,i){data=d;base=url;frame=i;const layers=[...new Set(d.frames.flatMap(f=>Object.keys(f.layers)))];$("st-layer").replaceChildren(...layers.map(k=>new Option(k+" ("+d.frames.filter(f=>f.layers[k]).length+"/"+d.frames.length+")",k)));$("st-layer").value="raw";$("st-inspect").replaceChildren(...d.frames.map((f,j)=>new Option((j+1)+" · "+f.utc.slice(0,19).replace("T"," ")+" UTC",j)));$("st-inspect").value=i;fields.forEach((id,j)=>$(id).max=(j%2?d.height:d.width)-1);$("st-generate").disabled=false;setPreset(false);if(!$("spacetime-panel").hidden){showFrame(i);compute()}}
function toggle(){const on=$("spacetime-mode").checked;$("spacetime-panel").hidden=!on;if(on&&data){showFrame(frame);if(!result)compute()}else{previewRevision++;if(!result){revision++;$("st-status").textContent="Generate the diagram when ready."}}}
function setFrame(i){if(i===frame)return;frame=i;$("st-inspect").value=i;if(!$("spacetime-panel").hidden){showFrame(i);if(result)paint()}}
function metrics(items){$("st-metrics").replaceChildren(...items.map(([k,v])=>{const box=document.createElement("div"),l=document.createElement("small"),s=document.createElement("strong");l.textContent=k;s.textContent=v;box.append(l,s);return box}))}
async function compute(){
 if(!data||$("spacetime-panel").hidden)return;
 const d=data,root=base,ends=endpoints(),layer=$("st-layer").value,width=Number($("st-width").value);
 if(!ends){invalidate();$("st-status").textContent="Enter valid endpoint coordinates.";return}
 let g;try{g=geometry(...ends,width)}catch(e){invalidate();$("st-status").textContent=e.message;return}
 const token=++revision;result=null;for(const id of ["st-png","st-csv","st-open"])$(id).disabled=true;blank("Sampling archived exposures…");$("st-metrics").replaceChildren();
 const rows=[],missing=[],scratch=document.createElement("canvas");scratch.width=d.width;scratch.height=d.height;
 const sc=scratch.getContext("2d",{willReadFrequently:true});
 for(const [i,f] of d.frames.entries()){
 if(token!==revision)return;
 $("st-status").textContent="Sampling exposure "+(i+1)+" of "+d.frames.length+"…";
 try{
 if(!f.layers[layer])throw Error("Layer unavailable");
 const im=await read(root+f.layers[layer]);if(token!==revision)return;
 if(im.naturalWidth!==d.width||im.naturalHeight!==d.height)throw Error("Unexpected dimensions");
 sc.clearRect(0,0,d.width,d.height);sc.drawImage(im,0,0);
 rows.push(sample(sc.getImageData(0,0,d.width,d.height).data,d.width,d.height,g));
 }catch(e){if(token!==revision)return;rows.push(g.points.map(()=>null));missing.push(i)}
 }
 if(token!==revision)return;
 if(missing.length===d.frames.length){blank("No readable exposures for this layer");$("st-status").textContent="No readable exposures. Choose another layer.";return}
 const medians=g.points.map((_,j)=>med(rows.map(r=>r[j])));
 result={d,g,rows,medians,missing,layer,width,ends};paint();
 $("st-status").textContent=d.id.toUpperCase()+" · "+(rows.length-missing.length)+" / "+rows.length+" exposures sampled"+(missing.length?" · unavailable rows: "+missing.map(i=>i+1).join(", "):"");
 $("st-csv").disabled=$("st-png").disabled=$("st-open").disabled=false;
 const total=(Date.parse(d.frames.at(-1).utc)-Date.parse(d.frames[0].utc))/60000;
 metrics([["Transect length",fmt(g.length)+" px"],["Distance samples",g.points.length],["Strip width",width+" px"],["Elapsed sequence",fmt(total)+" min"],["Valid samples",rows.reduce((sum,r)=>sum+r.filter(Number.isFinite).length,0)]]);
}
function valueAt(r,i,j,mode){const v=r.rows[i][j];return Number.isFinite(v)?mode==="median"?v-r.medians[j]:v:null}
function paint(){
 if(!result)return;const r=result,mode=$("st-mode").value,gain=Number($("st-gain").value),w=plot.width-LEFT-RIGHT,h=plot.height-TOP-BOTTOM,n=r.rows.length,m=r.g.points.length;
 const im=document.createElement("canvas");im.width=m;im.height=n;const c=im.getContext("2d"),id=c.createImageData(m,n);
 for(let i=0;i<n;i++)for(let j=0;j<m;j++){const v=valueAt(r,i,j,mode),k=4*(i*m+j);let rgb;
 if(!Number.isFinite(v))rgb=[49,66,83];else if(mode==="median"){const q=clamp(v*gain/127,-1,1);rgb=q>=0?[128+127*q,128+43*q,128-100*q]:[128+100*q,128+20*q,128-127*q]}else{const q=clamp(v*gain,0,255);rgb=[q,q,q]}id.data.set([...rgb,255],k)}
 c.putImageData(id,0,0);pctx.fillStyle="#090c12";pctx.fillRect(0,0,plot.width,plot.height);pctx.imageSmoothingEnabled=false;pctx.drawImage(im,LEFT,TOP,w,h);
 pctx.strokeStyle="#657487";pctx.strokeRect(LEFT,TOP,w,h);pctx.font="15px system-ui";pctx.fillStyle="#d7dde6";
 pctx.textAlign="left";pctx.fillText(r.d.id.toUpperCase()+" · "+r.layer+" · strip "+r.width+" px · "+(mode==="median"?"temporal median residual":"luminance")+" · gain "+gain+"×",LEFT,22);
 for(let t=0;t<=4;t++){const x=LEFT+w*t/4;pctx.textAlign="center";pctx.fillText((r.g.length*t/4).toFixed(0),x,TOP+h+24)}
 pctx.textAlign="center";pctx.fillText("Distance from A to B (pixels)",LEFT+w/2,plot.height-10);
 pctx.textAlign="right";pctx.font="13px system-ui";
 const first=Date.parse(r.d.frames[0].utc);for(let i=0;i<n;i++){const y=TOP+(i+.5)*h/n,dt=(Date.parse(r.d.frames[i].utc)-first)/60000;pctx.fillStyle="#aab5c3";pctx.fillText((i+1)+" · "+dt.toFixed(1)+"m",LEFT-9,y+4);if(i===frame){pctx.strokeStyle="#66d6ff";pctx.lineWidth=2;pctx.strokeRect(LEFT+1,TOP+i*h/n+1,w-2,h/n-2);pctx.lineWidth=1}}
 pctx.textAlign="left";pctx.fillStyle="#aab5c3";pctx.fillText("Exposure / elapsed",5,36);
 $("st-legend").textContent=mode==="median"?"Blue = below temporal median · gray = zero · orange = above median.":"Black = lower luminance · white = higher luminance.";
 $("st-legend").textContent+=" Slate-blue = no valid sample. Gain affects the display only.";
}
function hit(e){if(!result)return null;const b=plot.getBoundingClientRect(),x=(e.clientX-b.left)*plot.width/b.width,y=(e.clientY-b.top)*plot.height/b.height,w=plot.width-LEFT-RIGHT,h=plot.height-TOP-BOTTOM;if(x<LEFT||x>=LEFT+w||y<TOP||y>=TOP+h)return null;return [Math.floor((y-TOP)/h*result.rows.length),Math.floor((x-LEFT)/w*result.g.points.length)]}
function inspect(i,j){const r=result,p=r.g.points[j],v=r.rows[i][j];$("st-hover").textContent="Hovered exposure "+(i+1)+" · "+r.d.frames[i].utc.slice(0,19).replace("T"," ")+" UTC"+" · "+fmt(p.distance)+" px from A · ("+fmt(p.x)+", "+fmt(p.y)+") · luminance "+fmt(v)+( $("st-mode").value==="median"?" · median residual "+fmt(valueAt(r,i,j,"median")):"")}
function go(i){$("real-frame").value=i;$("real-frame").dispatchEvent(new Event("input",{bubbles:true}))}
function download(name,content){const u=URL.createObjectURL(new Blob([content],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
pc.addEventListener("click",e=>{if(!data||!preview)return;const b=pc.getBoundingClientRect(),x=clamp(Math.floor((e.clientX-b.left)/b.width*data.width),0,data.width-1),y=clamp(Math.floor((e.clientY-b.top)/b.height*data.height),0,data.height-1);$(fields[selectionNext*2]).value=x;$(fields[selectionNext*2+1]).value=y;selectionNext=1-selectionNext;invalidate();drawPreview()});
for(const id of fields)$(id).addEventListener("input",()=>{invalidate();drawPreview()});
for(const id of ["st-layer","st-width"])$(id).addEventListener("change",invalidate);
for(const id of ["st-mode","st-gain"])$(id).addEventListener("change",paint);
$("st-horizontal").onclick=()=>setPreset(false);$("st-vertical").onclick=()=>setPreset(true);$("st-generate").onclick=compute;$("spacetime-mode").addEventListener("change",toggle);
plot.addEventListener("pointermove",e=>{const p=hit(e);if(p)inspect(...p)});plot.addEventListener("click",e=>{const p=hit(e);if(p){inspect(...p);go(p[0])}});$("st-open").onclick=()=>go(+$("st-inspect").value);
$("st-png").onclick=()=>{if(!result)return;const a=document.createElement("a");a.href=plot.toDataURL("image/png");a.download=result.d.id+"-"+result.layer+"-spacetime.png";a.click()};
$("st-csv").onclick=()=>{if(!result)return;const r=result,q=v=>'"'+String(v??"").replaceAll('"','""')+'"',lines=[["case","layer","strip_width_px","endpoint_a_x","endpoint_a_y","endpoint_b_x","endpoint_b_y","frame_zero_based","utc","elapsed_min","distance_px","x_px","y_px","luminance","temporal_median","median_subtracted_luminance"].map(q).join(",")];r.rows.forEach((row,i)=>row.forEach((v,j)=>{const p=r.g.points[j],t=(Date.parse(r.d.frames[i].utc)-Date.parse(r.d.frames[0].utc))/60000;lines.push([r.d.id,r.layer,r.width,r.ends[0].x,r.ends[0].y,r.ends[1].x,r.ends[1].y,i,r.d.frames[i].utc,t,p.distance,p.x,p.y,v,r.medians[j],valueAt(r,i,j,"median")].map(q).join(","))}));download(r.d.id+"-"+r.layer+"-spacetime.csv",lines.join("\n"))};
window.emberSpaceTime={clear,load,frame:setFrame};
})();