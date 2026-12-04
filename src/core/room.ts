import {Pt,polygonArea,perimeter,isSelfIntersecting,bbox,centroid,edgeLengths,dist,signedArea} from './geometry';
export interface Opening{id:string;type:'window'|'door';name?:string;width:number;height:number;count:number;fromDrawing?:boolean;
  /** номер стены (0 — первая); null — стена не указана */ wall?:number|null;/** низ окна от пола, м */ sill?:number;/** глубина откоса, м */ depth?:number}
/** Поправка площади: короб, колонна, ниша, фартук. Знак + добавляет площадь к поверхности, − вычитает. */
export interface AreaAdj{id:string;name:string;surface:'walls'|'floor'|'ceiling';sign:1|-1;w:number;h:number;count:number;wall?:number|null}
export interface FloorLevel{id:string;name:string;area:number;rise:number;edge:number}
export type Ceiling={kind:'flat'}|{kind:'sloped';hLow:number;hHigh:number;axis:'x'|'y'};
export interface ExtraMeasure{id:string;kind:string;value:number;unit:string;note?:string}
export interface RoomShape{
  shape:'rect'|'poly';length:number;width:number;height:number;vertices:Pt[];
  ceiling:Ceiling;levels:FloorLevel[];openings:Opening[];adjust?:AreaAdj[];
}
export interface RoomMetrics{
  ok:boolean;errors:string[];floorArea:number;ceilingArea:number;perimeter:number;wallGross:number;
  openingsArea:number;wallNet:number;volume:number;doors:number;windows:number;openingsPerimeter:number;
  stepArea:number;wallLengths:number[];
  /** плинтус: периметр без ширины дверей */ plinth:number;/** площадь откосов (2 стороны + верх) × глубина */ slopesArea:number;
  /** по каждой стене: общая и чистая площадь */ wallGrossList:number[];wallNets:number[];/** площадь проёмов без указанной стены */ unassignedArea:number;
  cornersIn:number;cornersOut:number;
}
export type MetricKey='floorArea'|'ceilingArea'|'perimeter'|'wallGross'|'wallNet'|'openingsArea'|'volume'|'doors'|'windows'|'openingsPerimeter'|'plinth'|'slopesArea';
export const METRICS:{key:MetricKey;label:string;unit:string}[]=[
  {key:'floorArea',label:'Площадь пола',unit:'м²'},{key:'ceilingArea',label:'Площадь потолка',unit:'м²'},
  {key:'perimeter',label:'Периметр',unit:'м'},{key:'wallGross',label:'Общая площадь стен',unit:'м²'},
  {key:'openingsArea',label:'Площадь проёмов',unit:'м²'},{key:'wallNet',label:'Чистая площадь стен',unit:'м²'},
  {key:'volume',label:'Объём помещения',unit:'м³'},{key:'doors',label:'Количество дверей',unit:'шт'},
  {key:'windows',label:'Количество окон',unit:'шт'},{key:'openingsPerimeter',label:'Периметр проёмов (откосы)',unit:'м'},
  {key:'plinth',label:'Плинтус (периметр без дверей)',unit:'м'},{key:'slopesArea',label:'Площадь откосов',unit:'м²'},
];
const EMPTY:RoomMetrics={ok:false,errors:[],floorArea:0,ceilingArea:0,perimeter:0,wallGross:0,openingsArea:0,wallNet:0,volume:0,doors:0,windows:0,openingsPerimeter:0,stepArea:0,wallLengths:[],plinth:0,slopesArea:0,wallGrossList:[],wallNets:[],unassignedArea:0,cornersIn:0,cornersOut:0};
export function roomPolygon(r:RoomShape):Pt[]{
  return r.shape==='rect'?[{x:0,y:0},{x:r.length,y:0},{x:r.length,y:r.width},{x:0,y:r.width}]:r.vertices;
}
export function computeRoom(r:RoomShape):RoomMetrics{
  const errors:string[]=[]; const pts=roomPolygon(r);
  if(r.shape==='rect'){ if(!(r.length>0)) errors.push('Укажите длину больше нуля'); if(!(r.width>0)) errors.push('Укажите ширину больше нуля'); }
  else{
    if(pts.length<3) errors.push('Для контура нужно минимум 3 вершины');
    else if(isSelfIntersecting(pts)) errors.push('Стены контура пересекаются — проверьте координаты');
    else if(polygonArea(pts)<1e-6) errors.push('Контур не образует площадь');
    if(pts.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y))) errors.push('В координатах есть некорректные значения');
  }
  const sloped=r.ceiling?.kind==='sloped'?r.ceiling:null;
  if(sloped?(!(sloped.hLow>0)||!(sloped.hHigh>0)):!(r.height>0)) errors.push('Укажите высоту больше нуля');
  for(const o of r.openings||[]) if(!(o.width>0)||!(o.height>0)||!(o.count>=1)) errors.push('Проверьте размеры проёмов');
  if(errors.length) return{...EMPTY,errors};
  const A=polygonArea(pts),P=perimeter(pts),L=edgeLengths(pts);
  let gross=0,volume=0,ceil=A;const grossList:number[]=[];
  if(sloped){
    const b=bbox(pts);const key=sloped.axis; const min=key==='x'?b.minX:b.minY,max=key==='x'?b.maxX:b.maxY,span=max-min;
    const k=span>0?(sloped.hHigh-sloped.hLow)/span:0; const h=(p:Pt)=>sloped.hLow+k*(p[key]-min);
    // высота — линейная функция: стена — трапеция, объём — площадь × высота в центроиде
    pts.forEach((a,i)=>{const c=pts[(i+1)%pts.length];const g=dist(a,c)*(h(a)+h(c))/2;grossList.push(g);gross+=g;});
    volume=A*h(centroid(pts)); ceil=A*Math.sqrt(1+k*k);
  }else{ gross=P*r.height; volume=A*r.height; L.forEach(l=>grossList.push(l*r.height)); }
  let stepArea=0;
  for(const l of r.levels||[]){ if(l.area<0||l.area>A+1e-9){errors.push('Площадь уровня пола больше площади помещения');continue;}
    volume-=l.area*l.rise; stepArea+=Math.abs(l.rise)*Math.max(l.edge,0); }
  let oa=0,op=0,doors=0,windows=0,doorW=0,slopes=0,unassigned=0;const nets=[...grossList];const n=L.length;
  const wi=(w:number|null|undefined)=>w!=null&&Number.isInteger(w)&&w>=0&&w<n?w:null;
  for(const o of r.openings||[]){ const a=o.width*o.height*o.count;oa+=a; op+=(o.type==='door'?2*o.height+o.width:2*(o.width+o.height))*o.count;
    if(o.type==='door'){doors+=o.count;doorW+=o.width*o.count;} else windows+=o.count;
    if((o.depth??0)>0) slopes+=(2*o.height+o.width)*o.depth!*o.count;
    const w=wi(o.wall);if(w!=null) nets[w]-=a; else unassigned+=a; }
  let adjW=0,adjF=0,adjC=0;
  for(const x of r.adjust||[]){ if(!(x.w>0)||!(x.h>0)||!(x.count>=1)){errors.push('Проверьте размеры поправок');continue;}
    const a=x.sign*x.w*x.h*x.count;if(x.surface==='floor') adjF+=a;else if(x.surface==='ceiling') adjC+=a;else{adjW+=a;const w=wi(x.wall);if(w!=null) nets[w]+=a;} }
  if(oa>gross) errors.push('Площадь проёмов больше площади стен');
  if(volume<0) errors.push('Перепады пола дают отрицательный объём');
  if(gross-oa+adjW<0||A+adjF<0||ceil+adjC<0) errors.push('Поправки больше площади поверхности');
  if(errors.length) return{...EMPTY,errors};
  // углы: выпуклые изнутри — внутренние, вогнутые — внешние (нужен угловой профиль)
  const sa=signedArea(pts)>0?1:-1;let cin=0,cout=0;
  pts.forEach((b,i)=>{const a=pts[(i-1+n)%n],c=pts[(i+1)%n];const cr=((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x))*sa;if(cr>1e-9) cin++;else if(cr<-1e-9) cout++;});
  return{ok:true,errors:[],floorArea:A+adjF,ceilingArea:ceil+adjC,perimeter:P,wallGross:gross,openingsArea:oa,wallNet:gross-oa+adjW,volume,doors,windows,openingsPerimeter:op,stepArea,wallLengths:L,
    plinth:Math.max(P-doorW,0),slopesArea:slopes,wallGrossList:grossList,wallNets:nets.map(v=>Math.max(v,0)),unassignedArea:unassigned,cornersIn:cin,cornersOut:cout};
}
export const metricValue=(m:RoomMetrics,k:MetricKey)=>m[k] as number;
export {signedArea};
