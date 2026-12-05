import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useParams,useNavigate} from 'react-router-dom';
import * as THREE from 'three';
import {ChevronLeft,Undo2,Redo2,MousePointer2,Minus,DoorOpen,Square,Sofa,Plug,Cable,Hammer,Footprints,Rotate3d,Trash2,Copy,RotateCw,RotateCcw,Check,X,MoreHorizontal,Maximize,ClipboardList,PencilRuler,Layers} from 'lucide-react';
import {db,emptyRoom,newEstimate,newEstimateItem,now,saveRoom} from '../data/db';
import {Drawing,Room} from '../data/types';
import * as D from '../core/drawing';
import {Pt,dist,projectOnSegment,centroid} from '../core/geometry';
import {computeRoom} from '../core/room';
import {FURN,FURN_GROUPS,furnDef,ROUTES,routeDef,routeLength,autoRoute,DEVICE_Z,DEVICE_WORK,P3} from '../core/furniture';
import {Surf,surfLabel} from '../core/works';
import {saveDrawingModel,projectRooms,linkFace} from '../data/drawingSync';
import {buildWorld,disposeWorld,toW,toP,Pick,nearestWall} from '../three/build';
import {t,tr} from '../ui/i18n';
import {Sheet,NumField,TextField,Select,Notice,q,toast,confirmDlg} from '../ui/kit';
import {WorksPanel} from './Works';
type Tool='select'|'wall'|'door'|'window'|'dev'|'route'|'works';
type Hit={pick:Pick;point:THREE.Vector3;normal:THREE.Vector3|null}|null;
const DEVICES=['socket','socket2','switch','switch2','lamp','spot','lowv','jbox','panel'];
const COLORS=['#F4F1EA','#C8A27A','#8E9AAF','#4A4E57','#D8D2C4','#9DB39B','#C98B7B','#FFFFFF'];
const EYE=1.6;
export function Plan3D(){
  const{id}=useParams();const nav=useNavigate();
  const[doc,setDoc]=useState<Drawing|null>(null);const[h,setH]=useState<D.Hist<D.DrawingModel>|null>(null);const[rooms,setRooms]=useState<Room[]>([]);
  const[tool,setTool]=useState<Tool>('select');const[sel,setSel]=useState<string|null>(null);const[mode,setMode]=useState<'orbit'|'walk'>('orbit');
  const[cut,setCut]=useState(true);const[ceilings,setCeilings]=useState(false);const[sheet,setSheet]=useState<null|'furn'|'dev'|'route'|'more'|'spec'|'works'|'face'>(null);
  const[devKind,setDevKind]=useState('socket');const[stdZ,setStdZ]=useState(true);const[routeKind,setRouteKind]=useState('power');const[routeAuto,setRouteAuto]=useState(true);const[draft,setDraft]=useState<P3[]>([]);
  const[wallStart,setWallStart]=useState<Pt|null>(null);const[chainStart,setChainStart]=useState<Pt|null>(null);
  const[surf,setSurf]=useState<{face:string;edge:number|null;kind:'floor'|'ceil'|'wall'}|null>(null);const[faceName,setFaceName]=useState('');const[noGL,setNoGL]=useState(false);
  const hostRef=useRef<HTMLDivElement>(null);const three=useRef<any>(null);const hRef=useRef(h);hRef.current=h;const docRef=useRef<Drawing|null>(null);const dirty=useRef(false);const saveT=useRef<any>(null);
  const cam=useRef({target:new THREE.Vector3(),r:12,theta:-.6,phi:.95,x:0,z:0,yaw:0,pitch:-.05});const joy=useRef({x:0,y:0,active:false});const keys=useRef(new Set<string>());
  const pointers=useRef(new Map<number,{x:number;y:number}>());const gesture=useRef<any>(null);const modeRef=useRef(mode);modeRef.current=mode;
  const m=h?.present??null;
  const faces=useMemo(()=>m?D.findFaces(m):[],[m]);
  const roomFaces=useMemo(()=>new Set(rooms.filter(r=>r.drawingId===id&&r.faceKey).map(r=>r.faceKey!)),[rooms,id]);
  // ---- загрузка и сохранение ----
  useEffect(()=>{db.drawings.get(id!).then(async d=>{if(!d) return;setDoc(d);docRef.current=d;setH(D.hist(d.model));setRooms(await projectRooms(d.projectId));});},[id]);
  const persist=useCallback(async()=>{if(!dirty.current||!docRef.current||!hRef.current) return;dirty.current=false;const r=await saveDrawingModel(docRef.current,hRef.current.present);docRef.current=r.doc;if(r.roomsChanged) setRooms(await projectRooms(r.doc.projectId));},[]);
  const schedule=()=>{dirty.current=true;clearTimeout(saveT.current);saveT.current=setTimeout(persist,500);};
  const commit=(n:D.DrawingModel)=>{setH(c=>c?D.push(c,n):c);schedule();};
  const live=(n:D.DrawingModel)=>setH(c=>c?{...c,present:n}:c);
  const endDrag=(base:D.DrawingModel)=>{setH(c=>c?{past:[...c.past,base].slice(-100),present:c.present,future:[]}:c);schedule();};
  useEffect(()=>{const f=()=>{persist();};window.addEventListener('pagehide',f);document.addEventListener('visibilitychange',f);return()=>{window.removeEventListener('pagehide',f);document.removeEventListener('visibilitychange',f);clearTimeout(saveT.current);persist();};},[persist]);
  // ---- three.js ----
  const loaded=!!doc;
  useEffect(()=>{const host=hostRef.current;if(!host||!loaded) return;
    let renderer:THREE.WebGLRenderer;try{renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:false});}catch{setNoGL(true);return;}renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.setClearColor('#EEF0F3');host.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction='none';renderer.domElement.setAttribute('data-testid','p3d-canvas');
    const scene=new THREE.Scene();scene.fog=new THREE.Fog('#EEF0F3',40,120);const camera=new THREE.PerspectiveCamera(55,1,.05,400);camera.rotation.order='YXZ';
    scene.add(new THREE.HemisphereLight('#FFFFFF','#C9C4BA',1.7));scene.add(new THREE.AmbientLight('#FFFFFF',.55));const sun=new THREE.DirectionalLight('#FFFFFF',1.5);sun.position.set(6,12,8);scene.add(sun);const fill=new THREE.DirectionalLight('#FFF4E6',.5);fill.position.set(-8,6,-5);scene.add(fill);
    const grid=new THREE.GridHelper(80,160,'#D3D6DB','#E1E3E7');grid.position.y=-.001;scene.add(grid);
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(400,400),new THREE.MeshBasicMaterial({visible:false}));ground.rotation.x=-Math.PI/2;ground.userData.pick={t:'ground'};scene.add(ground);
    const st={renderer,scene,camera,world:null as THREE.Group|null,ground,need:true,raf:0,last:performance.now()};three.current=st;
    const resize=()=>{const r=host.getBoundingClientRect();renderer.setSize(r.width,r.height,false);renderer.domElement.style.width='100%';renderer.domElement.style.height='100%';camera.aspect=r.width/Math.max(r.height,1);camera.updateProjectionMatrix();st.need=true;};
    const ro=new ResizeObserver(resize);ro.observe(host);resize();
    const loop=(tm:number)=>{const dt=Math.min((tm-st.last)/1000,.1);st.last=tm;if(stepWalk(dt)) st.need=true;if(st.need){applyCam();renderer.render(scene,camera);st.need=false;}st.raf=requestAnimationFrame(loop);};st.raf=requestAnimationFrame(loop);
    return()=>{cancelAnimationFrame(st.raf);ro.disconnect();if(st.world){scene.remove(st.world);disposeWorld(st.world);}renderer.dispose();renderer.domElement.remove();three.current=null;};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[loaded]);
  const invalidate=()=>{if(three.current) three.current.need=true;};
  // пересборка мира при изменениях
  useEffect(()=>{const st=three.current;if(!st||!m) return;if(st.world){st.scene.remove(st.world);disposeWorld(st.world);}
    st.world=buildWorld(m,{cut:cut&&mode==='orbit'?1.1:null,ceilings:ceilings||mode==='walk',sel,surf,faces,draft,wallStart,roomFaces});st.scene.add(st.world);st.need=true;},[m,cut,ceilings,mode,sel,surf,faces,draft,wallStart,roomFaces]);
  // стартовый вид
  const fitView=useCallback(()=>{if(!m) return;const b=D.modelBounds(m);const c=cam.current;if(b){c.target.set((b.minX+b.maxX)/2000,0,-(b.minY+b.maxY)/2000);const asp=three.current?(three.current.camera as THREE.PerspectiveCamera).aspect:1;c.r=(Math.max((b.maxX-b.minX)/1000,(b.maxY-b.minY)/1000,3)*1.25+1.5)/Math.min(1,Math.max(asp,.45));}else{c.target.set(0,0,0);c.r=10;}c.theta=-.5;c.phi=.72;invalidate();},[m]);
  const fitted=useRef(false);useEffect(()=>{if(m&&three.current&&!fitted.current){fitted.current=true;fitView();}},[m,loaded,fitView]);
  function applyCam(){const st=three.current;if(!st) return;const c=cam.current;const camera=st.camera as THREE.PerspectiveCamera;
    if(modeRef.current==='orbit'){const s=Math.sin(c.phi);camera.position.set(c.target.x+c.r*s*Math.sin(c.theta),c.target.y+c.r*Math.cos(c.phi),c.target.z+c.r*s*Math.cos(c.theta));camera.lookAt(c.target);}
    else{camera.position.set(c.x,EYE,c.z);camera.rotation.set(c.pitch,c.yaw,0,'YXZ');}}
  // ---- прогулка: джойстик, клавиши, столкновения ----
  function blocked(x:number,z:number):boolean{const model=hRef.current?.present;if(!model) return false;const p={x:x*1000,y:-z*1000};
    for(const w of model.walls){const pr=projectOnSegment(p,w.a,w.b);if(pr.d>w.t/2+220) continue;const L=D.wallLength(w);const s=pr.t*L;
      const door=model.openings.find(o=>o.wallId===w.id&&o.type==='door'&&Math.abs(s-o.pos)<o.width/2-120);if(!door) return true;}return false;}
  function stepWalk(dt:number):boolean{if(modeRef.current!=='walk') return false;const c=cam.current;const k=keys.current;let fx=joy.current.y*-1,sx=joy.current.x;
    if(k.has('w')||k.has('arrowup')) fx+=1;if(k.has('s')||k.has('arrowdown')) fx-=1;if(k.has('a')) sx-=1;if(k.has('d')) sx+=1;if(k.has('arrowleft')) c.yaw+=1.6*dt;if(k.has('arrowright')) c.yaw-=1.6*dt;
    if(Math.abs(fx)<.05&&Math.abs(sx)<.05) return k.has('arrowleft')||k.has('arrowright');const sp=1.5*dt;const f={x:-Math.sin(c.yaw),z:-Math.cos(c.yaw)},r={x:Math.cos(c.yaw),z:-Math.sin(c.yaw)};
    const dx=(f.x*fx+r.x*sx)*sp,dz=(f.z*fx+r.z*sx)*sp;if(!blocked(c.x+dx,c.z+dz)){c.x+=dx;c.z+=dz;}else if(!blocked(c.x+dx,c.z)) c.x+=dx;else if(!blocked(c.x,c.z+dz)) c.z+=dz;return true;}
  useEffect(()=>{const kd=(e:KeyboardEvent)=>{if((e.target as HTMLElement)?.tagName==='INPUT') return;keys.current.add(e.key.toLowerCase());};const ku=(e:KeyboardEvent)=>keys.current.delete(e.key.toLowerCase());window.addEventListener('keydown',kd);window.addEventListener('keyup',ku);return()=>{window.removeEventListener('keydown',kd);window.removeEventListener('keyup',ku);};},[]);
  const enterWalk=()=>{if(!m) return;const c=cam.current;let p:Pt|null=null;const f=[...faces].sort((a,b)=>b.area-a.area)[0];if(f) p=centroid(f.inner);else{const b=D.modelBounds(m);if(b) p={x:(b.minX+b.maxX)/2,y:(b.minY+b.maxY)/2};}
    c.x=(p?.x??0)/1000;c.z=-(p?.y??0)/1000;c.yaw=c.theta;c.pitch=-.05;setMode('walk');invalidate();toast(t('Прогулка: джойстик слева — идти, проведите по экрану — осмотреться'));};
  // ---- выбор под пальцем ----
  const ray=(sx:number,sy:number)=>{const st=three.current;const r=st.renderer.domElement.getBoundingClientRect();const rc=new THREE.Raycaster();rc.setFromCamera(new THREE.Vector2((sx-r.left)/r.width*2-1,-((sy-r.top)/r.height)*2+1),st.camera);return rc;};
  const pickAt=(sx:number,sy:number,filter?:(p:Pick)=>boolean):Hit=>{const st=three.current;if(!st?.world) return null;const rc=ray(sx,sy);const hits=rc.intersectObjects([st.world,st.ground],true);
    for(const x of hits){let o:THREE.Object3D|null=x.object;while(o&&!o.userData.pick) o=o.parent;if(!o) continue;const pk=o.userData.pick as Pick;if(filter&&!filter(pk)) continue;
      const n=x.face?x.face.normal.clone().transformDirection(x.object.matrixWorld):null;return{pick:pk,point:x.point.clone(),normal:n};}return null;};
  const planeAt=(sx:number,sy:number,y=0)=>{const rc=ray(sx,sy);const v=new THREE.Vector3();return rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),-y),v)?v:null;};
  /** Грань и номер стены помещения под точкой на стене. */
  const wallSurf=(p:Pt,tol=80)=>{let best:{face:string;edge:number;d:number}|null=null;for(const f of faces){const n=f.inner.length;for(let i=0;i<n;i++){const d=projectOnSegment(p,f.inner[i],f.inner[(i+1)%n]).d;if(d<tol&&(!best||d<best.d)) best={face:f.key,edge:i,d};}}return best;};
  // ---- жесты ----
  const onDown=(e:React.PointerEvent)=>{(e.target as Element).setPointerCapture?.(e.pointerId);pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.current.size===2){const g=gesture.current;if(g?.type==='drag'&&g.moved) live(g.base);const[a,b]=[...pointers.current.values()];gesture.current={type:'pinch',d0:Math.hypot(a.x-b.x,a.y-b.y)||1,r0:cam.current.r,mid:{x:(a.x+b.x)/2,y:(a.y+b.y)/2}};return;}
    if(pointers.current.size>2) return;const x=e.clientX,y=e.clientY;
    if(tool==='select'&&m&&sel){const hit=pickAt(x,y);const pk=hit?.pick;
      if(pk?.t==='node'&&pk.node){gesture.current={type:'drag',what:'node',from:pk.node,base:m,start:{x,y},moved:false};return;}
      if(pk&&pk.id===sel&&hit){const fp=planeAt(x,y,0);gesture.current={type:'drag',what:pk.t,id:sel,base:m,start:{x,y},moved:false,grab:fp?toP(fp):null,hit:toP(hit.point)};return;}}
    gesture.current={type:'look',start:{x,y},last:{x,y},moved:false,button:e.button};};
  const onMove=(e:React.PointerEvent)=>{if(!pointers.current.has(e.pointerId)) return;pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});const g=gesture.current;if(!g) return;const c=cam.current;
    if(g.type==='pinch'){if(pointers.current.size<2) return;const[a,b]=[...pointers.current.values()];const d=Math.hypot(a.x-b.x,a.y-b.y)||1;const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
      if(modeRef.current==='orbit'){c.r=Math.max(1.5,Math.min(120,g.r0*g.d0/d));const st=three.current;const camera=st.camera as THREE.Camera;const right=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,0);right.y=0;right.normalize();const fwd=new THREE.Vector3(-right.z,0,right.x);const k=c.r*.0016;c.target.addScaledVector(right,-(mid.x-g.mid.x)*k).addScaledVector(fwd,(mid.y-g.mid.y)*k);}
      else{const step=(d/g.d0-1)*.08;g.d0=d;const nx=c.x-Math.sin(c.yaw)*step*10,nz=c.z-Math.cos(c.yaw)*step*10;if(!blocked(nx,nz)){c.x=nx;c.z=nz;}}
      g.mid=mid;invalidate();return;}
    const dx=e.clientX-g.start.x,dy=e.clientY-g.start.y;if(!g.moved&&Math.hypot(dx,dy)<7) return;g.moved=true;
    if(g.type==='look'){const ddx=e.clientX-g.last.x,ddy=e.clientY-g.last.y;g.last={x:e.clientX,y:e.clientY};
      if(modeRef.current==='orbit'){if(g.button===2||e.shiftKey){const camera=three.current.camera as THREE.Camera;const right=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,0);right.y=0;right.normalize();const fwd=new THREE.Vector3(-right.z,0,right.x);const k=c.r*.0016;c.target.addScaledVector(right,-ddx*k).addScaledVector(fwd,ddy*k);}else{c.theta-=ddx*.008;c.phi=Math.max(.12,Math.min(1.52,c.phi-ddy*.008));}}
      else{c.yaw-=ddx*.005;c.pitch=Math.max(-1.3,Math.min(1.3,c.pitch-ddy*.005));}invalidate();return;}
    if(g.type==='drag'&&m){const b:D.DrawingModel=g.base;
      if(g.what==='node'){const H=b.defaultHeight;const fp=planeAt(e.clientX,e.clientY,(H/1000)+.18);if(!fp) return;const p=toP(fp);const sn=D.snapPoint({...b,walls:b.walls.filter(w=>!(dist(w.a,g.from)<.5||dist(w.b,g.from)<.5))},p,180);live(D.moveNode(b,g.from,sn.p));return;}
      if(g.what==='wall'){const w=b.walls.find(x=>x.id===g.id);const fp=planeAt(e.clientX,e.clientY,0);if(!w||!fp||!g.grab) return;const p=toP(fp);const u=D.wallDir(w),n={x:-u.y,y:u.x};const s=Math.round(((p.x-g.grab.x)*n.x+(p.y-g.grab.y)*n.y)/10)*10;live(D.moveEl(b,w.id,n.x*s,n.y*s));return;}
      if(g.what==='furn'||g.what==='sym'){const it=b.items.find(x=>x.id===g.id);if(!it) return;
        if(it.type==='symbol'&&!['bed','table','sofa','sink','toilet','bath','radiator','boiler','riser'].includes(it.sym)&&it.sym!=='lamp'&&it.sym!=='spot'){const hit=pickAt(e.clientX,e.clientY,pk=>pk.t==='wall');if(!hit) return;const P=toP(hit.point.clone().addScaledVector(hit.normal??new THREE.Vector3(),.004));const nw=nearestWall(b,P);live({...b,items:b.items.map(x=>x.id===it.id?{...it,p:{x:P.x,y:P.y},z:stdZ&&DEVICE_Z[it.sym]!=null?it.z??DEVICE_Z[it.sym]:Math.round(P.z/10)*10,rot:nw?Math.round(Math.atan2(nw.w.b.y-nw.w.a.y,nw.w.b.x-nw.w.a.x)*180/Math.PI):it.rot}:x)});return;}
        const fp=planeAt(e.clientX,e.clientY,0);if(!fp||!g.grab) return;const p=toP(fp);const dx2=Math.round((p.x-g.grab.x)/10)*10,dy2=Math.round((p.y-g.grab.y)/10)*10;live(D.moveEl(b,it.id,dx2,dy2));return;}
      if(g.what==='opening'){const o=b.openings.find(x=>x.id===g.id);const w=o&&b.walls.find(x=>x.id===o.wallId);const fp=planeAt(e.clientX,e.clientY,(o?.type==='door'?1:((o?.sill??800)+(o?.height??1000)/2)/1000));if(!o||!w||!fp) return;const p=toP(fp);const L=D.wallLength(w);const u=D.wallDir(w);const s=(p.x-w.a.x)*u.x+(p.y-w.a.y)*u.y;const pos=Math.max(o.width/2,Math.min(L-o.width/2,Math.round(s/10)*10));live({...b,openings:b.openings.map(x=>x.id===o.id?{...x,pos}:x)});return;}
      if(g.what==='route'){const it=b.items.find(x=>x.id===g.id);const fp=planeAt(e.clientX,e.clientY,0);if(!it||!fp||!g.grab) return;const p=toP(fp);live(D.moveEl(b,it.id,Math.round((p.x-g.grab.x)/10)*10,Math.round((p.y-g.grab.y)/10)*10));return;}}
  };
  const onUp=(e:React.PointerEvent)=>{pointers.current.delete(e.pointerId);const g=gesture.current;
    if(g?.type==='pinch'){if(pointers.current.size===0) gesture.current=null;return;}gesture.current=null;if(!g) return;
    if(g.type==='drag'&&g.moved){endDrag(g.base);return;}
    if(!g.moved) tap(e.clientX,e.clientY);};
  const onWheel=(e:React.WheelEvent)=>{const c=cam.current;if(modeRef.current==='orbit'){c.r=Math.max(1.5,Math.min(120,c.r*(e.deltaY>0?1.12:1/1.12)));}else{const s=e.deltaY>0?-.3:.3;const nx=c.x-Math.sin(c.yaw)*s,nz=c.z-Math.cos(c.yaw)*s;if(!blocked(nx,nz)){c.x=nx;c.z=nz;}}invalidate();};
  // ---- касание по инструменту ----
  function tap(x:number,y:number){if(!m) return;const H=m.defaultHeight;
    if(tool==='wall'){const fp=planeAt(x,y,0);if(!fp) return;const p0=toP(fp);const sn=D.snapPoint(m,{x:p0.x,y:p0.y},250,wallStart);const p=sn.p;
      if(!wallStart){setWallStart(p);setChainStart(p);return;}if(dist(wallStart,p)<50) return;commit(D.addWall(m,wallStart,p));if(chainStart&&dist(p,chainStart)<1){setWallStart(null);setChainStart(null);toast(t('Контур замкнут'));}else setWallStart(p);return;}
    if(tool==='door'||tool==='window'){const hit=pickAt(x,y,pk=>pk.t==='wall');if(!hit){toast(t('Коснитесь стены, чтобы поставить проём'),'err');return;}const P=toP(hit.point);const r=D.addOpeningAt(m,{x:P.x,y:P.y},tool,400);if(r.id){commit(r.model);setSel(r.id);setTool('select');}return;}
    if(tool==='dev'){const ceilDev=devKind==='lamp'||devKind==='spot';
      if(ceilDev){const hit=pickAt(x,y,pk=>pk.t==='floor'||pk.t==='ceil'||pk.t==='ground');if(!hit) return;const P=toP(hit.point);commit({...m,items:[...m.items,{id:D.uid(),type:'symbol',p:{x:P.x,y:P.y},sym:devKind,rot:0,z:H,layer:'electric'}]});return;}
      const hit=pickAt(x,y,pk=>pk.t==='wall');if(!hit){toast(t('Коснитесь стены'),'err');return;}const P=toP(hit.point.clone().addScaledVector(hit.normal??new THREE.Vector3(),.004));const nw=nearestWall(m,P);
      const z=stdZ&&DEVICE_Z[devKind]!=null?DEVICE_Z[devKind]:Math.round(P.z/10)*10;commit({...m,items:[...m.items,{id:D.uid(),type:'symbol',p:{x:P.x,y:P.y},sym:devKind,rot:nw?Math.round(Math.atan2(nw.w.b.y-nw.w.a.y,nw.w.b.x-nw.w.a.x)*180/Math.PI):0,z,layer:'electric'}]});return;}
    if(tool==='route'){const hit=pickAt(x,y,pk=>pk.t!=='route');if(!hit) return;let P:P3;
      const it=hit.pick.t==='sym'?m.items.find(i=>i.id===hit.pick.id):null;
      if(it&&it.type==='symbol'){P={x:it.p.x,y:it.p.y,z:it.sym==='lamp'||it.sym==='spot'?(it.z??H):(it.z??DEVICE_Z[it.sym]??300)};}
      else{const v=hit.point.clone();if(hit.normal) v.addScaledVector(hit.normal,.02);P=toP(v);if(hit.pick.t==='ground'||hit.pick.t==='floor') P.z=Math.max(P.z,20);}
      if(!draft.length){setDraft([P]);return;}const prev=draft[draft.length-1];
      const seg=routeAuto?autoRoute(prev,P,H).slice(1):(Math.abs(prev.z-P.z)>5&&Math.hypot(prev.x-P.x,prev.y-P.y)>5?[{x:prev.x,y:prev.y,z:P.z},P]:[P]);setDraft([...draft,...seg]);return;}
    const hit=tool==='works'?pickAt(x,y,pk=>pk.t==='floor'||pk.t==='ceil'||pk.t==='wall'||pk.t==='ground'):pickAt(x,y);const pk=hit?.pick;
    if(tool==='works'){if(!pk||!hit) return;const P=toP(hit.point);
      if(pk.t==='floor'||pk.t==='ceil'){setSurf({face:pk.face!,edge:null,kind:pk.t==='floor'?'floor':'ceil'});openSurf(pk.face!);return;}
      if(pk.t==='wall'){if(!faces.length){toast(t('На плане нет замкнутых помещений. Сомкните стены на чертеже — тогда появятся пол и работы.'),'err');return;}const wl=m.walls.find(w=>w.id===pk.id);const top=!!hit.normal&&hit.normal.y>.7;const ws=wallSurf({x:P.x,y:P.y},(top?(wl?.t??200)/2:0)+80);if(!ws){toast(t(faces.some(f=>pk.id&&f.wallIds.includes(pk.id))?'Это наружная сторона стены. Коснитесь стены изнутри помещения.':'Эта стена не замыкает помещение. Сомкните контур на чертеже.'),'err');return;}setSurf({face:ws.face,edge:ws.edge,kind:'wall'});openSurf(ws.face);return;}
      toast(t('Коснитесь пола, потолка или стены помещения'),'err');return;}
    // выбор
    if(!pk||pk.t==='ground'){setSel(null);setSurf(null);return;}
    if(pk.t==='floor'||pk.t==='ceil'){setSel(null);setSurf({face:pk.face!,edge:null,kind:pk.t==='floor'?'floor':'ceil'});return;}
    if(pk.id){setSel(pk.id);setSurf(null);}
  }
  const faceRoom=(key:string)=>rooms.find(r=>r.faceKey===key&&r.drawingId===id&&!r.deletedAt)??null;
  const openSurf=(face:string)=>{setFaceName('');setSheet(faceRoom(face)?'works':'face');};
  const surfOf=(s:NonNullable<typeof surf>,room:Room):Surf|null=>{if(s.kind==='floor') return{kind:'floor'};if(s.kind==='ceil') return{kind:'ceiling'};
    const f=faces.find(x=>x.key===s.face);if(!f||s.edge==null) return{kind:'walls'};const a=f.inner[s.edge],b=f.inner[(s.edge+1)%f.inner.length];const minX=Math.min(...f.inner.map(p=>p.x)),minY=Math.min(...f.inner.map(p=>p.y));
    const mid={x:((a.x+b.x)/2-minX)/1000,y:((a.y+b.y)/2-minY)/1000};const v=room.vertices;let best=0,bd=Infinity;v.forEach((p,i)=>{const d=projectOnSegment(mid,p,v[(i+1)%v.length]).d;if(d<bd){bd=d;best=i;}});return{kind:'wall',wall:best};};
  if(!doc||!h||!m) return <div className="fixed inset-0 bg-[#EEF0F3]"/>;
  // ---- выделенное ----
  const selWall=m.walls.find(x=>x.id===sel),selOp=m.openings.find(x=>x.id===sel),selItem=m.items.find(x=>x.id===sel);
  const setItem=(p:any)=>commit({...m,items:m.items.map(i=>i.id===sel?({...i,...p} as D.Item):i)});
  const setOp=(p:Partial<D.DOpening>)=>commit({...m,openings:m.openings.map(o=>o.id===sel?{...o,...p}:o)});
  const del=()=>{if(sel){commit(D.deleteEl(m,sel));setSel(null);}};const cp=()=>{if(sel){const r=D.copyEl(m,sel,300,300);commit(r.model);setSel(r.newId);}};
  const placeFurn=(kind:string)=>{const f=furnDef(kind);const st=three.current;const r=st.renderer.domElement.getBoundingClientRect();let p:Pt|null=null;
    if(mode==='walk'){const c=cam.current;p={x:(c.x-Math.sin(c.yaw)*1.6)*1000,y:-(c.z-Math.cos(c.yaw)*1.6)*1000};}else{const fp=planeAt(r.left+r.width/2,r.top+r.height*.45,0);if(fp){const P=toP(fp);p={x:P.x,y:P.y};}}
    p=p??{x:0,y:0};for(let k=0;k<12&&m.items.some(i=>i.type==='furn'&&dist(i.p,p!)<350);k++) p={x:p.x+450,y:p.y};const it:D.Item={id:D.uid(),type:'furn',p:{x:Math.round(p.x/10)*10,y:Math.round(p.y/10)*10},kind,w:f.w,d:f.d,h:f.h,z:f.z??0,rot:0,layer:f.layer};commit({...m,items:[...m.items,it]});setSel(it.id);setTool('select');setSheet(null);toast(t('Перетащите предмет пальцем. Поворот и размеры — в панели снизу.'));};
  const finishRoute=()=>{if(draft.length>1){const rd=routeDef(routeKind);const it:D.Item={id:D.uid(),type:'route',pts:draft,kind:routeKind,layer:rd.layer};commit({...m,items:[...m.items,it]});toast(`${t(rd.label)}: ${q(routeLength(draft)/1000)} ${t('м')}`);}setDraft([]);};
  const curRoom=surf?faceRoom(surf.face):null;const curFace=surf?faces.find(f=>f.key===surf.face):null;
  const TOOLS:[Tool,string,any][]=[['select','Выбор',MousePointer2],['wall','Стена',Minus],['door','Дверь',DoorOpen],['window','Окно',Square],['furn' as Tool,'Мебель',Sofa],['dev','Электрика',Plug],['route','Трасса',Cable],['works','Работы',Hammer]];
  const pickTool=(k:Tool|'furn'|string)=>{if(draft.length) finishRoute();setWallStart(null);setChainStart(null);if(k==='furn'){setSheet('furn');return;}setTool(k as Tool);if(k!=='select') setSel(null);if(k==='dev') setSheet('dev');if(k==='route') setSheet('route');if(k==='works'){setCeilings(false);toast(t('Коснитесь пола, потолка или стены — откроется фронт работ'));}};
  const hint=tool==='wall'?(wallStart?t('Коснитесь пола — следующий угол. Коснитесь начала, чтобы замкнуть.'):t('Коснитесь пола — начало стены')):tool==='door'||tool==='window'?t('Коснитесь стены, чтобы поставить проём'):tool==='dev'?`${t(D.SYMBOLS.find(s=>s.key===devKind)?.label??'')}: ${devKind==='lamp'||devKind==='spot'?t('коснитесь пола или потолка'):t('коснитесь стены')}`:tool==='route'?`${t(routeDef(routeKind).label)}: ${draft.length?`${q(routeLength(draft)/1000)} ${t('м')} · ${t('следующая точка')}`:t('коснитесь начала трассы (розетка, стена, пол)')}`:null;
  return <div className="fixed inset-0 bg-[#EEF0F3] select-none" style={{overscrollBehavior:'none'}} onContextMenu={e=>e.preventDefault()}>
   <div ref={hostRef} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={e=>{pointers.current.delete(e.pointerId);const g=gesture.current;if(g?.type==='drag'&&g.moved) live(g.base);gesture.current=null;}} onWheel={onWheel}/>
   <div className="absolute top-0 left-0 right-0 z-20 safe-top px-3 pb-2 pointer-events-none"><div className="flex items-center gap-2 pointer-events-auto">
     <button aria-label={t('Назад')} data-testid="p3d-back" className="iconbtn shadow-card" onClick={async()=>{await persist();nav(-1);}}><ChevronLeft size={22}/></button>
     <div className="flex-1 min-w-0 text-center"><div className="text-[16px] truncate">{doc.name}</div><div className="text-[12px] text-ink2">3D · {mode==='walk'?t('прогулка'):t('обзор')}</div></div>
     <button aria-label={t('Отменить')} disabled={!h.past.length} className="iconbtn shadow-card" onClick={()=>{setH(c=>c?D.undo(c):c);setSel(null);schedule();}}><Undo2 size={20}/></button><button aria-label={t('Повторить')} disabled={!h.future.length} className="iconbtn shadow-card" onClick={()=>{setH(c=>c?D.redo(c):c);schedule();}}><Redo2 size={20}/></button><button aria-label={t('Ещё')} data-testid="p3d-more" className="iconbtn shadow-card" onClick={()=>setSheet('more')}><MoreHorizontal size={20}/></button>
   </div>
   <div className="flex gap-2 mt-2 justify-center pointer-events-auto"><div className="glass rounded-full shadow-card p-1 flex gap-1"><button data-testid="p3d-orbit" onClick={()=>{setMode('orbit');invalidate();}} className={`h-9 px-3 rounded-full text-[14px] flex items-center gap-1.5 ${mode==='orbit'?'bg-ink text-white':''}`}><Rotate3d size={16}/>{t('Обзор')}</button><button data-testid="p3d-walk" onClick={enterWalk} className={`h-9 px-3 rounded-full text-[14px] flex items-center gap-1.5 ${mode==='walk'?'bg-ink text-white':''}`}><Footprints size={16}/>{t('Прогулка')}</button></div>
    {mode==='orbit'&&<button data-testid="p3d-cut" onClick={()=>setCut(!cut)} className={`glass shadow-card h-11 px-3 rounded-full text-[14px] ${cut?'!bg-acc text-white':''}`}>{t('Срез')}</button>}</div></div>
   <button aria-label={t('Показать всё')} className="absolute right-3 z-10 iconbtn shadow-card" style={{top:'calc(var(--sat) + 128px)'}} onClick={()=>{setMode('orbit');fitView();}}><Maximize size={20}/></button>
   <button aria-label={t('План')} className="absolute right-3 z-10 iconbtn shadow-card" style={{top:'calc(var(--sat) + 186px)'}} onClick={async()=>{await persist();nav(`/drawings/${id}`,{replace:true});}}><PencilRuler size={20}/></button>
   {noGL&&<div className="absolute inset-x-4 top-1/3 z-10"><Notice>{t('Это устройство не поддерживает 3D (WebGL). План и замеры работают как обычно.')}</Notice></div>}
   {mode==='walk'&&<Joystick joy={joy} onMove={invalidate}/>}
   <div className="absolute bottom-0 left-0 right-0 z-20 pb-[calc(var(--sab)+8px)] pointer-events-none"><div className={`pointer-events-auto px-2 max-w-[640px] mx-auto space-y-2 ${mode==='walk'?'pl-[132px] sm:pl-2':''}`}>
     {hint&&<div className="glass rounded-[16px] shadow-card px-3 py-2 text-[14px] flex items-center gap-2" data-testid="p3d-hint"><span className="flex-1 min-w-0">{hint}</span>
       {tool==='route'&&draft.length>0&&<><button className="iconbtn-soft !w-9 !h-9" aria-label={t('Отменить')} onClick={()=>setDraft(draft.slice(0,-1))}><Undo2 size={16}/></button><button data-testid="route-done" className="btn btn-p !min-h-[36px] !px-3 text-[14px]" onClick={finishRoute}><Check size={16}/>{t('Готово')}</button></>}
       {tool==='wall'&&wallStart&&<button className="btn btn-s !min-h-[36px] !px-3 text-[14px]" onClick={()=>{setWallStart(null);setChainStart(null);}}>{t('Стоп')}</button>}
       {(tool==='dev'||tool==='route')&&<button className="btn btn-s !min-h-[36px] !px-3 text-[14px]" onClick={()=>setSheet(tool==='dev'?'dev':'route')}>{t('Тип')}</button>}</div>}
     {sel&&(selWall||selOp||selItem)&&<div className="glass rounded-[22px] shadow-bar p-3 space-y-2" data-testid="p3d-inspector">
       {selWall&&<><div className="text-[14px] text-ink2">{selWall.kind==='wall'?t('Стена'):t('Перегородка')} · {t('тяните оранжевые точки — углы, саму стену — сдвиг')}</div><div className="grid grid-cols-3 gap-2"><NumField key={sel+'L'} testid="p3d-wall-len" label="Длина" unit="м" value={Math.round(D.wallLength(selWall))/1000} onChange={v=>{if(v>0) commit(D.setWallLength(m,selWall.id,Math.round(v*1e6)/1000));}} required/><NumField key={sel+'T'} label="Толщина" unit="мм" value={selWall.t} onChange={v=>{if(v>0) commit(D.setWallThickness(m,selWall.id,v));}} required/><NumField key="H" label="Высота" unit="мм" value={m.defaultHeight} onChange={v=>{if(v>500) commit({...m,defaultHeight:v});}} required hint="все стены"/></div></>}
       {selOp&&<div className="grid grid-cols-3 gap-2"><NumField key={sel+'w'} label="Ширина" unit="мм" value={selOp.width} onChange={v=>{if(v>0) setOp({width:v});}} required/><NumField key={sel+'h'} label="Высота" unit="мм" value={selOp.height} onChange={v=>{if(v>0) setOp({height:v});}} required/>{selOp.type==='window'?<NumField key={sel+'s'} label="От пола" unit="мм" value={selOp.sill} onChange={v=>setOp({sill:v})}/>:<button className="btn btn-s !min-h-[52px] mt-auto" onClick={()=>setOp({flip:!selOp.flip})}>{t('Сторона')}</button>}</div>}
       {selItem?.type==='furn'&&<><div className="flex items-center gap-2"><div className="text-[15px] flex-1 min-w-0 truncate">{t(furnDef(selItem.kind).label)}</div>{[-90,-15,15,90].map(a=><button key={a} aria-label={`${a}°`} className="iconbtn-soft !w-10 !h-10 text-[12px]" onClick={()=>setItem({rot:((selItem.rot+a)%360+360)%360})}>{a<0?<RotateCcw size={15}/>:<RotateCw size={15}/>}<span className="sr-only">{a}</span>{Math.abs(a)===15?'15':''}</button>)}</div>
         <div className="grid grid-cols-4 gap-2"><NumField key={sel+'fw'} label="Ширина" value={selItem.w} onChange={v=>{if(v>0) setItem({w:v});}} required/><NumField key={sel+'fd'} label="Глубина" value={selItem.d} onChange={v=>{if(v>0) setItem({d:v});}} required/><NumField key={sel+'fh'} label="Высота" value={selItem.h} onChange={v=>{if(v>0) setItem({h:v});}} required/><NumField key={sel+'fz'} label="От пола" value={selItem.z} onChange={v=>setItem({z:v})}/></div>
         <div className="flex gap-1.5">{COLORS.map(c=><button key={c} aria-label={c} onClick={()=>setItem({color:c})} className={`w-8 h-8 rounded-full border-2 ${(selItem.color??furnDef(selItem.kind).color)===c?'border-acc':'border-white'}`} style={{background:c}}/>)}</div></>}
       {selItem?.type==='symbol'&&<div className="grid grid-cols-[1fr_1fr] gap-2 items-end"><div className="text-[15px]">{t(D.SYMBOLS.find(s=>s.key===selItem.sym)?.label??'')}</div><NumField key={sel+'z'} label="Высота от пола" unit="мм" value={selItem.z??DEVICE_Z[selItem.sym]??0} onChange={v=>setItem({z:v})}/></div>}
       {selItem?.type==='route'&&<div className="grid grid-cols-[1fr_auto] gap-2 items-end"><Select label="Трасса" value={selItem.kind} onChange={v=>setItem({kind:v,layer:routeDef(v).layer})} options={ROUTES.map(r=>({value:r.kind,label:r.label}))}/><div className="text-[17px] num pb-3">{q(routeLength(selItem.pts)/1000)} {t('м')}</div></div>}
       {selItem?.type==='column'&&<div className="text-[15px]">{t('Колонна')}</div>}
       <div className="flex gap-2">{selWall&&<button className="btn btn-s flex-1 !min-h-[44px] text-[14px]" onClick={()=>commit({...m,walls:m.walls.map(w=>w.id===sel?{...w,kind:w.kind==='wall'?'partition':'wall'}:w)})}>{selWall.kind==='wall'?t('Сделать перегородкой'):t('Сделать стеной')}</button>}<div className="flex-1"/><button aria-label={t('Копировать')} className="iconbtn-soft" onClick={cp}><Copy size={18}/></button><button aria-label={t('Удалить')} data-testid="p3d-del" className="iconbtn-soft !text-bad" onClick={del}><Trash2 size={18}/></button><button aria-label={t('Закрыть')} className="iconbtn-soft" onClick={()=>setSel(null)}><X size={18}/></button></div>
     </div>}
     {!sel&&surf&&tool==='select'&&curFace&&<div className="glass rounded-[22px] shadow-bar p-3 flex items-center gap-3" data-testid="p3d-room"><div className="flex-1 min-w-0"><div className="text-[16px] truncate">{curRoom?.name??t('Контур без помещения')}</div><div className="text-[13px] text-ink2 num">{t(surf.kind==='ceil'?'Потолок':'Пол')} · {q(curFace.area/1e6)} {t('м²')}{curRoom&&(curRoom.works??[]).length?` · ${t('работ')}: ${(curRoom.works??[]).length}`:''}</div></div>
       <button data-testid="p3d-room-works" className="btn btn-p !min-h-[44px] !px-3 text-[14px]" onClick={()=>openSurf(surf.face)}><Hammer size={16}/>{t('Фронт работ')}</button>{curRoom&&<button className="btn btn-s !min-h-[44px] !px-3 text-[14px]" onClick={async()=>{await persist();nav(`/objects/${curRoom.projectId}/rooms/${curRoom.id}`);}}>{t('Замер')}</button>}</div>}
     <div className="glass rounded-[22px] shadow-bar p-1.5 flex gap-1 overflow-x-auto noscroll" style={{touchAction:'pan-x'}}>{TOOLS.map(([k,l,I])=><button key={k} data-testid={`p3d-tool-${k}`} aria-pressed={tool===k} onClick={()=>pickTool(k)} className={`shrink-0 w-[60px] h-[56px] rounded-[16px] flex flex-col items-center justify-center gap-0.5 text-[11px] ${tool===k?'text-white':'text-ink'}`} style={tool===k?{background:'linear-gradient(160deg,#F4660F,#F9A24A)'}:undefined}><I size={20}/><span className="truncate max-w-full px-0.5">{t(l)}</span></button>)}</div>
   </div></div>
   <Sheet open={sheet==='furn'} onClose={()=>setSheet(null)} title={t('Мебель и сантехника')} testid="p3d-furn"><div className="space-y-4">{FURN_GROUPS.map(g=><div key={g}><div className="lbl">{t(g)}</div><div className="grid grid-cols-2 gap-2">{FURN.filter(f=>f.group===g).map(f=><button key={f.kind} data-testid={`furn-${f.kind}`} className="btn btn-s !min-h-[56px] !px-2 text-[14px] !justify-start text-left" onClick={()=>placeFurn(f.kind)}><span className="w-3 h-3 rounded-full shrink-0" style={{background:f.color,border:'1px solid #ccc'}}/><span className="min-w-0"><span className="block truncate">{t(f.label)}</span><span className="block text-[11px] text-mute num font-normal">{f.w}×{f.d}×{f.h}</span></span></button>)}</div></div>)}</div></Sheet>
   <Sheet open={sheet==='dev'} onClose={()=>setSheet(null)} title={t('Электрика')} testid="p3d-dev"><div className="space-y-3"><div className="grid grid-cols-3 gap-2">{DEVICES.map(k=><button key={k} data-testid={`dev-${k}`} className={`btn !min-h-[56px] !px-1 text-[13px] ${devKind===k?'btn-p':'btn-s'}`} onClick={()=>{setDevKind(k);setSheet(null);}}>{t(D.SYMBOLS.find(s=>s.key===k)?.label??k)}</button>)}</div>
     <label className="flex items-center gap-3 text-[15px]"><input type="checkbox" className="w-6 h-6 accent-[#F4660F]" checked={stdZ} onChange={e=>setStdZ(e.target.checked)}/>{t('Стандартная высота (розетки 300 мм, выключатели 900 мм)')}</label>
     <Notice kind="info">{t('Точки на 3D и на плане электрики одни и те же. Кабель между ними проложите инструментом «Трасса».')}</Notice></div></Sheet>
   <Sheet open={sheet==='route'} onClose={()=>setSheet(null)} title={t('Трасса')} testid="p3d-route"><div className="space-y-3"><div className="grid grid-cols-2 gap-2">{ROUTES.map(r=><button key={r.kind} data-testid={`route-${r.kind}`} className={`btn !min-h-[52px] !px-2 text-[14px] ${routeKind===r.kind?'btn-p':'btn-s'}`} onClick={()=>{setRouteKind(r.kind);setSheet(null);}}><span className="w-3 h-3 rounded-full shrink-0" style={{background:r.color}}/>{t(r.label)}</button>)}</div>
     <label className="flex items-center gap-3 text-[15px]"><input type="checkbox" className="w-6 h-6 accent-[#F4660F]" checked={routeAuto} onChange={e=>setRouteAuto(e.target.checked)}/>{t('Вести под потолком: подъём от точки, проход в 150 мм от потолка, спуск к следующей')}</label></div></Sheet>
   <Sheet open={sheet==='more'} onClose={()=>setSheet(null)} title={doc.name}><div className="space-y-2">
     <label className="flex items-center gap-3 text-[15px] py-1"><input type="checkbox" className="w-6 h-6 accent-[#F4660F]" checked={ceilings} onChange={e=>setCeilings(e.target.checked)}/>{t('Показывать потолки в обзоре')}</label>
     <NumField label="Высота стен" unit="мм" value={m.defaultHeight} onChange={v=>{if(v>500) commit({...m,defaultHeight:v});}} required/>
     <button data-testid="p3d-spec" className="btn btn-p w-full" onClick={()=>setSheet('spec')}><ClipboardList size={18}/>{t('Спецификация: точки, трассы, мебель')}</button>
     <button className="btn btn-s w-full" onClick={()=>{const nm={...m,layerOff:m.layerOff.includes('furniture')?m.layerOff.filter(x=>x!=='furniture'):[...m.layerOff,'furniture' as D.Layer]};commit(nm);}}><Layers size={18}/>{m.layerOff.includes('furniture')?t('Показать мебель'):t('Скрыть мебель')}</button>
   </div></Sheet>
   <SpecSheet open={sheet==='spec'} onClose={()=>setSheet(null)} model={m} projectId={doc.projectId}/>
   <Sheet open={sheet==='face'} onClose={()=>setSheet(null)} title={t('Помещение')}><div className="space-y-3">{!doc.projectId?<Notice>{t('Чертёж не привязан к объекту: помещения создавать негде.')}</Notice>:<>
     <div className="text-[14px] text-ink2">{t('Для этого контура ещё нет помещения. Создайте его — размеры возьмутся с плана, и можно будет набирать работы.')}</div>
     <TextField testid="p3d-face-name" label="Название" value={faceName} onChange={setFaceName} placeholder={t('Кухня')}/>
     <button data-testid="p3d-face-create" className="btn btn-p w-full" onClick={async()=>{const f=faces.find(x=>x.key===surf?.face);if(!f) return;const r={...emptyRoom(doc.projectId!,faceName.trim()||`${t('Помещение')} ${rooms.length+1}`),height:m.defaultHeight/1000};await persist();await linkFace(docRef.current??doc,m,f,r);setRooms(await projectRooms(doc.projectId));setSheet('works');}}>{t('Создать помещение')}</button></>}</div></Sheet>
   <Sheet open={sheet==='works'} onClose={()=>setSheet(null)} title={curRoom?`${curRoom.name} · ${surf?surfLabelOf(surf,curRoom):''}`:t('Фронт работ')} testid="p3d-works">{curRoom&&surf?<RoomWorks key={curRoom.id+surf.face+surf.kind+surf.edge} room={curRoom} surf={surfOf(surf,curRoom)} onSaved={r=>setRooms(rs=>rs.map(x=>x.id===r.id?r:x))}/>:null}</Sheet>
  </div>;
  function surfLabelOf(s:NonNullable<typeof surf>,room:Room){const sf=surfOf(s,room);return sf?surfLabel(sf,t):'';}
}
/** Фронт работ одной поверхности: правка сохраняется в помещение. */
function RoomWorks({room,surf,onSaved}:{room:Room;surf:Surf|null;onSaved:(r:Room)=>void}){
  const[r,setR]=useState(room);const tm=useRef<any>(null);const latest=useRef(room);
  useEffect(()=>()=>{clearTimeout(tm.current);void saveNow();},[]);// eslint-disable-line
  const saveNow=async()=>{await saveRoom(latest.current);onSaved(latest.current);};
  const m=computeRoom(r);
  if(!m.ok) return <Notice>{t('Размеры помещения неполные. Откройте замер и проверьте их.')}</Notice>;
  return <WorksPanel room={r} m={m} projectId={r.projectId} fixedSurf={surf} onChange={w=>{const n={...r,works:w};setR(n);latest.current=n;clearTimeout(tm.current);tm.current=setTimeout(saveNow,400);}}/>;
}
/** Сводка по плану: точки электрики, длины трасс, мебель — и перенос в смету. */
function SpecSheet({open,onClose,model,projectId}:{open:boolean;onClose:()=>void;model:D.DrawingModel;projectId:string|null}){
  const nav=useNavigate();
  const dev=new Map<string,number>();const routes=new Map<string,number>();let furn=0;
  for(const i of model.items){if(i.type==='symbol'&&DEVICE_WORK[i.sym]) dev.set(i.sym,(dev.get(i.sym)??0)+1);if(i.type==='route') routes.set(i.kind,(routes.get(i.kind)??0)+routeLength(i.pts)/1000);if(i.type==='furn') furn++;}
  const rows:{name:string;unit:string;qty:number}[]=[...[...dev].map(([k,n])=>({name:DEVICE_WORK[k],unit:'шт',qty:n})),...[...routes].map(([k,L])=>({name:routeDef(k).work,unit:'пог. м',qty:Math.round(L*100)/100}))];
  const toEst=async()=>{if(!projectId) return;let e=(await db.estimates.where('projectId').equals(projectId).toArray()).filter(x=>!x.deletedAt&&x.status==='draft').sort((a,b)=>b.updatedAt-a.updatedAt)[0];if(!e) e=await newEstimate(projectId,t('Смета: инженерия'));
    const prices=await db.priceItems.toArray();const items=[...e.items];let add=0;
    for(const r of rows){const ex=items.find(i=>i.name===r.name&&i.unit===r.unit&&i.section==='Инженерные работы');if(ex){ex.qty=r.qty;ex.manualQty=true;continue;}const pr=prices.find(p=>!p.deletedAt&&p.kind==='work'&&tr(p.name)===tr(r.name));items.push(newEstimateItem({section:'Инженерные работы',name:r.name,unit:r.unit,qty:r.qty,price:pr?Math.round(pr.price*(pr.coef||1)):0,basePrice:pr?.price??0,manualQty:true,comment:t('С 3D-плана')}));add++;}
    await db.estimates.put({...e,items,updatedAt:now()});toast(`${t('Добавлено')}: ${add}`);onClose();nav(`/estimates/${e.id}`);};
  return <Sheet open={open} onClose={onClose} title={t('Спецификация')} testid="p3d-spec-sheet"><div className="space-y-3">
    {rows.length?<div>{rows.map(r=><div key={r.name} className="flex justify-between gap-3 py-2 border-t border-line first:border-0 text-[15px]"><span>{t(r.name)}</span><span className="num shrink-0">{q(r.qty)} {t(r.unit)}</span></div>)}</div>:<Notice kind="info">{t('На плане пока нет точек электрики и трасс.')}</Notice>}
    <div className="text-[14px] text-ink2">{t('Предметов мебели и сантехники')}: <span className="num">{furn}</span></div>
    {rows.length>0&&projectId&&<button data-testid="spec-to-est" className="btn btn-p w-full" onClick={toEst}>{t('Добавить в смету')}</button>}
    {!projectId&&<Notice>{t('Чертёж не привязан к объекту: смету создать негде.')}</Notice>}
  </div></Sheet>;
}
function Joystick({joy,onMove}:{joy:React.MutableRefObject<{x:number;y:number;active:boolean}>;onMove:()=>void}){
  const[k,setK]=useState({x:0,y:0});const R=48;const ref=useRef<HTMLDivElement>(null);
  const upd=(e:React.PointerEvent)=>{const r=ref.current!.getBoundingClientRect();let dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2);const l=Math.hypot(dx,dy);if(l>R){dx=dx/l*R;dy=dy/l*R;}setK({x:dx,y:dy});joy.current={x:dx/R,y:dy/R,active:true};onMove();};
  const end=()=>{setK({x:0,y:0});joy.current={x:0,y:0,active:false};};
  return <div ref={ref} data-testid="p3d-joy" className="absolute z-30 rounded-full glass shadow-bar" style={{left:16,bottom:'calc(var(--sab) + 96px)',width:116,height:116,touchAction:'none'}} onPointerDown={e=>{e.stopPropagation();(e.target as Element).setPointerCapture(e.pointerId);upd(e);}} onPointerMove={e=>{if(joy.current.active) upd(e);}} onPointerUp={end} onPointerCancel={end}>
    <div className="absolute rounded-full bg-ink/80" style={{width:46,height:46,left:35+k.x,top:35+k.y}}/></div>;
}
