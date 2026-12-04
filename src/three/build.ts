// Построение 3D-сцены из модели чертежа. План: x вправо, y вверх (мм). Сцена: X = x, Z = −y, Y — высота (м).
import * as THREE from 'three';
import * as D from '../core/drawing';
import {Pt,dist,centroid} from '../core/geometry';
import {furnParts,furnDef,routeDef,DEVICE_Z,P3} from '../core/furniture';
export type Pick={t:'wall'|'opening'|'furn'|'sym'|'route'|'floor'|'ceil'|'node'|'ground';id?:string;face?:string;node?:Pt};
export const toW=(p:Pt,z=0)=>new THREE.Vector3(p.x/1000,z/1000,-p.y/1000);
export const toP=(v:THREE.Vector3):P3=>({x:Math.round(v.x*1000),y:Math.round(-v.z*1000),z:Math.round(v.y*1000)});
const BOX=new THREE.BoxGeometry(1,1,1);const EDGE=new THREE.EdgesGeometry(BOX);const SPH=new THREE.SphereGeometry(1,16,12);const CYL=new THREE.CylinderGeometry(1,1,1,10);
const mats=new Map<string,THREE.Material>();
export function mat(color:string,o:{glass?:boolean;emissive?:string;side?:THREE.Side;opacity?:number}={}):THREE.Material{
  const k=`${color}|${o.glass?1:0}|${o.emissive??''}|${o.side??0}|${o.opacity??1}`;let m=mats.get(k);
  if(!m){m=new THREE.MeshStandardMaterial({color,roughness:o.glass?.1:.85,metalness:0,transparent:!!o.glass||(o.opacity??1)<1,opacity:o.glass?.38:o.opacity??1,emissive:o.emissive?new THREE.Color(o.emissive):undefined,emissiveIntensity:o.emissive?.9:0,side:o.side??THREE.FrontSide,depthWrite:!o.glass});mats.set(k,m);}return m;
}
const LINE=new THREE.LineBasicMaterial({color:'#8E939B',transparent:true,opacity:.55});
/** Коробка с центром основания в (x,y,z) локально, размеры в метрах. */
function box(g:THREE.Object3D,cx:number,cy:number,cz:number,w:number,h:number,d:number,m:THREE.Material,edges=true,pick?:Pick){
  const me=new THREE.Mesh(BOX,m);me.scale.set(Math.max(w,.001),Math.max(h,.001),Math.max(d,.001));me.position.set(cx,cy+h/2,cz);if(pick) me.userData.pick=pick;g.add(me);
  if(edges&&w>.02&&h>.02&&d>.005){const l=new THREE.LineSegments(EDGE,LINE);l.scale.copy(me.scale);l.position.copy(me.position);g.add(l);}return me;
}
/** Отрезок трубы/кабеля между двумя точками. */
function tube(g:THREE.Object3D,a:THREE.Vector3,b:THREE.Vector3,r:number,m:THREE.Material,pick?:Pick){
  const L=a.distanceTo(b);if(L<1e-4) return;const me=new THREE.Mesh(CYL,m);me.scale.set(r,L,r);me.position.copy(a).add(b).multiplyScalar(.5);me.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize());if(pick) me.userData.pick=pick;g.add(me);
}
function ball(g:THREE.Object3D,p:THREE.Vector3,r:number,m:THREE.Material,pick?:Pick){const me=new THREE.Mesh(SPH,m);me.scale.setScalar(r);me.position.copy(p);if(pick) me.userData.pick=pick;g.add(me);return me;}
export interface BuildOpts{cut:number|null;ceilings:boolean;sel:string|null;surf?:{face:string;edge:number|null;kind:'floor'|'ceil'|'wall'}|null;faces:D.Face[];draft?:P3[];wallStart?:Pt|null;roomFaces?:Set<string>}
const nodeDeg=(m:D.DrawingModel,p:Pt)=>m.walls.reduce((s,w)=>s+(dist(w.a,p)<.5?1:0)+(dist(w.b,p)<.5?1:0),0);
/** Ближайшая стена к точке плана: для ориентации розеток и выключателей. */
export function nearestWall(m:D.DrawingModel,p:Pt):{w:D.Wall;d:number;n:Pt;s:number}|null{
  let best:{w:D.Wall;d:number;n:Pt;s:number}|null=null;
  for(const w of m.walls){const L=D.wallLength(w)||1;const u=D.wallDir(w);const s=Math.max(0,Math.min(L,(p.x-w.a.x)*u.x+(p.y-w.a.y)*u.y));const q={x:w.a.x+u.x*s,y:w.a.y+u.y*s};const d=dist(p,q);
    if(!best||d<best.d){let n={x:-u.y,y:u.x};if((p.x-q.x)*n.x+(p.y-q.y)*n.y<0) n={x:-n.x,y:-n.y};best={w,d,n,s};}}
  return best;
}
const SYM_FURN:Record<string,[string,number,number,number]>={bed:['bed2',1600,2000,1000],table:['table',1200,800,750],sofa:['sofa',2000,900,850],sink:['basin',500,400,850],toilet:['toilet',360,600,780],bath:['bath',1700,750,600],radiator:['radiator',800,100,500],boiler:['boiler',400,400,750]};
export function buildWorld(m:D.DrawingModel,o:BuildOpts):THREE.Group{
  const g=new THREE.Group();const H=m.defaultHeight/1000;const wallH=o.cut!=null?Math.min(o.cut,H):H;const off=new Set(m.layerOff);
  const wm=mat('#F3F0EA'),ws=mat('#FFB27A'),fm=mat('#E2CFAE'),fs=mat('#FFA766'),cm=mat('#FBFBF9',{side:THREE.DoubleSide}),frame=mat('#FFFFFF'),glass=mat('#BFE3F7',{glass:true}),door=mat('#B98D5F');
  // полы и потолки по контурам помещений
  for(const f of o.faces){
    const sh=new THREE.Shape(f.inner.map(p=>new THREE.Vector2(p.x/1000,p.y/1000)));const geo=new THREE.ShapeGeometry(sh);
    const hi=o.surf?.face===f.key;
    const fl=new THREE.Mesh(geo,hi&&o.surf?.kind==='floor'?fs:(o.roomFaces?.has(f.key)?fm:mat('#E8DCC6')));fl.rotation.x=-Math.PI/2;fl.position.y=.002;fl.userData.pick={t:'floor',face:f.key} as Pick;g.add(fl);
    if(o.ceilings){const ce=new THREE.Mesh(geo,hi&&o.surf?.kind==='ceil'?mat('#FFC9A0',{side:THREE.DoubleSide}):cm);ce.rotation.x=-Math.PI/2;ce.position.y=H-.002;ce.userData.pick={t:'ceil',face:f.key} as Pick;g.add(ce);}
    if(hi&&o.surf?.kind==='wall'&&o.surf.edge!=null){const n=f.inner.length,a=f.inner[o.surf.edge],b=f.inner[(o.surf.edge+1)%n];if(a&&b){const L=dist(a,b)/1000;const c=centroid(f.inner);const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};const toC={x:c.x-mid.x,y:c.y-mid.y};const l=Math.hypot(toC.x,toC.y)||1;
      const pl=new THREE.Mesh(new THREE.PlaneGeometry(L,wallH),mat('#FF8A3D',{opacity:.45,side:THREE.DoubleSide}));pl.position.copy(toW({x:mid.x+toC.x/l*6,y:mid.y+toC.y/l*6},wallH*500));pl.rotation.y=Math.atan2(b.y-a.y,b.x-a.x);g.add(pl);}}
  }
  // стены с проёмами
  if(!off.has('walls')) for(const w of m.walls){
    const L=D.wallLength(w);if(L<1) continue;const u=D.wallDir(w);const ang=Math.atan2(u.y,u.x);const t=w.t/1000;const sel=w.id===o.sel;const mm=sel?ws:(w.kind==='partition'?mat('#ECE8E0'):wm);
    const ea=nodeDeg(m,w.a)>1?w.t/2:0,eb=nodeDeg(m,w.b)>1?w.t/2:0;const pick:Pick={t:'wall',id:w.id};
    const seg=(s0:number,s1:number,z0:number,z1:number)=>{if(s1-s0<1||z1-z0<.001) return;const c={x:w.a.x+u.x*(s0+s1)/2,y:w.a.y+u.y*(s0+s1)/2};const me=box(g,0,0,0,(s1-s0)/1000,z1-z0,t,mm,true,pick);me.position.copy(toW(c,(z0+(z1-z0)/2)*1000));me.rotation.y=ang;const ln=g.children[g.children.length-1];if(ln!==me){ln.position.copy(me.position);ln.rotation.y=ang;}};
    const ops=m.openings.filter(x=>x.wallId===w.id).sort((a,b)=>a.pos-b.pos);let cur=-ea;
    for(const op of ops){const s0=op.pos-op.width/2,s1=op.pos+op.width/2;seg(cur,s0,0,wallH);const sill=(op.type==='door'?0:op.sill)/1000,top=Math.min((op.type==='door'?op.height:op.sill+op.height)/1000,H);
      if(sill>0) seg(s0,s1,0,Math.min(sill,wallH));if(top<wallH) seg(s0,s1,top,wallH);cur=Math.max(cur,s1);
      if(off.has('openings')) continue;
      // рама и полотно
      const c={x:w.a.x+u.x*op.pos,y:w.a.y+u.y*op.pos};const W=op.width/1000,hh=Math.min(top,wallH)-sill;if(hh<=.01) continue;const sl=op.id===o.sel;const fr=sl?ws:frame;const opick:Pick={t:'opening',id:op.id};
      const grp=new THREE.Group();grp.position.copy(toW(c,0));grp.rotation.y=ang;g.add(grp);
      box(grp,-W/2+.03,sill,0,.06,hh,t+.02,fr,false,opick);box(grp,W/2-.03,sill,0,.06,hh,t+.02,fr,false,opick);box(grp,0,sill+hh-.06,0,W,.06,t+.02,fr,false,opick);
      if(op.type==='window'){box(grp,0,sill,0,W,.04,t+.06,fr,false,opick);if(top<=wallH){const gl=box(grp,0,sill+.04,0,W-.1,hh-.1,.02,glass,false,opick);void gl;box(grp,0,sill,0,.05,hh,.05,fr,false,opick);}}
      else if(top<=wallH+.001){const s=op.flip?-1:1;const leaf=new THREE.Group();leaf.position.set(-W/2+.06,0,0);leaf.rotation.y=s*0.45;grp.add(leaf);box(leaf,(W-.12)/2,0,s*-.02,W-.12,hh-.07,.04,sl?ws:door,true,opick);const hnd=new THREE.Mesh(SPH,mat('#C9CED6'));hnd.scale.setScalar(.03);hnd.position.set(W-.2,1,s*-.06);leaf.add(hnd);}
    }
    seg(cur,L+eb,0,wallH);
    if(sel) for(const p of[w.a,w.b]) ball(g,toW(p,(wallH+.18)*1000),.13,mat('#F4660F'),{t:'node',node:p});
  }
  // элементы
  for(const it of m.items){
    if(off.has(it.layer)) continue;const sel=it.id===o.sel;
    if(it.type==='column'){box(g,it.p.x/1000,0,-it.p.y/1000,it.w/1000,wallH,it.h/1000,sel?ws:wm,true,{t:'sym',id:it.id});continue;}
    let fk:[string,number,number,number,number,number,string|undefined]|null=null;
    if(it.type==='furn') fk=[it.kind,it.w,it.d,it.h,it.z,it.rot,it.color];
    else if(it.type==='symbol'&&SYM_FURN[it.sym]){const s=SYM_FURN[it.sym];fk=[s[0],s[1],s[2],s[3],it.z??furnDef(s[0]).z??0,it.rot,undefined];}
    if(fk){const[kind,w,d,h,z,rot,color]=fk;const grp=new THREE.Group();grp.position.copy(toW(it.type==='furn'||it.type==='symbol'?it.p:{x:0,y:0},z));grp.rotation.y=rot*Math.PI/180;g.add(grp);const pick:Pick={t:it.type==='furn'?'furn':'sym',id:it.id};
      for(const p of furnParts(kind,w,d,h,color)) box(grp,p.x/1000,p.z/1000,-p.y/1000,p.w/1000,p.h/1000,p.d/1000,sel?mat('#FFB27A'):mat(p.c,{glass:p.glass}),!p.glass,pick);
      if(sel){const r=new THREE.Mesh(new THREE.RingGeometry(Math.hypot(w,d)/2000+.05,Math.hypot(w,d)/2000+.1,40),mat('#F4660F',{side:THREE.DoubleSide}));r.rotation.x=-Math.PI/2;r.position.y=.01-z/1000;grp.add(r);}
      continue;}
    if(it.type==='symbol'){
      const pick:Pick={t:'sym',id:it.id};const col=sel?'#F4660F':'#FFFFFF';
      if(it.sym==='lamp'||it.sym==='spot'){const z=(it.z&&it.z>0?it.z:m.defaultHeight)/1000;const p=toW(it.p,0);p.y=z-.02;const r=it.sym==='lamp'?.22:.06;const me=new THREE.Mesh(new THREE.CylinderGeometry(r,r*.8,.05,24),mat(sel?'#F4660F':'#FFF8E1',{emissive:sel?undefined:'#FFE8A3'}));me.position.copy(p);me.userData.pick=pick;g.add(me);
        if(it.sym==='lamp'){const cord=new THREE.Mesh(CYL,mat('#555'));cord.scale.set(.006,.12,.006);cord.position.set(p.x,z-.06+.06,p.z);g.add(cord);}continue;}
      if(it.sym==='riser'){const p=toW(it.p,0);tube(g,p,p.clone().setY(H),.055,mat(sel?'#F4660F':'#9AA3AD'),pick);continue;}
      const z=(it.z??DEVICE_Z[it.sym]??300)/1000;const nw=nearestWall(m,it.p);const ang=nw?Math.atan2(nw.n.y,nw.n.x):0;
      const grp=new THREE.Group();grp.position.copy(toW(it.p,z*1000));grp.rotation.y=ang-Math.PI/2;g.add(grp);
      const big=it.sym==='panel';const w=big?.4:it.sym==='socket2'||it.sym==='switch2'?.15:it.sym==='jbox'?.1:.085,h=big?.5:it.sym==='jbox'?.1:.085;
      box(grp,0,-h/2,-.008,w,h,.016,mat(col),true,pick);
      const dot=mat('#3A3D44');if(it.sym.startsWith('socket')){const n=it.sym==='socket2'?2:1;for(let k=0;k<n;k++){const cx=n===2?(k?.035:-.035):0;box(grp,cx-.012,-.006,-.018,.008,.012,.004,dot,false,pick);box(grp,cx+.012,-.006,-.018,.008,.012,.004,dot,false,pick);}}
      else if(it.sym.startsWith('switch')){const n=it.sym==='switch2'?2:1;for(let k=0;k<n;k++) box(grp,n===2?(k?.032:-.032):0,-.03,-.019,n===2?.055:.06,.06,.006,mat('#ECEFF3'),true,pick);}
      else if(it.sym==='lowv') box(grp,0,-.01,-.018,.02,.02,.004,mat('#7048E8'),false,pick);
      continue;}
    if(it.type==='route'&&it.pts.length>1){const rd=routeDef(it.kind);const mm=mat(sel?'#F4660F':rd.color);const r=it.kind==='sewer'?.025:it.kind==='water'||it.kind==='heat'?.012:.006;const pick:Pick={t:'route',id:it.id};
      const ps=it.pts.map(p=>toW(p,p.z));for(let k=1;k<ps.length;k++) tube(g,ps[k-1],ps[k],Math.max(r,sel?.012:r),mm,pick);for(const p of ps) ball(g,p,Math.max(r,.012)*1.4,mm,pick);continue;}
  }
  // черновик трассы и начало стены
  if(o.draft&&o.draft.length){const mm=mat('#F4660F');const ps=o.draft.map(p=>toW(p,p.z));for(let k=1;k<ps.length;k++) tube(g,ps[k-1],ps[k],.012,mm);for(const p of ps) ball(g,p,.03,mm);}
  if(o.wallStart) ball(g,toW(o.wallStart,20),.09,mat('#F4660F'));
  return g;
}
/** Освободить геометрии, созданные под конкретную модель (общие коробки и шары не трогаем). */
export function disposeWorld(g:THREE.Object3D){g.traverse(o=>{const me=o as THREE.Mesh;if(me.geometry&&me.geometry!==BOX&&me.geometry!==SPH&&me.geometry!==CYL&&me.geometry!==EDGE) me.geometry.dispose();});}
