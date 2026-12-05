// Модель чертежа: все координаты в миллиметрах. Экранный масштаб в модель не попадает.
import {furnParts,furnDef,routeDef,P3} from './furniture';
import {Pt,dist,projectOnSegment,signedArea,offsetPolygon,simplifyPolygon,polygonArea,centroid,normalizePolygon,bbox,pointInPolygon} from './geometry';
export type Layer='walls'|'openings'|'dims'|'electric'|'plumbing'|'heating'|'finish'|'furniture'|'notes';
export const LAYERS:{key:Layer;label:string}[]=[{key:'walls',label:'Стены'},{key:'openings',label:'Проёмы'},{key:'dims',label:'Размеры'},{key:'electric',label:'Электрика'},{key:'plumbing',label:'Сантехника'},{key:'heating',label:'Отопление'},{key:'finish',label:'Отделка'},{key:'furniture',label:'Мебель'},{key:'notes',label:'Примечания'}];
export interface Wall{id:string;a:Pt;b:Pt;t:number;kind:'wall'|'partition'}
export interface DOpening{id:string;wallId:string;type:'door'|'window';pos:number;width:number;height:number;sill:number;flip?:boolean}
export type Item=
 |{id:string;type:'column';p:Pt;w:number;h:number;layer:Layer}
 |{id:string;type:'stair';p:Pt;w:number;l:number;steps:number;rot:number;layer:Layer}
 |{id:string;type:'symbol';p:Pt;sym:string;rot:number;layer:Layer;/** высота над полом, мм — для 3D */ z?:number}
 |{id:string;type:'furn';p:Pt;kind:string;w:number;d:number;h:number;z:number;rot:number;layer:Layer;color?:string}
 |{id:string;type:'route';pts:P3[];kind:string;layer:Layer}
 |{id:string;type:'line';a:Pt;b:Pt;layer:Layer}
 |{id:string;type:'rect';p:Pt;w:number;h:number;layer:Layer}
 |{id:string;type:'circle';p:Pt;r:number;layer:Layer}
 |{id:string;type:'text';p:Pt;text:string;layer:Layer}
 |{id:string;type:'dim';a:Pt;b:Pt;off:number;layer:Layer};
export interface DrawingModel{walls:Wall[];openings:DOpening[];items:Item[];layerOff:Layer[];layerLocked:Layer[];defaultHeight:number;defaultThickness:number;grid:number}
export const emptyModel=():DrawingModel=>({walls:[],openings:[],items:[],layerOff:[],layerLocked:[],defaultHeight:2700,defaultThickness:120,grid:50});
export const DRAW_MODES:{key:string;label:string;layer:Layer;walls:boolean;tag:'plan'|'draft'|'auto'}[]=[
 {key:'room',label:'План помещения',layer:'walls',walls:true,tag:'plan'},{key:'flat',label:'План квартиры',layer:'walls',walls:true,tag:'plan'},{key:'house',label:'План дома',layer:'walls',walls:true,tag:'plan'},
 {key:'elevation',label:'Развёртка стен',layer:'notes',walls:false,tag:'auto'},{key:'facade',label:'Фасад',layer:'notes',walls:false,tag:'draft'},{key:'section',label:'Разрез',layer:'notes',walls:false,tag:'draft'},
 {key:'electric',label:'Электрика',layer:'electric',walls:true,tag:'plan'},{key:'plumbing',label:'Сантехника',layer:'plumbing',walls:true,tag:'plan'},{key:'heating',label:'Отопление',layer:'heating',walls:true,tag:'plan'},
 {key:'roof',label:'Кровля',layer:'notes',walls:false,tag:'draft'},{key:'foundation',label:'Фундамент',layer:'walls',walls:true,tag:'plan'},{key:'stairs',label:'Лестницы',layer:'notes',walls:false,tag:'auto'},{key:'metal',label:'Металлоконструкции',layer:'notes',walls:false,tag:'draft'},{key:'free',label:'Произвольный технический чертёж',layer:'notes',walls:true,tag:'draft'}];
export const SYMBOLS:{key:string;label:string;layer:Layer}[]=[
 {key:'socket',label:'Розетка',layer:'electric'},{key:'socket2',label:'Розетка двойная',layer:'electric'},{key:'switch',label:'Выключатель',layer:'electric'},{key:'switch2',label:'Выключатель двойной',layer:'electric'},{key:'lamp',label:'Светильник',layer:'electric'},{key:'spot',label:'Точечный светильник',layer:'electric'},{key:'lowv',label:'ТВ / интернет',layer:'electric'},{key:'jbox',label:'Распаечная коробка',layer:'electric'},{key:'panel',label:'Щиток',layer:'electric'},
 {key:'sink',label:'Раковина',layer:'plumbing'},{key:'toilet',label:'Унитаз',layer:'plumbing'},{key:'bath',label:'Ванна',layer:'plumbing'},{key:'riser',label:'Стояк',layer:'plumbing'},
 {key:'radiator',label:'Радиатор',layer:'heating'},{key:'boiler',label:'Котёл',layer:'heating'},{key:'bed',label:'Кровать',layer:'furniture'},{key:'table',label:'Стол',layer:'furniture'},{key:'sofa',label:'Диван',layer:'furniture'}];
export const uid=()=>(globalThis.crypto?.randomUUID?.()??`id-${Date.now()}-${Math.random().toString(36).slice(2)}`);
const R=(v:number)=>Math.round(v*1000)/1000;const RP=(p:Pt):Pt=>({x:R(p.x),y:R(p.y)});
export const wallLength=(w:Wall)=>dist(w.a,w.b);
export const wallAngle=(w:Wall)=>Math.atan2(w.b.y-w.a.y,w.b.x-w.a.x)*180/Math.PI;
const same=(a:Pt,b:Pt)=>dist(a,b)<0.5;
/** Перенос конца стены с сохранением примыканий: соседние стены идут за ним. */
export function moveNode(m:DrawingModel,from:Pt,to:Pt):DrawingModel{
  const t=RP(to);return{...m,walls:m.walls.map(w=>({...w,a:same(w.a,from)?t:w.a,b:same(w.b,from)?t:w.b}))};
}
/** Новая длина стены. Начало стены стоит на месте, всё, что связано со стеной и лежит за её концом, сдвигается вместе с ним: прямоугольная комната остаётся прямоугольной. */
export function setWallLength(m:DrawingModel,id:string,len:number):DrawingModel{
  const w=m.walls.find(x=>x.id===id);if(!w||!(len>0)) return m;
  const cur=wallLength(w)||1,u={x:(w.b.x-w.a.x)/cur,y:(w.b.y-w.a.y)/cur},d={x:u.x*(len-cur),y:u.y*(len-cur)};
  const proj=(p:Pt)=>(p.x-w.a.x)*u.x+(p.y-w.a.y)*u.y;
  const comp=new Set<string>([w.id]);let grew=true;
  while(grew){grew=false;for(const x of m.walls){if(comp.has(x.id)) continue;if(m.walls.some(c=>comp.has(c.id)&&(same(c.a,x.a)||same(c.a,x.b)||same(c.b,x.a)||same(c.b,x.b)||projectOnSegment(x.a,c.a,c.b).d<1||projectOnSegment(x.b,c.a,c.b).d<1))){comp.add(x.id);grew=true;}}}
  const mv=(p:Pt)=>proj(p)>=cur-0.5?RP({x:p.x+d.x,y:p.y+d.y}):p;
  const nb=RP({x:w.a.x+u.x*len,y:w.a.y+u.y*len});
  return clampOpenings({...m,walls:m.walls.map(x=>x.id===id?{...x,b:nb}:comp.has(x.id)?{...x,a:same(x.a,w.b)?nb:mv(x.a),b:same(x.b,w.b)?nb:mv(x.b)}:x)});
}
export function setWallAngle(m:DrawingModel,id:string,deg:number):DrawingModel{
  const w=m.walls.find(x=>x.id===id);if(!w) return m;const L=wallLength(w),q=deg*Math.PI/180;
  return moveNode(m,w.b,{x:w.a.x+L*Math.cos(q),y:w.a.y+L*Math.sin(q)});
}
export const setWallThickness=(m:DrawingModel,id:string,t:number):DrawingModel=>t>0?{...m,walls:m.walls.map(w=>w.id===id?{...w,t}:w)}:m;
function clampOpenings(m:DrawingModel):DrawingModel{
  return{...m,openings:m.openings.map(o=>{const w=m.walls.find(x=>x.id===o.wallId);if(!w) return o;const L=wallLength(w);return{...o,pos:Math.min(Math.max(o.pos,o.width/2),Math.max(L-o.width/2,o.width/2))};})};
}
export function addWall(m:DrawingModel,a:Pt,b:Pt,t?:number,kind:'wall'|'partition'='wall'):DrawingModel{
  if(dist(a,b)<1) return m;return{...m,walls:[...m.walls,{id:uid(),a:RP(a),b:RP(b),t:t??m.defaultThickness,kind}]};
}
/** Стена заданной длины и направления от точки — режим точного ввода. */
export function addWallPolar(m:DrawingModel,a:Pt,len:number,deg:number,t?:number){
  const q=deg*Math.PI/180;return addWall(m,a,{x:a.x+len*Math.cos(q),y:a.y+len*Math.sin(q)},t);
}
export function deleteEl(m:DrawingModel,id:string):DrawingModel{
  return{...m,walls:m.walls.filter(w=>w.id!==id),openings:m.openings.filter(o=>o.id!==id&&o.wallId!==id),items:m.items.filter(i=>i.id!==id)};
}
function moveItem(i:Item,dx:number,dy:number):Item{
  const mv=(p:Pt)=>RP({x:p.x+dx,y:p.y+dy});
  if(i.type==='route') return{...i,pts:i.pts.map(p=>({...mv(p),z:p.z}))};
  if('a' in i) return{...i,a:mv(i.a),b:mv(i.b)};return{...i,p:mv((i as any).p)} as Item;
}
export function moveEl(m:DrawingModel,id:string,dx:number,dy:number):DrawingModel{
  const w=m.walls.find(x=>x.id===id);
  if(w){const na=RP({x:w.a.x+dx,y:w.a.y+dy}),nb=RP({x:w.b.x+dx,y:w.b.y+dy});return moveNode(moveNode(m,w.a,na),w.b,nb);}
  return{...m,items:m.items.map(i=>i.id===id?moveItem(i,dx,dy):i)};
}
export function copyEl(m:DrawingModel,id:string,dx=500,dy=500):{model:DrawingModel;newId:string|null}{
  const newId=uid();const w=m.walls.find(x=>x.id===id);
  if(w){return{newId,model:{...m,walls:[...m.walls,{...w,id:newId,a:RP({x:w.a.x+dx,y:w.a.y+dy}),b:RP({x:w.b.x+dx,y:w.b.y+dy})}],openings:[...m.openings,...m.openings.filter(o=>o.wallId===id).map(o=>({...o,id:uid(),wallId:newId}))]}};}
  const i=m.items.find(x=>x.id===id);if(i) return{newId,model:{...m,items:[...m.items,{...moveItem(i,dx,dy),id:newId}]}};
  const o=m.openings.find(x=>x.id===id);if(o){const wl=m.walls.find(x=>x.id===o.wallId);const L=wl?wallLength(wl):0;const pos=Math.min(o.pos+o.width+200,Math.max(L-o.width/2,0));return{newId,model:{...m,openings:[...m.openings,{...o,id:newId,pos}]}};}
  return{newId:null,model:m};
}
export function addOpeningAt(m:DrawingModel,q:Pt,type:'door'|'window',tol=800):{model:DrawingModel;id:string|null}{
  let best:{w:Wall;t:number;d:number}|null=null;
  for(const w of m.walls){const pr=projectOnSegment(q,w.a,w.b);if(pr.d<tol&&(!best||pr.d<best.d)) best={w,t:pr.t,d:pr.d};}
  if(!best) return{model:m,id:null};
  const L=wallLength(best.w);const width=type==='door'?Math.min(800,L):Math.min(1200,L);const id=uid();
  return{id,model:clampOpenings({...m,openings:[...m.openings,{id,wallId:best.w.id,type,pos:best.t*L,width,height:type==='door'?2100:1400,sill:type==='door'?0:800}]})};
}
export const wallDir=(w:Wall)=>{const L=wallLength(w)||1;return{x:(w.b.x-w.a.x)/L,y:(w.b.y-w.a.y)/L};};
/** Привязка: концы и середины стен, линии стен, ортогональность от опорной точки, сетка. */
export interface Snap{p:Pt;kind:'end'|'mid'|'line'|'ortho'|'grid'|'none'}
export function snapPoint(m:DrawingModel,q:Pt,tol:number,from?:Pt|null):Snap{
  let best:Snap|null=null,bd=tol;
  for(const w of m.walls) for(const c of[w.a,w.b]){const d=dist(q,c);if(d<bd){bd=d;best={p:c,kind:'end'};}}
  if(best) return best;
  for(const w of m.walls){const c={x:(w.a.x+w.b.x)/2,y:(w.a.y+w.b.y)/2};const d=dist(q,c);if(d<bd){bd=d;best={p:RP(c),kind:'mid'};}}
  if(best) return best;
  for(const w of m.walls){const pr=projectOnSegment(q,w.a,w.b);if(pr.d<bd*0.7){bd=pr.d;best={p:RP(pr.pt),kind:'line'};}}
  if(best) return best;
  const g=m.grid||1;const gr=(v:number)=>Math.round(v/g)*g;
  if(from){const dx=Math.abs(q.x-from.x),dy=Math.abs(q.y-from.y);
    if(dy<tol*0.7) return{p:{x:gr(q.x),y:from.y},kind:'ortho'};
    if(dx<tol*0.7) return{p:{x:from.x,y:gr(q.y)},kind:'ortho'};}
  return{p:{x:gr(q.x),y:gr(q.y)},kind:'grid'};
}
/** Универсальная история отмены. */
export interface Hist<T>{past:T[];present:T;future:T[]}
export const hist=<T,>(p:T):Hist<T>=>({past:[],present:p,future:[]});
export const push=<T,>(h:Hist<T>,n:T,max=100):Hist<T>=>n===h.present?h:({past:[...h.past,h.present].slice(-max),present:n,future:[]});
export const undo=<T,>(h:Hist<T>):Hist<T>=>h.past.length?{past:h.past.slice(0,-1),present:h.past[h.past.length-1],future:[h.present,...h.future]}:h;
export const redo=<T,>(h:Hist<T>):Hist<T>=>h.future.length?{past:[...h.past,h.present],present:h.future[0],future:h.future.slice(1)}:h;
// ---------- Поиск помещений по замкнутым контурам стен ----------
export interface Face{key:string;center:Pt[];inner:Pt[];area:number;wallIds:string[];openings:{id?:string;type:'door'|'window';width:number;height:number;sill?:number;wall?:number}[]}
/** Номер стены помещения (ребра внутреннего контура), на которой стоит проём. */
function openingEdge(m:DrawingModel,o:DOpening,inner:Pt[]):number{
  const w=m.walls.find(x=>x.id===o.wallId);if(!w) return 0;const u=wallDir(w);const c={x:w.a.x+u.x*o.pos,y:w.a.y+u.y*o.pos};let best=0,bd=Infinity;
  inner.forEach((a,i)=>{const b=inner[(i+1)%inner.length];const d=projectOnSegment(c,a,b).d;if(d<bd){bd=d;best=i;}});return best;
}
export function findFaces(m:DrawingModel):Face[]{
  // Граф стен приводим к плоскому виду: стены режем во всех пересечениях и примыканиях,
  // недоведённые концы дотягиваем до соседней стены (до толщины стены + 150 мм), перехлёсты отрезаем.
  const TOL=30;const nodes:Pt[]=[];const nodeId=(p:Pt)=>{let i=nodes.findIndex(n=>dist(n,p)<TOL);if(i<0){nodes.push(p);i=nodes.length-1;}return i;};
  const W=m.walls.filter(w=>wallLength(w)>=TOL);const L=W.map(wallLength),U=W.map(wallDir);const ext=(i:number,j:number)=>Math.max(W[i].t,W[j].t)/2+150;
  const cuts:number[][]=W.map((_,i)=>[0,L[i]]);
  for(let i=0;i<W.length;i++) for(let j=i+1;j<W.length;j++){
    const a=W[i].a,u=U[i],c=W[j].a,v=U[j];const den=u.x*v.y-u.y*v.x;
    if(Math.abs(den)<1e-6){ // параллельные: стыкуем концы, лежащие рядом на одной линии
      for(const p of[W[j].a,W[j].b]){const pr=projectOnSegment(p,W[i].a,W[i].b);if(pr.d<TOL) cuts[i].push(pr.t*L[i]);}
      for(const p of[W[i].a,W[i].b]){const pr=projectOnSegment(p,W[j].a,W[j].b);if(pr.d<TOL) cuts[j].push(pr.t*L[j]);}continue;}
    const si=((c.x-a.x)*v.y-(c.y-a.y)*v.x)/den,sj=((c.x-a.x)*u.y-(c.y-a.y)*u.x)/den;const e=ext(i,j);
    const inI=si>-e&&si<L[i]+e,inJ=sj>-e&&sj<L[j]+e;if(!inI||!inJ) continue;
    // продлеваем только конец стены, а не середину: точка вне отрезка должна быть у его конца
    const nearEnd=(s:number,len:number)=>s>=-1&&s<=len+1||s<0&&s>-e||s>len&&s<len+e;
    if(!nearEnd(si,L[i])||!nearEnd(sj,L[j])) continue;
    if((si<-1||si>L[i]+1)&&(sj<-1||sj>L[j]+1)&&Math.min(Math.abs(si),Math.abs(si-L[i]))+Math.min(Math.abs(sj),Math.abs(sj-L[j]))>e) continue;
    cuts[i].push(si);cuts[j].push(sj);}
  let segs:{a:number;b:number;wall:Wall}[]=[];
  W.forEach((w,i)=>{const lo=Math.min(...cuts[i]),hi=Math.max(...cuts[i]);const ss=[...new Set(cuts[i].map(x=>Math.round(x)))].sort((x,y)=>x-y);
    const P=(s:number)=>({x:w.a.x+U[i].x*s,y:w.a.y+U[i].y*s});let prev=-1;void lo;void hi;
    for(const s of ss){const n=nodeId(P(s));if(prev>=0&&n!==prev) segs.push({a:prev,b:n,wall:w});prev=n;}});
  // одинаковые участки (стена поверх стены) считаем один раз
  {const seen=new Set<string>();segs=segs.filter(x=>{const k=x.a<x.b?`${x.a}-${x.b}`:`${x.b}-${x.a}`;if(seen.has(k)) return false;seen.add(k);return true;});}
  // висячие стены и обрубки не образуют помещений: убираем их, чтобы они не ломали контур
  for(let changed=true;changed;){changed=false;const deg=new Map<number,number>();for(const x of segs){deg.set(x.a,(deg.get(x.a)??0)+1);deg.set(x.b,(deg.get(x.b)??0)+1);}
    const keep=segs.filter(x=>deg.get(x.a)!>1&&deg.get(x.b)!>1);if(keep.length!==segs.length){segs=keep;changed=true;}}
  const adj=new Map<number,{to:number;seg:number;ang:number}[]>();
  segs.forEach((s,i)=>{const A=nodes[s.a],B=nodes[s.b];
    (adj.get(s.a)??adj.set(s.a,[]).get(s.a)!).push({to:s.b,seg:i,ang:Math.atan2(B.y-A.y,B.x-A.x)});
    (adj.get(s.b)??adj.set(s.b,[]).get(s.b)!).push({to:s.a,seg:i,ang:Math.atan2(A.y-B.y,A.x-B.x)});});
  adj.forEach(l=>l.sort((x,y)=>x.ang-y.ang));
  const seen=new Set<string>();const faces:Face[]=[];
  for(const [u,l] of adj) for(const e0 of l){
    const k0=`${u}>${e0.to}`;if(seen.has(k0)) continue;
    const pathN:number[]=[];const pathS:number[]=[];let cu=u,ce=e0,ok=true,guard=0;
    while(true){const k=`${cu}>${ce.to}`;if(seen.has(k)){ok=k===k0;break;}seen.add(k);pathN.push(cu);pathS.push(ce.seg);
      const v=ce.to;const lst=adj.get(v)!;const back=lst.findIndex(x=>x.to===cu&&x.seg===ce.seg);
      const nx=lst[(back-1+lst.length)%lst.length];cu=v;ce=nx;if(++guard>5000){ok=false;break;}}
    if(!ok||pathN.length<3) continue;
    const poly=pathN.map(n=>nodes[n]);if(signedArea(poly)<=1) continue; // внешний контур и вырожденные грани
    if(new Set(pathN).size!==pathN.length) continue; // висячие стены внутри контура не считаем
    const off=pathS.map(s=>segs[s].wall.t/2);
    // склеиваем коллинеарные участки одной толщины
    const inner=simplifyPolygon(offsetPolygon(poly,off),0.01);
    const wallIds=[...new Set(pathS.map(s=>segs[s].wall.id))];
    faces.push({key:[...wallIds].sort().join('|'),center:poly,inner,area:polygonArea(inner),wallIds,
      openings:m.openings.filter(o=>wallIds.includes(o.wallId)).map(o=>({id:o.id,type:o.type,width:o.width,height:o.height,sill:o.sill,wall:openingEdge(m,o,inner)}))});
  }
  return faces;
}
/** Контур помещения в метрах из грани чертежа. */
export const faceToVertices=(f:Face)=>normalizePolygon(f.inner.map(p=>({x:p.x/1000,y:p.y/1000})));
/** Строит чертёж по размерам помещений: помещения стоят в ряд, внутренний контур равен замеру. */
export function modelFromRooms(rooms:{id:string;poly:Pt[];height:number;openings:{type:'door'|'window';width:number;height:number;count:number}[]}[],t=120):{model:DrawingModel;links:{roomId:string;key:string}[]}{
  const m=emptyModel();m.defaultThickness=t;let cx=0;const links:{roomId:string;key:string}[]=[];
  if(rooms[0]) m.defaultHeight=Math.round(rooms[0].height*1000)||2700;
  for(const r of rooms){
    let poly=normalizePolygon(r.poly).map(p=>({x:p.x*1000,y:p.y*1000}));
    const center=offsetPolygon(poly,-t/2);const b=bbox(center);
    const placed=center.map(p=>({x:R(p.x-b.minX+cx),y:R(p.y-b.minY)}));const ids:string[]=[];
    placed.forEach((a,i)=>{const id=uid();ids.push(id);m.walls.push({id,a,b:placed[(i+1)%placed.length],t,kind:'wall'});});
    // проёмы равномерно по стенам, начиная с самых длинных; точное место задаётся на чертеже
    const order=[...ids].sort((x,y)=>wallLength(m.walls.find(w=>w.id===y)!)-wallLength(m.walls.find(w=>w.id===x)!));let oi=0;
    const flat=r.openings.flatMap(o=>Array.from({length:o.count},()=>o));const used=new Map<string,number>();
    for(const o of flat){let placedOk=false;for(let tr=0;tr<order.length&&!placedOk;tr++){const wid=order[(oi+tr)%order.length];const w=m.walls.find(x=>x.id===wid)!;const L=wallLength(w);const u=used.get(wid)??200;
        if(u+o.width*1000+100<=L){m.openings.push({id:uid(),wallId:wid,type:o.type,pos:u+o.width*500,width:o.width*1000,height:o.height*1000,sill:o.type==='door'?0:800});used.set(wid,u+o.width*1000+200);placedOk=true;}}
      oi++;}
    links.push({roomId:r.id,key:[...ids].sort().join('|')});
    cx=Math.max(...placed.map(p=>p.x))+1500;
  }
  return{model:m,links};
}
// ---------- Единый набор примитивов: экран, SVG, PNG и PDF рисуют одно и то же ----------
export type DPrim={k:'poly';pts:Pt[];fill?:string;stroke?:string;sw?:number;id?:string;close?:boolean;dash?:boolean}|{k:'circle';c:Pt;r:number;fill?:string;stroke?:string;sw?:number;id?:string}|{k:'text';p:Pt;t:string;size:number;fill?:string;anchor?:'middle'|'start';rot?:number;id?:string;bold?:boolean};
const INK='#2A2D33',MUTED='#8B8F97',ACC='#F4660F';
export const LAYER_COLOR:Record<Layer,string>={walls:INK,openings:INK,dims:'#50545C',electric:'#D9480F',plumbing:'#1971C2',heating:'#C92A2A',finish:'#7C6F57',furniture:'#868E96',notes:'#50545C'};
function segPoly(a:Pt,b:Pt,t:number,ea=0,eb=0):Pt[]{const L=dist(a,b)||1,ux=(b.x-a.x)/L,uy=(b.y-a.y)/L,nx=-uy*t/2,ny=ux*t/2;const A={x:a.x-ux*ea,y:a.y-uy*ea},B={x:b.x+ux*eb,y:b.y+uy*eb};return[{x:A.x+nx,y:A.y+ny},{x:B.x+nx,y:B.y+ny},{x:B.x-nx,y:B.y-ny},{x:A.x-nx,y:A.y-ny}];}
const arc=(c:Pt,r:number,a0:number,a1:number,n=14):Pt[]=>Array.from({length:n+1},(_,i)=>{const q=a0+(a1-a0)*i/n;return{x:c.x+r*Math.cos(q),y:c.y+r*Math.sin(q)};});
function symbolPrims(s:Extract<Item,{type:'symbol'}>,color:string):DPrim[]{
  const P=(x:number,y:number):Pt=>{const q=s.rot*Math.PI/180;return{x:s.p.x+x*Math.cos(q)-y*Math.sin(q),y:s.p.y+x*Math.sin(q)+y*Math.cos(q)};};
  const id=s.id;const L=(pts:[number,number][],close=false):DPrim=>({k:'poly',pts:pts.map(([x,y])=>P(x,y)),stroke:color,sw:1.2,id,close,fill:close?'#FFFFFF':undefined});const C=(x:number,y:number,r:number):DPrim=>({k:'circle',c:P(x,y),r,stroke:color,sw:1.2,id,fill:'#FFFFFF'});
  switch(s.sym){
   case'socket2':return[C(-80,0,90),C(80,0,90),L([[-170,0],[170,0]])];case'switch2':return[C(0,0,80),L([[0,0],[140,-140]]),L([[0,0],[-140,-140]])];
   case'spot':return[C(0,0,70),L([[-50,-50],[50,50]]),L([[-50,50],[50,-50]])];case'lowv':return[C(0,0,100),L([[-70,-40],[70,-40]]),L([[0,-40],[0,70]])];case'jbox':return[L([[-90,-90],[90,-90],[90,90],[-90,90]],true),C(0,0,40)];
   case'socket':return[C(0,0,110),L([[-110,0],[110,0]])];case'switch':return[C(0,0,80),L([[0,0],[140,-140]])];case'lamp':return[C(0,0,150),L([[-106,-106],[106,106]]),L([[-106,106],[106,-106]])];case'panel':return[L([[-250,-100],[250,-100],[250,100],[-250,100]],true),L([[-250,100],[250,-100]])];
   case'sink':return[L([[-250,-200],[250,-200],[250,200],[-250,200]],true),C(0,0,120)];case'toilet':return[L([[-180,-300],[180,-300],[180,-150],[-180,-150]],true),C(0,70,200)];case'bath':return[L([[-850,-375],[850,-375],[850,375],[-850,375]],true),L([[-750,-275],[750,-275],[750,275],[-750,275]],true)];case'riser':return[C(0,0,70),C(0,0,25)];
   case'radiator':return[L([[-400,-50],[400,-50],[400,50],[-400,50]],true),L([[-200,-50],[-200,50]]),L([[0,-50],[0,50]]),L([[200,-50],[200,50]])];case'boiler':return[L([[-200,-200],[200,-200],[200,200],[-200,200]],true),L([[-200,-200],[200,200]])];
   case'bed':return[L([[-800,-1000],[800,-1000],[800,1000],[-800,1000]],true),L([[-800,-600],[800,-600]])];case'table':return[L([[-600,-400],[600,-400],[600,400],[-600,400]],true)];case'sofa':return[L([[-1000,-450],[1000,-450],[1000,450],[-1000,450]],true),L([[-1000,-200],[1000,-200]])];
  }
  return[C(0,0,100)];
}
export interface PrimOpts{textMm:number;roomLabels?:{p:Pt;t:string}[];autoDims?:boolean;selected?:string|null}
export function modelPrims(m:DrawingModel,o:PrimOpts):DPrim[]{
  const out:DPrim[]=[];const off=new Set(m.layerOff);const tm=o.textMm;
  const nodeDeg=(p:Pt)=>m.walls.reduce((s,w)=>s+(same(w.a,p)?1:0)+(same(w.b,p)?1:0),0);
  if(!off.has('walls')) for(const w of m.walls){
    const L=wallLength(w);const u=wallDir(w);const ops=m.openings.filter(x=>x.wallId===w.id).sort((a,b)=>a.pos-b.pos);
    const col=w.id===o.selected?ACC:(w.kind==='partition'?'#5E6269':INK);let cur=0;const ea=nodeDeg(w.a)>1?w.t/2:0,eb=nodeDeg(w.b)>1?w.t/2:0;
    const pt=(s:number)=>({x:w.a.x+u.x*s,y:w.a.y+u.y*s});
    for(const op of ops){const s=op.pos-op.width/2;if(s>cur) out.push({k:'poly',pts:segPoly(pt(cur),pt(s),w.t,cur===0?ea:0,0),fill:col,id:w.id,close:true});cur=Math.max(cur,op.pos+op.width/2);}
    if(cur<L) out.push({k:'poly',pts:segPoly(pt(cur),pt(L),w.t,cur===0?ea:0,eb),fill:col,id:w.id,close:true});
  }
  if(!off.has('openings')) for(const op of m.openings){
    const w=m.walls.find(x=>x.id===op.wallId);if(!w) continue;const u=wallDir(w),n={x:-u.y,y:u.x};const c={x:w.a.x+u.x*op.pos,y:w.a.y+u.y*op.pos};const hw=op.width/2;const A={x:c.x-u.x*hw,y:c.y-u.y*hw},B={x:c.x+u.x*hw,y:c.y+u.y*hw};
    const col=op.id===o.selected?ACC:INK;
    if(op.type==='window'){out.push({k:'poly',pts:segPoly(A,B,w.t),fill:'#FFFFFF',stroke:col,sw:1.2,id:op.id,close:true},{k:'poly',pts:[A,B],stroke:col,sw:1.2,id:op.id});}
    else{const s=op.flip?-1:1;const a0=Math.atan2(u.y,u.x);const tip={x:A.x+n.x*s*op.width,y:A.y+n.y*s*op.width};
      out.push({k:'poly',pts:segPoly(A,B,w.t),fill:'#FFFFFF',id:op.id,close:true},{k:'poly',pts:[A,tip],stroke:col,sw:1.6,id:op.id},{k:'poly',pts:arc(A,op.width,a0+s*Math.PI/2,a0),stroke:col,sw:0.8,id:op.id});}
  }
  for(const i of m.items){
    if(off.has(i.layer)) continue;const col=i.id===o.selected?ACC:LAYER_COLOR[i.layer];
    switch(i.type){
     case'column':out.push({k:'poly',pts:[{x:i.p.x-i.w/2,y:i.p.y-i.h/2},{x:i.p.x+i.w/2,y:i.p.y-i.h/2},{x:i.p.x+i.w/2,y:i.p.y+i.h/2},{x:i.p.x-i.w/2,y:i.p.y+i.h/2}],fill:col,id:i.id,close:true});break;
     case'stair':{const q=i.rot*Math.PI/180;const P=(x:number,y:number):Pt=>({x:i.p.x+x*Math.cos(q)-y*Math.sin(q),y:i.p.y+x*Math.sin(q)+y*Math.cos(q)});out.push({k:'poly',pts:[P(0,0),P(i.l,0),P(i.l,i.w),P(0,i.w)],stroke:col,sw:1.2,id:i.id,close:true,fill:'#FFFFFF'});for(let k=1;k<i.steps;k++){const x=i.l*k/i.steps;out.push({k:'poly',pts:[P(x,0),P(x,i.w)],stroke:col,sw:0.8,id:i.id});}out.push({k:'poly',pts:[P(0,i.w/2),P(i.l,i.w/2)],stroke:col,sw:0.8,id:i.id});break;}
     case'symbol':out.push(...symbolPrims(i,col));break;
     case'furn':{const q=i.rot*Math.PI/180,cs=Math.cos(q),sn=Math.sin(q);const P=(x:number,y:number):Pt=>({x:i.p.x+x*cs-y*sn,y:i.p.y+x*sn+y*cs});
       const parts=furnParts(i.kind,i.w,i.d,i.h,i.color);out.push({k:'poly',pts:[P(-i.w/2,-i.d/2),P(i.w/2,-i.d/2),P(i.w/2,i.d/2),P(-i.w/2,i.d/2)],fill:'#FFFFFF',stroke:col,sw:1.2,id:i.id,close:true});
       for(const pt of parts.slice(1)) if(pt.w>i.w*.08&&pt.d>i.d*.08&&pt.w<i.w*.999+1&&pt.d>30) out.push({k:'poly',pts:[P(pt.x-pt.w/2,pt.y-pt.d/2),P(pt.x+pt.w/2,pt.y-pt.d/2),P(pt.x+pt.w/2,pt.y+pt.d/2),P(pt.x-pt.w/2,pt.y+pt.d/2)],stroke:col,sw:.7,id:i.id,close:true});
       out.push({k:'poly',pts:[P(-i.w*.12,-i.d/2),P(0,-i.d/2-Math.min(120,i.d*.15)),P(i.w*.12,-i.d/2)],stroke:col,sw:.8,id:i.id});
       if(Math.min(i.w,i.d)>=400) out.push({k:'text',p:i.p,t:furnDef(i.kind).label,size:Math.min(tm*.7,Math.min(i.w,i.d)*.22,i.w/(furnDef(i.kind).label.length*.6)),fill:col,anchor:'middle',rot:textAngle({x:cs,y:sn}),id:i.id});break;}
     case'route':{const c=i.id===o.selected?ACC:routeDef(i.kind).color;if(i.pts.length>1) out.push({k:'poly',pts:i.pts.map(p=>({x:p.x,y:p.y})),stroke:c,sw:1.6,id:i.id,dash:true});for(const p of[i.pts[0],i.pts[i.pts.length-1]]) if(p) out.push({k:'circle',c:{x:p.x,y:p.y},r:40,fill:c,id:i.id});break;}
     case'line':out.push({k:'poly',pts:[i.a,i.b],stroke:col,sw:1.2,id:i.id});break;
     case'rect':out.push({k:'poly',pts:[i.p,{x:i.p.x+i.w,y:i.p.y},{x:i.p.x+i.w,y:i.p.y+i.h},{x:i.p.x,y:i.p.y+i.h}],stroke:col,sw:1.2,id:i.id,close:true});break;
     case'circle':out.push({k:'circle',c:i.p,r:i.r,stroke:col,sw:1.2,id:i.id});break;
     case'text':out.push({k:'text',p:i.p,t:i.text,size:tm,fill:col,id:i.id,anchor:'start'});break;
     case'dim':{const L=dist(i.a,i.b)||1;const u={x:(i.b.x-i.a.x)/L,y:(i.b.y-i.a.y)/L},n={x:-u.y,y:u.x};const A={x:i.a.x+n.x*i.off,y:i.a.y+n.y*i.off},B={x:i.b.x+n.x*i.off,y:i.b.y+n.y*i.off};const tick=tm*0.45;
       out.push({k:'poly',pts:[i.a,A],stroke:col,sw:0.6,id:i.id},{k:'poly',pts:[i.b,B],stroke:col,sw:0.6,id:i.id},{k:'poly',pts:[A,B],stroke:col,sw:0.8,id:i.id});
       for(const P of[A,B]) out.push({k:'poly',pts:[{x:P.x-(u.x+n.x)*tick,y:P.y-(u.y+n.y)*tick},{x:P.x+(u.x+n.x)*tick,y:P.y+(u.y+n.y)*tick}],stroke:col,sw:1.2,id:i.id});
       out.push({k:'text',p:{x:(A.x+B.x)/2+n.x*tm*0.35,y:(A.y+B.y)/2+n.y*tm*0.35},t:String(Math.round(L)),size:tm,fill:col,anchor:'middle',rot:textAngle(u),id:i.id});break;}
    }
  }
  const faces=o.autoDims?findFaces(m):[];const inFace=new Set(faces.flatMap(f=>f.wallIds));
  if(o.autoDims&&!off.has('dims')) for(const f of faces){const n=f.inner.length;for(let i=0;i<n;i++){const a=f.inner[i],b=f.inner[(i+1)%n];const L=dist(a,b);if(L<200) continue;const u={x:(b.x-a.x)/L,y:(b.y-a.y)/L},nn={x:-u.y,y:u.x};const d=tm*0.8;out.push({k:'text',p:{x:(a.x+b.x)/2+nn.x*d,y:(a.y+b.y)/2+nn.y*d},t:String(Math.round(L)),size:tm*0.85,fill:MUTED,anchor:'middle',rot:textAngle(u)});}}
  if(o.autoDims&&!off.has('dims')) for(const w of m.walls){if(inFace.has(w.id)) continue;const L=wallLength(w);if(L<200) continue;const u=wallDir(w),n={x:-u.y,y:u.x};const d=w.t/2+tm*0.9;const c={x:(w.a.x+w.b.x)/2+n.x*d,y:(w.a.y+w.b.y)/2+n.y*d};out.push({k:'text',p:c,t:String(Math.round(L)),size:tm*0.85,fill:w.id===o.selected?ACC:MUTED,anchor:'middle',rot:textAngle(u),id:w.id});}
  for(const r of o.roomLabels??[]){const ls=r.t.split('\n');ls.forEach((t,i)=>out.push({k:'text',p:{x:r.p.x,y:r.p.y+((ls.length-1)/2-i)*tm*1.25},t,size:tm,fill:INK,anchor:'middle',bold:true}));}
  return out;
}
const textAngle=(u:Pt)=>{let a=Math.atan2(u.y,u.x)*180/Math.PI;if(a>90) a-=180;if(a<=-90) a+=180;return a;};
export function modelBounds(m:DrawingModel):{minX:number;minY:number;maxX:number;maxY:number}|null{
  const pts:Pt[]=[];m.walls.forEach(w=>{pts.push(w.a,w.b);});m.items.forEach(i=>{if('a' in i){pts.push(i.a,i.b);}else if(i.type==='circle'){pts.push({x:i.p.x-i.r,y:i.p.y-i.r},{x:i.p.x+i.r,y:i.p.y+i.r});}else if(i.type==='rect'||i.type==='column'){pts.push(i.p,{x:i.p.x+i.w,y:i.p.y+i.h});}else if(i.type==='stair'){pts.push(i.p,{x:i.p.x+i.l,y:i.p.y+i.w});}else if(i.type==='route'){pts.push(...i.pts);}else if(i.type==='furn'){const r=Math.hypot(i.w,i.d)/2;pts.push({x:i.p.x-r,y:i.p.y-r},{x:i.p.x+r,y:i.p.y+r});}else pts.push((i as any).p);});
  if(!pts.length) return null;return bbox(pts);
}
export function faceLabelPoint(f:Face):Pt{return centroid(f.inner);}
/** Чертёж ось Y вверх → SVG ось Y вниз. */
export function primsToSvg(ps:DPrim[],b:{minX:number;minY:number;maxX:number;maxY:number},pad:number,pxPerMm:number,title?:string):string{
  const W=b.maxX-b.minX+2*pad,H=b.maxY-b.minY+2*pad;const tx=(p:Pt)=>`${(p.x-b.minX+pad).toFixed(2)},${(b.maxY-p.y+pad).toFixed(2)}`;const swK=1/pxPerMm;
  const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const body=ps.map(p=>{
    if(p.k==='poly') return`<${p.close?'polygon':'polyline'} points="${p.pts.map(tx).join(' ')}" fill="${p.fill??'none'}"${p.stroke?` stroke="${p.stroke}" stroke-width="${((p.sw??1)*swK).toFixed(2)}"${p.dash?` stroke-dasharray="${(7*swK).toFixed(1)} ${(5*swK).toFixed(1)}"`:''}`:''}/>`;
    if(p.k==='circle') return`<circle cx="${(p.c.x-b.minX+pad).toFixed(2)}" cy="${(b.maxY-p.c.y+pad).toFixed(2)}" r="${p.r}" fill="${p.fill??'none'}" stroke="${p.stroke??INK}" stroke-width="${((p.sw??1)*swK).toFixed(2)}"/>`;
    const X=p.p.x-b.minX+pad,Y=b.maxY-p.p.y+pad;return`<text x="${X.toFixed(2)}" y="${Y.toFixed(2)}" font-size="${p.size.toFixed(1)}" font-family="Onest,Arial,sans-serif"${p.bold?' font-weight="600"':''} fill="${p.fill??INK}" text-anchor="${p.anchor??'start'}" dominant-baseline="middle"${p.rot?` transform="rotate(${(-p.rot).toFixed(2)} ${X.toFixed(2)} ${Y.toFixed(2)})"`:''}>${esc(p.t)}</text>`;
  }).join('');
  return`<svg xmlns="http://www.w3.org/2000/svg" width="${(W*pxPerMm).toFixed(0)}" height="${(H*pxPerMm).toFixed(0)}" viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}">${title?`<title>${esc(title)}</title>`:''}<rect width="100%" height="100%" fill="#fff"/>${body}</svg>`;
}
/** Подбор стандартного масштаба, чтобы чертёж поместился на листе. */
export const SHEETS={A4:{w:210,h:297},A3:{w:297,h:420}} as const;
export const SCALES=[10,20,25,50,75,100,150,200,250,500,1000];
export function fitScale(wMm:number,hMm:number,sheet:{w:number;h:number},margin=15,titleH=28):{denom:number;landscape:boolean}{
  for(const denom of SCALES){
    if(wMm/denom<=sheet.h-2*margin&&hMm/denom<=sheet.w-2*margin-titleH) return{denom,landscape:true};
    if(wMm/denom<=sheet.w-2*margin&&hMm/denom<=sheet.h-2*margin-titleH) return{denom,landscape:false};
  }
  return{denom:Math.ceil(Math.max(wMm,hMm)/Math.min(sheet.w,sheet.h)/1000)*1000||1000,landscape:wMm>hMm};
}
/** Развёртка стен помещения: стены выкладываются в ряд, с размерами. */
export function elevationModel(walls:number[],height:number,name:string):DrawingModel{
  const m=emptyModel();let x=0;const H=height*1000;walls.forEach((L0,i)=>{const L=L0*1000;
    m.items.push({id:uid(),type:'rect',p:{x,y:0},w:L,h:H,layer:'finish'},{id:uid(),type:'dim',a:{x,y:0},b:{x:x+L,y:0},off:-300,layer:'dims'},{id:uid(),type:'text',p:{x:x+100,y:H+150},text:`${name} · ${i+1}`,layer:'notes'});x+=L;});
  if(walls.length) m.items.push({id:uid(),type:'dim',a:{x,y:0},b:{x,y:H},off:-300,layer:'dims'});return m;
}
/** Поиск элемента под точкой. Сначала мелкие объекты, потом проёмы, затем стены. */
export function hitTest(m:DrawingModel,q:Pt,tol:number):string|null{
  const off=new Set(m.layerOff),locked=new Set(m.layerLocked);const usable=(l:Layer)=>!off.has(l)&&!locked.has(l);
  for(let i=m.items.length-1;i>=0;i--){const it=m.items[i];if(!usable(it.layer)) continue;
    switch(it.type){
      case'line':case'dim':if(projectOnSegment(q,it.a,it.b).d<tol) return it.id;break;
      case'text':if(dist(q,it.p)<tol*3) return it.id;break;
      case'circle':if(Math.abs(dist(q,it.p)-it.r)<tol||dist(q,it.p)<tol) return it.id;break;
      case'rect':if(q.x>=it.p.x-tol&&q.x<=it.p.x+it.w+tol&&q.y>=it.p.y-tol&&q.y<=it.p.y+it.h+tol) return it.id;break;
      case'column':if(Math.abs(q.x-it.p.x)<=it.w/2+tol&&Math.abs(q.y-it.p.y)<=it.h/2+tol) return it.id;break;
      case'stair':{const a=it.rot*Math.PI/180,dx=q.x-it.p.x,dy=q.y-it.p.y,x=dx*Math.cos(a)+dy*Math.sin(a),y=-dx*Math.sin(a)+dy*Math.cos(a);if(x>=-tol&&x<=it.l+tol&&y>=-tol&&y<=it.w+tol) return it.id;break;}
      case'symbol':if(dist(q,it.p)<Math.max(tol,250)) return it.id;break;
      case'furn':{const a=it.rot*Math.PI/180,dx=q.x-it.p.x,dy=q.y-it.p.y,x=dx*Math.cos(a)+dy*Math.sin(a),y=-dx*Math.sin(a)+dy*Math.cos(a);if(Math.abs(x)<=it.w/2+tol&&Math.abs(y)<=it.d/2+tol) return it.id;break;}
      case'route':for(let k=1;k<it.pts.length;k++) if(projectOnSegment(q,it.pts[k-1],it.pts[k]).d<Math.max(tol,60)) return it.id;break;
    }
  }
  if(usable('openings')) for(const o of m.openings){const w=m.walls.find(x=>x.id===o.wallId);if(!w) continue;const u=wallDir(w);const c={x:w.a.x+u.x*o.pos,y:w.a.y+u.y*o.pos};if(dist(q,c)<Math.max(o.width/2,tol)) return o.id;}
  if(usable('walls')){let best:string|null=null,bd=Infinity;for(const w of m.walls){const d=projectOnSegment(q,w.a,w.b).d;if(d<w.t/2+tol&&d<bd){bd=d;best=w.id;}}if(best) return best;}
  return null;
}
/** Перевод результата калькулятора (мм) в элементы чертежа. */
export function primsToItems(prims:{k:string;[x:string]:any}[],ox=0,oy=0,layer:Layer='notes'):Item[]{
  const out:Item[]=[];for(const p of prims){
    if(p.k==='line') out.push({id:uid(),type:'line',a:{x:p.a[0]+ox,y:p.a[1]+oy},b:{x:p.b[0]+ox,y:p.b[1]+oy},layer});
    else if(p.k==='circle') out.push({id:uid(),type:'circle',p:{x:p.c[0]+ox,y:p.c[1]+oy},r:p.r,layer});
    else if(p.k==='text') out.push({id:uid(),type:'text',p:{x:p.p[0]+ox,y:p.p[1]+oy},text:p.t,layer});
  }return out;
}

/** Внутренний (чистовой) размер стены: ребро контура помещения вдоль этой стены. */
export function innerLength(w:Wall,faces:Face[]):number|null{
  const c={x:(w.a.x+w.b.x)/2,y:(w.a.y+w.b.y)/2},u=wallDir(w);let best:number|null=null,bd=Infinity;
  for(const f of faces){if(!f.wallIds.includes(w.id)) continue;const n=f.inner.length;for(let i=0;i<n;i++){const a=f.inner[i],b=f.inner[(i+1)%n],L=dist(a,b);if(L<1) continue;const cr=Math.abs((b.x-a.x)*u.y-(b.y-a.y)*u.x)/L;if(cr>1e-3) continue;const d=projectOnSegment(c,a,b).d;if(d<bd){bd=d;best=L;}}}
  return best;
}

/** Стена без наложения: участки, уже занятые соосной стеной, не дублируются. */
export function addWallSmart(m:DrawingModel,a:Pt,b:Pt,t?:number):DrawingModel{
  const L=dist(a,b);if(L<1) return m;const u={x:(b.x-a.x)/L,y:(b.y-a.y)/L};const cov:[number,number][]=[];
  for(const w of m.walls){const d1=Math.abs((w.a.x-a.x)*u.y-(w.a.y-a.y)*u.x),d2=Math.abs((w.b.x-a.x)*u.y-(w.b.y-a.y)*u.x);if(d1>5||d2>5) continue;
    const s1=(w.a.x-a.x)*u.x+(w.a.y-a.y)*u.y,s2=(w.b.x-a.x)*u.x+(w.b.y-a.y)*u.y;cov.push([Math.max(0,Math.min(s1,s2)),Math.min(L,Math.max(s1,s2))]);}
  cov.sort((x,y)=>x[0]-y[0]);let cur=0;let out=m;
  for(const[c0,c1] of cov){if(c1<=c0) continue;if(c0-cur>20) out=addWall(out,{x:a.x+u.x*cur,y:a.y+u.y*cur},{x:a.x+u.x*c0,y:a.y+u.y*c0},t);cur=Math.max(cur,c1);}
  if(L-cur>20) out=addWall(out,{x:a.x+u.x*cur,y:a.y+u.y*cur},b,t);return out;
}
export interface RoomRect{w:number;h:number;t:number;inner:boolean;anchor:Pt|null;dir:{x:1|-1;y:1|-1}}
/** Габарит по осям стен для комнаты с размерами «в чистоте» или по осям. */
export const roomRectSize=(r:RoomRect)=>({cw:r.w+(r.inner?r.t:0),ch:r.h+(r.inner?r.t:0)});
/** Куда пристроить комнату от угла: в четверть, где меньше всего занято существующими помещениями. */
export function bestDir(m:DrawingModel,anchor:Pt,cw:number,ch:number):{x:1|-1;y:1|-1}{
  const faces=findFaces(m);let best:{x:1|-1;y:1|-1}={x:1,y:-1},bs=Infinity;
  for(const dx of[1,-1] as const) for(const dy of[-1,1] as const){let sc=0;const c={x:anchor.x+dx*cw/2,y:anchor.y+dy*ch/2};
    for(const f of faces){if(pointInPolygon(c,f.center)) sc+=1e9;const b=bbox(f.center);const ox=Math.max(0,Math.min(b.maxX,Math.max(anchor.x,anchor.x+dx*cw))-Math.max(b.minX,Math.min(anchor.x,anchor.x+dx*cw)));const oy=Math.max(0,Math.min(b.maxY,Math.max(anchor.y,anchor.y+dy*ch))-Math.max(b.minY,Math.min(anchor.y,anchor.y+dy*ch)));sc+=ox*oy;}
    for(const w of m.walls){const mid={x:(w.a.x+w.b.x)/2,y:(w.a.y+w.b.y)/2};if(Math.abs(mid.x-c.x)<cw/2-10&&Math.abs(mid.y-c.y)<ch/2-10) sc+=1e6;}
    if(sc<bs){bs=sc;best={x:dx,y:dy};}}
  return best;
}
/** Прямоугольная комната по размерам: свободно справа от плана или от выбранного угла. Возвращает модель и центр комнаты. */
export function addRoomRect(m:DrawingModel,r:RoomRect):{model:DrawingModel;center:Pt;corners:Pt[]}{
  const{cw,ch}=roomRectSize(r);let o:Pt;let dir=r.dir;
  if(r.anchor) o=r.anchor;else{const b=modelBounds(m);o=b?{x:Math.round((b.maxX+1500)/10)*10,y:b.maxY}:{x:0,y:ch};dir={x:1,y:-1};}
  const c=[o,{x:o.x+dir.x*cw,y:o.y},{x:o.x+dir.x*cw,y:o.y+dir.y*ch},{x:o.x,y:o.y+dir.y*ch}].map(RP);
  let n=m;for(let i=0;i<4;i++) n=addWallSmart(n,c[i],c[(i+1)%4],r.t);
  return{model:n,center:{x:o.x+dir.x*cw/2,y:o.y+dir.y*ch/2},corners:c};
}
/** Угол стен рядом с точкой: концы стен и пересечения. */
export function nearestCorner(m:DrawingModel,q:Pt,tol:number):Pt|null{
  let best:Pt|null=null,bd=tol;for(const w of m.walls) for(const p of[w.a,w.b]){const d=dist(p,q);if(d<bd){bd=d;best=p;}}
  for(const f of findFaces(m)) for(const p of f.center){const d=dist(p,q);if(d<bd){bd=d;best=RP(p);}}return best;
}
