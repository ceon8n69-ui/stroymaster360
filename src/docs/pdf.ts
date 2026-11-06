import {PDFDocument,PDFFont,PDFPage,rgb,StandardFonts} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {money,Kop} from '../core/money';
import {fmt} from '../core/units';
import {computeTotals,itemCost,EstimateItem} from '../core/estimate';
import {DPrim,modelPrims,modelBounds,fitScale,SHEETS,DrawingModel,PrimOpts} from '../core/drawing';
import type {Estimate,Project,Profile} from '../data/types';
import {tr} from '../ui/i18n';
export interface FontBytes{regular:ArrayBuffer|Uint8Array;bold:ArrayBuffer|Uint8Array}
let fontLoader:()=>Promise<FontBytes>=async()=>{
  if(import.meta.env?.VITE_SINGLE){const[a,c]=await Promise.all([import('../../public/fonts/Onest_400Regular.ttf?inline'),import('../../public/fonts/Onest_600SemiBold.ttf?inline')]);const dec=(u:string)=>Uint8Array.from(atob(u.split(',')[1]),x=>x.charCodeAt(0));return{regular:dec(a.default),bold:dec(c.default)};}
  const b=import.meta.env?.BASE_URL??'./';
  const[r,s]=await Promise.all([fetch(`${b}fonts/Onest_400Regular.ttf`),fetch(`${b}fonts/Onest_600SemiBold.ttf`)]);
  return{regular:await r.arrayBuffer(),bold:await s.arrayBuffer()};
};
export const setFontLoader=(f:typeof fontLoader)=>{fontLoader=f;};
const INK=rgb(0.16,0.18,0.2),MUT=rgb(0.45,0.47,0.5),ACC=rgb(0.96,0.4,0.06),LINE=rgb(0.87,0.86,0.83),BAND=rgb(0.97,0.96,0.94);
const hex=(h:string)=>{const n=parseInt(h.slice(1),16);return rgb((n>>16&255)/255,(n>>8&255)/255,(n&255)/255);};
interface Ctx{doc:PDFDocument;f:PDFFont;b:PDFFont;page:PDFPage;y:number;W:number;H:number;M:number;pageNo:number;footer:string}
const safe=(f:PDFFont,s:string)=>{ // символов нет в шрифте → заменяем, а не падаем
  const set=new Set(f.getCharacterSet());return[...s].map(c=>(c==='\n'||set.has(c.codePointAt(0)!))?c:(c===' '?' ':'?')).join('');};
export function wrap(f:PDFFont,text:string,size:number,width:number):string[]{
  const out:string[]=[];for(const para of safe(f,text).split('\n')){let cur='';
    for(const word of para.split(/\s+/)){const t=cur?cur+' '+word:word;
      if(f.widthOfTextAtSize(t,size)<=width){cur=t;continue;}
      if(cur) out.push(cur);cur='';let w=word;
      while(f.widthOfTextAtSize(w,size)>width&&w.length>1){let n=w.length;while(n>1&&f.widthOfTextAtSize(w.slice(0,n),size)>width) n--;out.push(w.slice(0,n));w=w.slice(n);}
      cur=w;}
    out.push(cur);}
  return out;
}
function newPage(c:Ctx){c.page=c.doc.addPage([c.W,c.H]);c.y=c.H-c.M;c.pageNo++;}
function ensure(c:Ctx,h:number){if(c.y-h<c.M+18) newPage(c);}
function text(c:Ctx,s:string,x:number,size=10,o:{bold?:boolean;color?:any;right?:boolean;y?:number}={}){const f=o.bold?c.b:c.f;const t=safe(f,s);const xx=o.right?x-f.widthOfTextAtSize(t,size):x;c.page.drawText(t,{x:xx,y:o.y??c.y,size,font:f,color:o.color??INK});}
export interface Column{title:string;w:number;right?:boolean}
export type Row=string[]|{section:string};
function table(c:Ctx,cols:Column[],rows:Row[]){
  const total=cols.reduce((s,x)=>s+x.w,0);const scale=(c.W-2*c.M)/total;const ws=cols.map(x=>x.w*scale);const pad=4,size=9,lh=12;
  const head=()=>{ensure(c,24);const h=wrapHeight();c.page.drawRectangle({x:c.M,y:c.y-h+8,width:c.W-2*c.M,height:h,color:INK});let x=c.M;cols.forEach((k,i)=>{const lines=wrap(c.b,k.title,8,ws[i]-2*pad);lines.forEach((l,n)=>text(c,l,k.right?x+ws[i]-pad:x+pad,8,{bold:true,color:rgb(1,1,1),right:k.right,y:c.y-4-n*10}));x+=ws[i];});c.y-=h;};
  const wrapHeight=()=>Math.max(...cols.map((k,i)=>wrap(c.b,k.title,8,ws[i]-2*pad).length))*10+8;
  head();
  rows.forEach((r,idx)=>{
    if(!Array.isArray(r)){ensure(c,lh+24);const pn=c.pageNo;if(c.pageNo!==pn) head();c.y-=4;text(c,r.section,c.M+pad,9.5,{bold:true,color:ACC});c.y-=lh+1;return;}
    const cells=r.map((v,i)=>wrap(c.f,v,size,ws[i]-2*pad));const h=Math.max(...cells.map(x=>x.length))*lh+5;
    const pn=c.pageNo;ensure(c,h);if(c.pageNo!==pn) head();
    let x=c.M;cells.forEach((lines,i)=>{lines.forEach((l,n)=>text(c,l,cols[i].right?x+ws[i]-pad:x+pad,size,{right:cols[i].right,y:c.y-n*lh}));x+=ws[i];});
    c.page.drawLine({start:{x:c.M,y:c.y-h+9},end:{x:c.W-c.M,y:c.y-h+9},thickness:0.4,color:LINE});c.y-=h;
    void idx;
  });
  c.y-=4;
}
export interface DocData{title:string;number:string;date:string;project:Pick<Project,'name'|'address'|'client'|'phone'>;profile:Profile;intro?:string;blocks:({cols:Column[];rows:Row[];heading?:string})[];summary:{label:string;value:string;strong?:boolean}[];notes?:string;signatures?:boolean;footnote?:string}
export async function buildPdf(d:DocData):Promise<Uint8Array>{
  const doc=await PDFDocument.create();doc.registerFontkit(fontkit);const fb=await fontLoader();
  const f=await doc.embedFont(fb.regular as any,{subset:true}),b=await doc.embedFont(fb.bold as any,{subset:true});
  doc.setTitle(`${d.title} ${d.number}`);doc.setCreator('СТРОЙМАСТЕР 360');doc.setProducer('СТРОЙМАСТЕР 360');
  const c:Ctx={doc,f,b,page:doc.addPage([595.28,841.89]),y:0,W:595.28,H:841.89,M:40,pageNo:1,footer:d.number};c.y=c.H-c.M;
  // шапка
  let lx=c.M;
  if(d.profile.logo){try{const raw=d.profile.logo.split(',')[1];const u=Uint8Array.from(atob(raw),x=>x.charCodeAt(0));const img=d.profile.logo.includes('image/png')?await doc.embedPng(u):await doc.embedJpg(u);const s=Math.min(48/img.height,110/img.width);c.page.drawImage(img,{x:c.M,y:c.y-48+10,width:img.width*s,height:img.height*s});lx=c.M+img.width*s+10;}catch{/* повреждённый логотип не должен ломать документ */}}
  if(d.profile.name) text(c,d.profile.name,lx,12,{bold:true});
  if(d.profile.phone) text(c,d.profile.phone,lx,9.5,{y:c.y-14,color:MUT});if(d.profile.email) text(c,d.profile.email,lx,9.5,{y:c.y-26,color:MUT});
  text(c,`№ ${d.number}`,c.W-c.M,10,{bold:true,right:true});text(c,d.date,c.W-c.M,9.5,{right:true,y:c.y-14,color:MUT});
  c.y-=46;c.page.drawRectangle({x:c.M,y:c.y+6,width:c.W-2*c.M,height:2,color:ACC});c.y-=16;
  for(const l of wrap(b,d.title,18,c.W-2*c.M)){text(c,l,c.M,18,{bold:true});c.y-=22;}c.y-=2;
  const info:[string,string][]=[[tr('Объект'),d.project.name],[tr('Адрес'),d.project.address],[tr('Заказчик'),d.project.client],[tr('Телефон'),d.project.phone]];
  for(const[k,v] of info){if(!v) continue;text(c,k,c.M,9.5,{color:MUT});const ls=wrap(f,v,10,c.W-2*c.M-80);ls.forEach((l,i)=>text(c,l,c.M+80,10,{y:c.y-i*13}));c.y-=13*ls.length+1;}
  c.y-=8;
  if(d.intro){for(const l of wrap(f,d.intro,10,c.W-2*c.M)){ensure(c,14);text(c,l,c.M,10);c.y-=14;}c.y-=6;}
  for(const bl of d.blocks){if(bl.heading){ensure(c,40);text(c,bl.heading,c.M,11,{bold:true});c.y-=16;}table(c,bl.cols,bl.rows);c.y-=6;}
  if(d.summary.length){ensure(c,d.summary.length*16+10);c.y-=4;for(const s of d.summary){ensure(c,18);if(s.strong){c.page.drawRectangle({x:c.W/2-10,y:c.y-6,width:c.W/2+10-c.M,height:22,color:BAND});}text(c,s.label,c.W/2,s.strong?11:9.5,{bold:s.strong,color:s.strong?INK:MUT,y:s.strong?c.y:c.y});text(c,s.value,c.W-c.M-4,s.strong?12:10,{bold:s.strong,right:true});c.y-=s.strong?24:15;}}
  if(d.notes){c.y-=8;ensure(c,40);text(c,tr('Условия и примечания'),c.M,10,{bold:true});c.y-=15;for(const l of wrap(f,d.notes,9.5,c.W-2*c.M)){ensure(c,13);text(c,l,c.M,9.5);c.y-=13;}}
  if(d.footnote){c.y-=6;for(const l of wrap(f,d.footnote,8.5,c.W-2*c.M)){ensure(c,12);text(c,l,c.M,8.5,{color:MUT});c.y-=12;}}
  if(d.signatures){ensure(c,70);c.y-=34;const w=(c.W-2*c.M-30)/2;for(const[i,lab] of[tr('Исполнитель'),tr('Заказчик')].entries()){const x=c.M+i*(w+30);c.page.drawLine({start:{x,y:c.y},end:{x:x+w,y:c.y},thickness:0.6,color:INK});text(c,lab,x,8.5,{y:c.y-11,color:MUT});}c.y-=20;}
  const pages=doc.getPages();pages.forEach((p,i)=>{const s=safe(f,`${d.number} · ${i+1} / ${pages.length}`);p.drawText(s,{x:c.W-c.M-f.widthOfTextAtSize(s,8),y:22,size:8,font:f,color:MUT});});
  return doc.save();
}
const num=(q:number)=>fmt(q,3);
/** Клиентский вид сметы строится только из разрешённых полей: себестоимость сюда не передаётся. */
export function clientRows(items:EstimateItem[],includeMaterials:boolean):{rows:Row[]}{
  const rows:Row[]=[];let n=1;let last='';
  for(const i of items){ if(i.kind==='material'&&!includeMaterials) continue;const sec=i.isExtra?tr('Дополнительные работы'):(i.kind==='material'?tr('Материалы'):tr(i.section));if(sec&&sec!==last){rows.push({section:sec});last=sec;}
    rows.push([String(n++),tr(i.name)+(i.comment?`\n${i.comment}`:''),tr(i.unit),num(i.qty),money(i.price,false),money(itemCost(i),false)]);}
  return{rows};
}
export const EST_COLS=():Column[]=>[{title:'№',w:26},{title:tr('Наименование'),w:230},{title:tr('Ед.'),w:40},{title:tr('Кол-во'),w:52,right:true},{title:tr('Цена, ₴'),w:68,right:true},{title:tr('Стоимость, ₴'),w:80,right:true}];
export function estimateSummary(e:Pick<Estimate,'items'|'adjustments'|'rounding'|'includeMaterials'|'minCharge'>){
  const t=computeTotals(e);const out:DocData['summary']=[];if(t.works) out.push({label:tr('Работы'),value:money(t.works)});if(t.materials) out.push({label:tr('Материалы'),value:money(t.materials)});if(t.extras) out.push({label:tr('Дополнительные работы'),value:money(t.extras)});
  for(const l of t.lines) out.push({label:tr(l.name),value:money(l.amount)});out.push({label:tr('Итого'),value:money(t.total),strong:true});return out;
}
import {DocType,DOC_LABEL} from './labels';
export {DOC_LABEL};export type {DocType};
export function estimateDoc(type:DocType,e:Estimate,project:Project,profile:Profile,number:string,date:string):DocData{
  const common={number,date,project,profile,notes:e.terms||undefined};const title=tr(DOC_LABEL[type]);
  if(type==='act'){const items=e.items.filter(i=>i.doneQty>0&&i.kind==='work').map(i=>({...i,qty:i.doneQty}));const v={...e,items};return{...common,title,blocks:[{cols:EST_COLS(),rows:clientRows(items,false).rows}],summary:estimateSummary({...v,minCharge:0}),signatures:true,intro:tr('Выполненные работы приняты заказчиком в указанном объёме.')};}
  if(type==='extras'){const items=e.items.filter(i=>i.isExtra);return{...common,title,blocks:[{cols:EST_COLS(),rows:clientRows(items,false).rows}],summary:[{label:tr('Итого'),value:money(items.reduce((s,i)=>s+itemCost(i),0)),strong:true}],signatures:true};}
  if(type==='materials'){const mats=e.items.filter(i=>i.kind==='material');return{...common,title,blocks:[{cols:[{title:'№',w:26},{title:tr('Наименование'),w:280},{title:tr('Ед.'),w:50},{title:tr('Кол-во'),w:70,right:true}],rows:mats.map((m,i)=>[String(i+1),tr(m.name)+(m.comment?`\n${m.comment}`:''),tr(m.unit),num(m.qty)])}],summary:[]};}
  const signatures=type==='final';const intro=type==='proposal'?tr('Предлагаем выполнить работы на объекте на следующих условиях.'):undefined;
  return{...common,title,intro,signatures,blocks:[{cols:EST_COLS(),rows:clientRows(e.items,e.includeMaterials).rows}],summary:estimateSummary(e)};
}
/** Ведомость материалов из калькуляторов объекта. */
export function materialsDoc(lines:{name:string;unit:string;qty:number;note?:string}[],project:Project,profile:Profile,number:string,date:string):DocData{
  return{title:tr('Ведомость материалов'),number,date,project,profile,blocks:[{cols:[{title:'№',w:26},{title:tr('Наименование'),w:280},{title:tr('Ед.'),w:50},{title:tr('Кол-во'),w:70,right:true}],rows:lines.map((m,i)=>[String(i+1),tr(m.name)+(m.note?`\n${tr(m.note)}`:''),tr(m.unit),num(m.qty)])}],summary:[],footnote:tr('Количество рассчитано по указанным нормам расхода и запасу.')};
}
/** Чертёж в PDF в реальном масштабе: 1 мм модели = 1/denom мм на листе. */
export async function drawingPdf(m:DrawingModel,opt:{sheet:'A4'|'A3';denom?:number;title:string;project?:string;date:string;notes?:string;labels?:PrimOpts['roomLabels']}):Promise<{bytes:Uint8Array;denom:number;fits:boolean}>{
  const doc=await PDFDocument.create();doc.registerFontkit(fontkit);const fb=await fontLoader();const f=await doc.embedFont(fb.regular as any,{subset:true}),b=await doc.embedFont(fb.bold as any,{subset:true});
  const bd=modelBounds(m)??{minX:0,minY:0,maxX:1000,maxY:1000};const sh=SHEETS[opt.sheet];const pad=500;const WW=bd.maxX-bd.minX+2*pad,HH=bd.maxY-bd.minY+2*pad;const fit=fitScale(WW,HH,sh);const denom=opt.denom??fit.denom;const margin=15,title=28;
  const land=opt.denom?(WW/HH>1):fit.landscape;const sw=land?sh.h:sh.w,sh2=land?sh.w:sh.h;const fits=WW/denom<=sw-2*margin&&HH/denom<=sh2-2*margin-title;
  const mm=72/25.4;const page=doc.addPage([sw*mm,sh2*mm]);const k=mm/denom;
  const ox=(sw*mm-WW*k)/2-(bd.minX-pad)*k,oy=(title+margin)*mm+((sh2-2*margin-title)*mm-HH*k)/2-(bd.minY-pad)*k;const X=(x:number)=>ox+x*k,Y=(y:number)=>oy+y*k;
  const prims:DPrim[]=modelPrims(m,{textMm:2.4*denom,autoDims:true,roomLabels:opt.labels});
  for(const p of prims){
    if(p.k==='poly'){ if(p.close&&p.fill){const pts=p.pts;const path=pts.map((q,i)=>`${i?'L':'M'} ${X(q.x).toFixed(3)} ${(sh2*mm-Y(q.y)).toFixed(3)}`).join(' ')+' Z';page.drawSvgPath(path,{x:0,y:sh2*mm,color:hex(p.fill),borderColor:p.stroke?hex(p.stroke):undefined,borderWidth:p.stroke?(p.sw??1)*0.5:0});}
      else{const pts=p.close?[...p.pts,p.pts[0]]:p.pts;for(let i=0;i<pts.length-1;i++) page.drawLine({start:{x:X(pts[i].x),y:Y(pts[i].y)},end:{x:X(pts[i+1].x),y:Y(pts[i+1].y)},thickness:(p.sw??1)*0.5,color:hex(p.stroke??'#2A2D33')});}
    }else if(p.k==='circle') page.drawCircle({x:X(p.c.x),y:Y(p.c.y),size:p.r*k,borderColor:hex(p.stroke??'#2A2D33'),borderWidth:(p.sw??1)*0.5,color:p.fill?hex(p.fill):undefined});
    else{const fo=p.bold?b:f;const t=safe(fo,p.t);const size=p.size*k;const w=p.anchor==='middle'?fo.widthOfTextAtSize(t,size):0;const q=(p.rot??0)*Math.PI/180;const x=X(p.p.x)-w/2*Math.cos(q)+size*0.35*Math.sin(q),y=Y(p.p.y)-w/2*Math.sin(q)-size*0.35*Math.cos(q);page.drawText(t,{x,y,size,font:fo,color:hex(p.fill??'#2A2D33'),rotate:{type:'degrees' as any,angle:p.rot??0}});}
  }
  // штамп
  const bx=margin*mm,by=margin*mm,bw=(sw-2*margin)*mm,bh=(title-6)*mm;page.drawRectangle({x:margin*mm,y:by,width:bw,height:(sh2-2*margin)*mm,borderColor:INK,borderWidth:0.8});page.drawLine({start:{x:bx,y:by+bh},end:{x:bx+bw,y:by+bh},thickness:0.8,color:INK});
  page.drawText(safe(b,opt.title),{x:bx+8,y:by+bh-16,size:12,font:b,color:INK});if(opt.project) page.drawText(safe(f,opt.project),{x:bx+8,y:by+bh-30,size:9,font:f,color:MUT});if(opt.notes) page.drawText(safe(f,opt.notes.slice(0,90)),{x:bx+8,y:by+8,size:8,font:f,color:MUT});
  const rt=safe(b,`${tr('Масштаб')} 1:${denom}`);page.drawText(rt,{x:bx+bw-8-b.widthOfTextAtSize(rt,11),y:by+bh-16,size:11,font:b,color:INK});const rt2=safe(f,`${opt.sheet} · ${tr('размеры в мм')} · ${opt.date}`);page.drawText(rt2,{x:bx+bw-8-f.widthOfTextAtSize(rt2,8.5),y:by+bh-30,size:8.5,font:f,color:MUT});
  doc.setCreator('СТРОЙМАСТЕР 360');
  void StandardFonts;
  return{bytes:await doc.save(),denom,fits};
}
export type {Kop};
