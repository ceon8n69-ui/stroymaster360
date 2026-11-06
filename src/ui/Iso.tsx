// Изометрия строится из настоящих размеров: контуров помещений или стен чертежа.
import React from 'react';
import {Pt} from '../core/geometry';
import {Wall,findFaces,emptyModel} from '../core/drawing';
const K=Math.cos(Math.PI/6);
const iso=(x:number,y:number,z:number)=>({x:(x-y)*K,y:(x+y)*0.5-z});
interface Seg{a:Pt;b:Pt;t:number;h:number}
export function IsoView({walls,floors,height=2.7,className,marker}:{walls?:Wall[];floors?:Pt[][];height?:number;className?:string;marker?:boolean}){
  const segs:Seg[]=[];const fl:Pt[][]=[];
  const cut=Math.min(height,1.05); // разрез как на макете: стены срезаны, чтобы был виден пол
  if(walls?.length){walls.forEach(w=>segs.push({a:{x:w.a.x/1000,y:w.a.y/1000},b:{x:w.b.x/1000,y:w.b.y/1000},t:Math.max(w.t,60)/1000,h:cut}));
    for(const f of findFaces({...emptyModel(),walls})) fl.push(f.center.map(p=>({x:p.x/1000,y:p.y/1000})));}
  else if(floors?.length){let cx=0;for(const f of floors){const minx=Math.min(...f.map(p=>p.x)),miny=Math.min(...f.map(p=>p.y)),w=Math.max(...f.map(p=>p.x))-minx;const pl=f.map(p=>({x:p.x-minx+cx,y:p.y-miny}));fl.push(pl);pl.forEach((a,i)=>segs.push({a,b:pl[(i+1)%pl.length],t:0.12,h:cut}));cx+=w+0.25;}}
  if(!segs.length) return null;
  const quads:{pts:Pt[];fill:string;depth:number;stroke?:string}[]=[];
  for(const s of segs){const L=Math.hypot(s.b.x-s.a.x,s.b.y-s.a.y)||1;const nx=-(s.b.y-s.a.y)/L*s.t/2,ny=(s.b.x-s.a.x)/L*s.t/2;
    const c=[{x:s.a.x+nx,y:s.a.y+ny},{x:s.b.x+nx,y:s.b.y+ny},{x:s.b.x-nx,y:s.b.y-ny},{x:s.a.x-nx,y:s.a.y-ny}];
    const depth=(s.a.x+s.b.x+s.a.y+s.b.y)/2;
    c.forEach((p,i)=>{const q=c[(i+1)%4];const ex=q.x-p.x,ey=q.y-p.y;const facing=(ex*1-ey*1);const light=ex===0?'#F4F2EE':(facing>0?'#E4E1DA':'#F8F7F3');
      quads.push({pts:[iso(p.x,p.y,0),iso(q.x,q.y,0),iso(q.x,q.y,s.h),iso(p.x,p.y,s.h)],fill:light,depth:depth+(p.x+q.x+p.y+q.y)/4*0.01,stroke:'#B9B5AC'});});
    quads.push({pts:c.map(p=>iso(p.x,p.y,s.h)),fill:'#2F3238',depth:depth+0.5});
  }
  quads.sort((a,b)=>a.depth-b.depth);
  const floorPolys=fl;
  const all=quads.flatMap(q=>q.pts);const minX=Math.min(...all.map(p=>p.x)),maxX=Math.max(...all.map(p=>p.x)),minY=Math.min(...all.map(p=>p.y)),maxY=Math.max(...all.map(p=>p.y));const pad=.3;
  const sw=(maxX-minX)/500;
  return <svg className={`static ${className??''}`} viewBox={`${minX-pad} ${minY-pad} ${maxX-minX+2*pad} ${maxY-minY+2*pad}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="3D">
    <defs><linearGradient id="wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F6A56A"/><stop offset="1" stopColor="#D9733A"/></linearGradient></defs>
    {floorPolys.map((f,i)=><polygon key={i} points={f.map(p=>{const q=iso(p.x,p.y,0);return`${q.x},${q.y}`;}).join(' ')} fill="url(#wood)"/>)}
    {quads.map((q,i)=><polygon key={i} points={q.pts.map(p=>`${p.x},${p.y}`).join(' ')} fill={q.fill} stroke={q.stroke} strokeWidth={q.stroke?sw:0} strokeLinejoin="round"/>)}
  </svg>;
}
/** Вертикальные штрихи как на референсе. Значения — настоящие, подсветка — максимум. */
export function TickChart({values,labels,height=112,hi}:{values:number[];labels?:string[];height?:number;hi?:number}){
  const max=Math.max(...values,1);const hiIdx=hi??values.indexOf(max);
  return <div><div className="flex items-end gap-[3px] w-full" style={{height}} >{values.map((v,i)=><div key={i} className="flex-1 min-w-0 rounded-full" style={{height:`${Math.max(8,v/max*100)}%`,background:v>0?(i===hiIdx?'linear-gradient(180deg,#F4660F,#F7C744)':'#F7C744'):'#E3E1DB'}}/>)}</div>
   {labels&&<div className="flex justify-between text-[12px] text-mute mt-2">{labels.map((l,i)=><span key={i}>{l}</span>)}</div>}</div>;
}
