// Геометрическое ядро. Функции не зависят от единиц — лишь бы координаты были в одних и тех же.
export interface Pt{x:number;y:number}
export const dist=(a:Pt,b:Pt)=>Math.hypot(a.x-b.x,a.y-b.y);
export const r3=(v:number)=>Math.round(v*1000)/1000;
/** Знаковая площадь по формуле Гаусса (шнурования). */
export function signedArea(p:Pt[]):number{
  let s=0; for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length]; s+=a.x*b.y-b.x*a.y;} return s/2;
}
export const polygonArea=(p:Pt[])=>Math.abs(signedArea(p));
export function perimeter(p:Pt[]):number{ let s=0; for(let i=0;i<p.length;i++) s+=dist(p[i],p[(i+1)%p.length]); return s; }
export const edgeLengths=(p:Pt[])=>p.map((a,i)=>dist(a,p[(i+1)%p.length]));
export function centroid(p:Pt[]):Pt{
  const A=signedArea(p); if(Math.abs(A)<1e-12){const n=p.length||1;return{x:p.reduce((s,q)=>s+q.x,0)/n,y:p.reduce((s,q)=>s+q.y,0)/n};}
  let cx=0,cy=0; for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],c=a.x*b.y-b.x*a.y;cx+=(a.x+b.x)*c;cy+=(a.y+b.y)*c;}
  return{x:cx/(6*A),y:cy/(6*A)};
}
export function bbox(p:Pt[]){ const xs=p.map(q=>q.x),ys=p.map(q=>q.y);
  return{minX:Math.min(...xs),minY:Math.min(...ys),maxX:Math.max(...xs),maxY:Math.max(...ys)}; }
function orient(a:Pt,b:Pt,c:Pt){return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);}
export function segmentsCross(a:Pt,b:Pt,c:Pt,d:Pt):boolean{
  const o1=orient(a,b,c),o2=orient(a,b,d),o3=orient(c,d,a),o4=orient(c,d,b);
  return ((o1>0&&o2<0)||(o1<0&&o2>0))&&((o3>0&&o4<0)||(o3<0&&o4>0));
}
export function isSelfIntersecting(p:Pt[]):boolean{
  const n=p.length;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    if(j===i||(j+1)%n===i||(i+1)%n===j) continue;
    if(segmentsCross(p[i],p[(i+1)%n],p[j],p[(j+1)%n])) return true;
  } return false;
}
export function pointInPolygon(q:Pt,p:Pt[]):boolean{
  let c=false; for(let i=0,j=p.length-1;i<p.length;j=i++){
    if((p[i].y>q.y)!==(p[j].y>q.y)&&q.x<(p[j].x-p[i].x)*(q.y-p[i].y)/(p[j].y-p[i].y)+p[i].x) c=!c;
  } return c;
}
export function projectOnSegment(q:Pt,a:Pt,b:Pt){
  const dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy;
  const t=l2===0?0:Math.max(0,Math.min(1,((q.x-a.x)*dx+(q.y-a.y)*dy)/l2));
  const pt={x:a.x+t*dx,y:a.y+t*dy};
  return{pt,t,d:dist(q,pt)};
}
/** Обход «длина и поворот»: у каждой стены — длина и угол поворота к следующей (влево +). */
export interface WalkSeg{len:number;turn:number}
export function walkToPoints(segs:WalkSeg[]):{pts:Pt[];closure:number}{
  let x=0,y=0,h=0; const pts:Pt[]=[{x:0,y:0}];
  segs.forEach((s,i)=>{ x+=s.len*Math.cos(h*Math.PI/180); y+=s.len*Math.sin(h*Math.PI/180); h+=s.turn;
    if(i<segs.length-1) pts.push({x:r3(x)===0?0:x,y:r3(y)===0?0:y}); });
  return{pts,closure:Math.hypot(x,y)};
}
/** Треугольник однозначно определяется тремя сторонами. */
export function triangleFromSides(a:number,b:number,c:number):Pt[]|null{
  if(a<=0||b<=0||c<=0||a+b<=c||a+c<=b||b+c<=a) return null;
  const x=(a*a+c*c-b*b)/(2*a); const y=Math.sqrt(Math.max(0,c*c-x*x));
  return[{x:0,y:0},{x:a,y:0},{x,y}];
}
export type ShapeTemplate='L'|'U'|'trapezoid'|'triangle'|'niche'|'bump';
export const TEMPLATE_PARAMS:Record<ShapeTemplate,{key:string;label:string;def:number}[]>={
  L:[{key:'a',label:'Длина A',def:5},{key:'b',label:'Ширина B',def:4},{key:'c',label:'Вырез по длине C',def:2},{key:'d',label:'Вырез по ширине D',def:1.5}],
  U:[{key:'a',label:'Общая длина A',def:6},{key:'b',label:'Общая ширина B',def:4},{key:'c',label:'Левое крыло C',def:2},{key:'d',label:'Правое крыло D',def:2},{key:'e',label:'Глубина выреза E',def:2}],
  trapezoid:[{key:'a',label:'Нижнее основание A',def:5},{key:'b',label:'Верхнее основание B',def:3},{key:'h',label:'Расстояние между основаниями H',def:3},{key:'s',label:'Смещение верхнего основания S',def:1}],
  triangle:[{key:'a',label:'Сторона A',def:3},{key:'b',label:'Сторона B',def:4},{key:'c',label:'Сторона C',def:5}],
  niche:[{key:'a',label:'Длина A',def:5},{key:'b',label:'Ширина B',def:4},{key:'w',label:'Ширина ниши W',def:1.2},{key:'d',label:'Глубина ниши D',def:0.6},{key:'o',label:'Отступ ниши от угла O',def:1.5}],
  bump:[{key:'a',label:'Длина A',def:5},{key:'b',label:'Ширина B',def:4},{key:'w',label:'Ширина выступа W',def:0.8},{key:'d',label:'Глубина выступа D',def:0.4},{key:'o',label:'Отступ выступа от угла O',def:1.5}],
};
export function templatePoints(t:ShapeTemplate,p:Record<string,number>):Pt[]|null{
  const{a,b,c,d,e,h,s,w,o}=p;
  switch(t){
    case'L': if(!(a>0&&b>0&&c>0&&d>0&&c<a&&d<b)) return null;
      return[{x:0,y:0},{x:a,y:0},{x:a,y:b-d},{x:a-c,y:b-d},{x:a-c,y:b},{x:0,y:b}];
    case'U': if(!(a>0&&b>0&&c>0&&d>0&&e>0&&c+d<a&&e<b)) return null;
      return[{x:0,y:0},{x:a,y:0},{x:a,y:b},{x:a-d,y:b},{x:a-d,y:b-e},{x:c,y:b-e},{x:c,y:b},{x:0,y:b}];
    case'trapezoid': if(!(a>0&&b>0&&h>0)) return null;
      return[{x:0,y:0},{x:a,y:0},{x:(s||0)+b,y:h},{x:s||0,y:h}];
    case'triangle': return triangleFromSides(a,b,c);
    case'niche': if(!(a>0&&b>0&&w>0&&d>0&&o>=0&&o+w<=a)) return null;
      return[{x:0,y:0},{x:o,y:0},{x:o,y:-d},{x:o+w,y:-d},{x:o+w,y:0},{x:a,y:0},{x:a,y:b},{x:0,y:b}];
    case'bump': if(!(a>0&&b>0&&w>0&&d>0&&d<b&&o>=0&&o+w<=a)) return null;
      return[{x:0,y:0},{x:o,y:0},{x:o,y:d},{x:o+w,y:d},{x:o+w,y:0},{x:a,y:0},{x:a,y:b},{x:0,y:b}];
  }
}
/** Убирает повторы и вершины на одной прямой. */
export function simplifyPolygon(p:Pt[],eps=1e-6):Pt[]{
  let q=p.filter((a,i)=>dist(a,p[(i+1)%p.length])>eps);
  return q.filter((b,i)=>{const a=q[(i-1+q.length)%q.length],c=q[(i+1)%q.length];
    const cr=(b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x); const dot=(b.x-a.x)*(c.x-b.x)+(b.y-a.y)*(c.y-b.y);
    return Math.abs(cr)>eps*Math.max(1,dist(a,b)*dist(b,c))||dot<0;});
}
/** Смещает контур: по каждому ребру своя величина. d>0 — внутрь для контура против часовой стрелки. */
export function offsetPolygon(p:Pt[],d:number[]|number):Pt[]{
  const n=p.length; const off=(i:number)=>typeof d==='number'?d:d[i];
  const lines=p.map((a,i)=>{const b=p[(i+1)%n];const l=dist(a,b)||1;const nx=-(b.y-a.y)/l,ny=(b.x-a.x)/l;
    return{a:{x:a.x+nx*off(i),y:a.y+ny*off(i)},dx:(b.x-a.x)/l,dy:(b.y-a.y)/l};});
  return p.map((v,i)=>{const L1=lines[(i-1+n)%n],L2=lines[i];
    const den=L1.dx*L2.dy-L1.dy*L2.dx;
    if(Math.abs(den)<1e-9) return{x:L2.a.x,y:L2.a.y};
    const t=((L2.a.x-L1.a.x)*L2.dy-(L2.a.y-L1.a.y)*L2.dx)/den;
    return{x:L1.a.x+t*L1.dx,y:L1.a.y+t*L1.dy};});
}
/** Контур против часовой стрелки, начало координат в левом нижнем углу. */
export function normalizePolygon(p:Pt[]):Pt[]{
  const q=signedArea(p)<0?[...p].reverse():[...p]; const b=bbox(q);
  return q.map(a=>({x:r3(a.x-b.minX),y:r3(a.y-b.minY)}));
}
/** Замкнуть обход: последняя стена идёт в начальную точку, поворот перед ней подгоняется. */
export function closeWalk(segs:WalkSeg[]):WalkSeg[]|null{
  const n=segs.length;if(n<3) return null;let x=0,y=0,h=0;
  for(let i=0;i<n-1;i++){x+=segs[i].len*Math.cos(h*Math.PI/180);y+=segs[i].len*Math.sin(h*Math.PI/180);if(i<n-2) h+=segs[i].turn;}
  const L=Math.hypot(x,y);if(L<1e-6) return null;const dir=Math.atan2(-y,-x)*180/Math.PI;
  const norm=(a:number)=>{let v=((a+180)%360+360)%360-180;if(v===-180) v=180;return v;};
  const prevTurn=norm(dir-h);const out=segs.map(s=>({...s}));out[n-2].turn=Math.round(prevTurn*100)/100;
  const sumOther=out.slice(0,n-1).reduce((s,q)=>s+q.turn,0);const total=sumOther>=0?360:-360;
  out[n-1]={len:Math.round(L*1000)/1000,turn:Math.round(norm(total-sumOther)*100)/100};return out;
}
