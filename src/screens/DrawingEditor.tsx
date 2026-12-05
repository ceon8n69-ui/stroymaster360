import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useParams,useNavigate} from 'react-router-dom';
import {Plus,ChevronLeft,Undo2,Redo2,MoreHorizontal,MousePointer2,Hand,Minus,DoorOpen,Square,Columns3,Footprints,Ruler,Type,Layers,Maximize,Eye,EyeOff,Lock,Unlock,Copy,Trash2,Download,Image as ImageIcon,Printer,History,Spline,Circle as CircleI,RectangleHorizontal,Shapes,Home,CornerDownRight,Link2,Box,RotateCw} from 'lucide-react';
import {furnDef,routeDef,routeLength} from '../core/furniture';
import {db,saveRoom,emptyRoom,now,getSettings} from '../data/db';
import {Drawing,Room} from '../data/types';
import * as D from '../core/drawing';
import {Pt,dist,centroid,pointInPolygon} from '../core/geometry';
import {t,tr} from '../ui/i18n';
import {Sheet,NumField,TextField,Select,Notice,confirmDlg,q,toast,fmtDate} from '../ui/kit';
import {saveFile,openBlob} from '../ui/platform';
import {saveDrawingModel,projectRooms,linkFace} from '../data/drawingSync';
import {uid} from '../core/drawing';
type Tool='select'|'pan'|'wall'|'partition'|'door'|'window'|'column'|'stair'|'dim'|'text'|'line'|'rect'|'circle'|'symbol';
const TOOLS:Record<string,[Tool,string,any][]>={
 plan:[['select','Выбор',MousePointer2],['pan','Навигация',Hand],['wall','Стена',Minus],['partition','Перегородка',Spline],['door','Дверь',DoorOpen],['window','Окно',Square],['column','Колонна',Columns3],['stair','Лестница',Footprints],['dim','Размер',Ruler],['text','Текст',Type],['symbol','Знаки',Shapes],['line','Линия',CornerDownRight]],
 draft:[['select','Выбор',MousePointer2],['pan','Навигация',Hand],['line','Линия',CornerDownRight],['rect','Прямоуг.',RectangleHorizontal],['circle','Круг',CircleI],['dim','Размер',Ruler],['text','Текст',Type],['symbol','Знаки',Shapes],['wall','Стена',Minus]],
};
interface View{k:number;ox:number;oy:number}
// пикселей на миллиметр: от плана дома целиком до узла 1:1
const clampK=(k:number)=>Math.max(.005,Math.min(40,k));
const M2S=(v:View,p:Pt)=>({x:p.x*v.k+v.ox,y:-p.y*v.k+v.oy});
const S2M=(v:View,s:Pt)=>({x:(s.x-v.ox)/v.k,y:-(s.y-v.oy)/v.k});
export function DrawingEditor(){
  const{id}=useParams();const nav=useNavigate();const[doc,setDoc]=useState<Drawing|null>(null);const[h,setH]=useState<D.Hist<D.DrawingModel>|null>(null);const[view,setView]=useState<View>({k:.1,ox:60,oy:400});
  const[tool,setTool]=useState<Tool>('select');const[sel,setSel]=useState<string|null>(null);const[start,setStart]=useState<Pt|null>(null);const[chainStart,setChainStart]=useState<Pt|null>(null);const[cursor,setCursor]=useState<Pt|null>(null);const[snapK,setSnapK]=useState<string>('none');
  const[sheet,setSheet]=useState<null|'layers'|'export'|'versions'|'rooms'|'more'|'symbols'|'text'|'roomsize'>(null);const[rr,setRr]=useState({w:4,h:3,inner:true,name:''});const[anchor,setAnchor]=useState<Pt|null>(null);const[rdir,setRdir]=useState<{x:1|-1;y:1|-1}>({x:1,y:-1});const[pickCorner,setPickCorner]=useState(false);const[symbol,setSymbol]=useState('socket');const[pendingText,setPendingText]=useState<Pt|null>(null);const[textVal,setTextVal]=useState('');const[precise,setPrecise]=useState({len:0,ang:0});
  const svgRef=useRef<SVGSVGElement>(null);const size=useRef({w:360,h:640});const pointers=useRef(new Map<number,Pt>());const gesture=useRef<any>(null);const docRef=useRef<Drawing|null>(null);const saveT=useRef<any>(null);const dirty=useRef(false);const hRef=useRef(h);hRef.current=h;
  const[rooms,setRooms]=useState<Room[]>([]);const[,bump]=useState(0);
  useEffect(()=>{db.drawings.get(id!).then(d=>{if(!d) return;setDoc(d);docRef.current=d;setH(D.hist(d.model));if(d.projectId) db.rooms.where('projectId').equals(d.projectId).toArray().then(a=>setRooms(a.filter(r=>!r.deletedAt)));const el=svgRef.current;requestAnimationFrame(()=>fit(d.model,el));});},[id]);
  const viewRef=useRef(view);viewRef.current=view;
  const zoomAt=(f:number)=>{const v=viewRef.current;const r=svgRef.current?.getBoundingClientRect();const c={x:(r?.width??360)/2,y:(r?.height??640)*.4};const k=clampK(v.k*f),q=k/v.k;setView({k,ox:c.x-(c.x-v.ox)*q,oy:c.y-(c.y-v.oy)*q});};
  const loaded=!!doc;
  useEffect(()=>{const el=svgRef.current;if(!el) return;let pinch:{d:number;mid:Pt;view:View}|null=null;
    const pts=(e:TouchEvent)=>{const r=el.getBoundingClientRect();const a=e.touches[0],b=e.touches[1];return{a:{x:a.clientX-r.left,y:a.clientY-r.top},b:{x:b.clientX-r.left,y:b.clientY-r.top}};};
    const cancelDrag=()=>{const g=gesture.current;if(g?.base&&g.moved) setH(c=>c?{...c,present:g.base}:c);gesture.current={type:'pinch'};setCursor(null);};
    const start=(e:TouchEvent)=>{if(e.touches.length>=2){e.preventDefault();cancelDrag();const{a,b}=pts(e);pinch={d:Math.max(dist(a,b),1),mid:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},view:viewRef.current};}};
    const move=(e:TouchEvent)=>{if(e.touches.length>=2) e.preventDefault();if(e.touches.length>=2&&pinch){const{a,b}=pts(e);const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};const v0=pinch.view;const k=clampK(v0.k*dist(a,b)/pinch.d);setView({k,ox:mid.x-(pinch.mid.x-v0.ox)/v0.k*k,oy:mid.y-(pinch.mid.y-v0.oy)/v0.k*k});}};
    const end=(e:TouchEvent)=>{if(e.touches.length<2) pinch=null;if(e.touches.length===0&&gesture.current?.type==='pinch'){gesture.current=null;pointers.current.clear();}};
    const stop=(e:Event)=>e.preventDefault();
    el.addEventListener('touchstart',start,{passive:false});el.addEventListener('touchmove',move,{passive:false});el.addEventListener('touchend',end);el.addEventListener('touchcancel',end);
    el.addEventListener('gesturestart',stop,{passive:false} as any);el.addEventListener('gesturechange',stop,{passive:false} as any);
    return()=>{el.removeEventListener('touchstart',start);el.removeEventListener('touchmove',move);el.removeEventListener('touchend',end);el.removeEventListener('touchcancel',end);el.removeEventListener('gesturestart',stop);el.removeEventListener('gesturechange',stop);};
  },[loaded]);
  const m=h?.present??null;
  // ---- автосохранение и синхронизация контуров с замерами ----
  const persist=useCallback(async()=>{if(!dirty.current||!docRef.current||!hRef.current) return;dirty.current=false;const r=await saveDrawingModel(docRef.current,hRef.current.present);docRef.current=r.doc;
      if(r.roomsChanged&&r.doc.projectId) setRooms(await projectRooms(r.doc.projectId));
  },[]);
  const commit=(n:D.DrawingModel)=>{setH(c=>c?D.push(c,n):c);dirty.current=true;clearTimeout(saveT.current);saveT.current=setTimeout(persist,500);};
  const live=(n:D.DrawingModel)=>{setH(c=>c?{...c,present:n}:c);};
  useEffect(()=>{const f=()=>{persist();};window.addEventListener('pagehide',f);document.addEventListener('visibilitychange',f);return()=>{window.removeEventListener('pagehide',f);document.removeEventListener('visibilitychange',f);clearTimeout(saveT.current);persist();};},[persist]);
  const doUndo=()=>{setH(c=>c?D.undo(c):c);setSel(null);dirty.current=true;clearTimeout(saveT.current);saveT.current=setTimeout(persist,400);};const doRedo=()=>{setH(c=>c?D.redo(c):c);dirty.current=true;clearTimeout(saveT.current);saveT.current=setTimeout(persist,400);};
  function fit(model:D.DrawingModel,el?:SVGSVGElement|null){const e=el??svgRef.current;if(!e) return;const r=e.getBoundingClientRect();size.current={w:r.width,h:r.height};const b=D.modelBounds(model)??{minX:-500,minY:-500,maxX:5000,maxY:4000};const pad=68;const k=Math.min((r.width-2*pad)/Math.max(b.maxX-b.minX,500),(r.height-2*pad-120)/Math.max(b.maxY-b.minY,500));setView({k,ox:(r.width-(b.maxX-b.minX)*k)/2-b.minX*k,oy:(r.height-120+(b.maxY-b.minY)*k)/2+b.minY*k});}
  useEffect(()=>{const onR=()=>bump(x=>x+1);window.addEventListener('resize',onR);return()=>window.removeEventListener('resize',onR);},[]);
  const faces=useMemo(()=>m?D.findFaces(m):[],[m]);
  const textMm=13/view.k;
  const labels=useMemo(()=>faces.map(f=>{const r=rooms.find(x=>x.faceKey===f.key&&x.drawingId===id);const c=centroid(f.inner);return{p:c,t:`${r?r.name+'\n':''}${q(f.area/1e6)} ${t('м²')}`};}),[faces,rooms,id]);
  const prims=useMemo(()=>m?D.modelPrims(m,{textMm,autoDims:true,roomLabels:labels,selected:sel}):[],[m,textMm,labels,sel]);
  if(!doc||!h||!m) return <div className="fixed inset-0 bg-paper"/>;
  const mode=D.DRAW_MODES.find(x=>x.key===doc.mode)??D.DRAW_MODES[0];const defaultLayer=mode.layer;const toolset=mode.walls?TOOLS.plan:TOOLS.draft;
  const client=(e:{clientX:number;clientY:number}):Pt=>{const r=svgRef.current!.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
  const tolM=14/view.k;
  const isDrawTool=['wall','partition','dim','line','rect','circle'].includes(tool);
  const layerFor=(tl:string):D.Layer=>tl==='dim'?'dims':(tl==='column'||tl==='stair')?'walls':tl==='text'?'notes':defaultLayer==='walls'?'finish':defaultLayer;
  const locked=(l:D.Layer)=>m.layerLocked.includes(l);
  const place=(p0:Pt)=>{const sn=D.snapPoint(m,p0,tolM,start);const p=sn.p;
    if(tool==='door'||tool==='window'){if(locked('openings')){toast(t('Слой заблокирован'),'err');return;}const r=D.addOpeningAt(m,p0,tool,Math.max(tolM*3,600));if(r.id){commit(r.model);setSel(r.id);setTool('select');}else toast(t('Коснитесь стены, чтобы поставить проём'),'err');return;}
    if(tool==='column'){commit({...m,items:[...m.items,{id:uid(),type:'column',p,w:400,h:400,layer:'walls'}]});return;}
    if(tool==='stair'){commit({...m,items:[...m.items,{id:uid(),type:'stair',p,w:900,l:3000,steps:12,rot:0,layer:'walls'}]});setTool('select');return;}
    if(tool==='text'){setPendingText(p);setTextVal('');setSheet('text');return;}
    if(tool==='symbol'){const s=D.SYMBOLS.find(x=>x.key===symbol)!;commit({...m,items:[...m.items,{id:uid(),type:'symbol',p,sym:symbol,rot:0,layer:s.layer}]});return;}
    if(isDrawTool){const lk=tool==='wall'||tool==='partition'?'walls':tool==='dim'?'dims':layerFor(tool);if(locked(lk as D.Layer)){toast(t('Слой заблокирован'),'err');return;}
      if(!start){setStart(p);setChainStart(p);return;}if(dist(start,p)<1){return;}
      if(tool==='wall'||tool==='partition'){const n=D.addWall(m,start,p,tool==='partition'?Math.min(m.defaultThickness,100):m.defaultThickness,tool==='partition'?'partition':'wall');commit(n);if(chainStart&&dist(p,chainStart)<1){setStart(null);setChainStart(null);setSel(n.walls[n.walls.length-1].id);setTool('select');}else setStart(p);setPrecise(x=>({...x}));return;}
      if(tool==='dim') commit({...m,items:[...m.items,{id:uid(),type:'dim',a:start,b:p,off:400,layer:'dims'}]});
      if(tool==='line') commit({...m,items:[...m.items,{id:uid(),type:'line',a:start,b:p,layer:layerFor('line')}]});
      if(tool==='rect'){const a={x:Math.min(start.x,p.x),y:Math.min(start.y,p.y)};commit({...m,items:[...m.items,{id:uid(),type:'rect',p:a,w:Math.abs(p.x-start.x),h:Math.abs(p.y-start.y),layer:layerFor('rect')}]});}
      if(tool==='circle') commit({...m,items:[...m.items,{id:uid(),type:'circle',p:start,r:dist(start,p),layer:layerFor('circle')}]});
      setStart(null);setChainStart(null);setCursor(null);
    }
  };
  // ---- жесты ----
  const onDown=(e:React.PointerEvent)=>{(e.currentTarget as Element).setPointerCapture(e.pointerId);const c=client(e);pointers.current.set(e.pointerId,c);
    if(pointers.current.size>=2||gesture.current?.type==='pinch'){if(gesture.current?.base&&gesture.current.moved) setH(c=>c?{...c,present:gesture.current.base}:c);gesture.current={type:'pinch'};return;}
    const pm=S2M(view,c);
    if(pickCorner&&m){const cn=D.nearestCorner(m,pm,Math.max(tolM*4,400));pointers.current.delete(e.pointerId);if(!cn){toast(t('Рядом нет угла. Коснитесь ближе к углу стен.'),'err');return;}setPickCorner(false);setAnchor(cn);const sz=D.roomRectSize({w:rr.w*1000,h:rr.h*1000,t:m.defaultThickness,inner:rr.inner,anchor:cn,dir:rdir});setRdir(D.bestDir(m,cn,sz.cw,sz.ch));setSheet('roomsize');return;}
    if(tool==='select'&&m){
      if(sel){const w=m.walls.find(x=>x.id===sel);if(w&&!locked('walls')){const ha=dist(M2S(view,w.a),c)<22,hb=dist(M2S(view,w.b),c)<22;if(ha||hb){gesture.current={type:'node',from:ha?w.a:w.b,base:m,moved:false,start:c};return;}}}
      const hit=D.hitTest(m,pm,tolM);
      if(hit&&hit===sel&&!m.openings.some(o=>o.id===hit)){gesture.current={type:'move',id:hit,last:pm,base:m,moved:false,start:c};return;}
      if(hit&&hit===sel){gesture.current={type:'moveOpening',id:hit,base:m,moved:false,start:c};return;}
      gesture.current={type:'tapOrPan',hit,start:c,view,moved:false};return;
    }
    if(tool==='pan'){gesture.current={type:'pan',start:c,view};return;}
    gesture.current={type:'place',start:c,view,moved:false};
    if(isDrawTool) {const sn=D.snapPoint(m!,pm,tolM,start);setCursor(sn.p);setSnapK(sn.kind);}
  };
  const onMove=(e:React.PointerEvent)=>{const c=client(e);if(pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId,c);const g=gesture.current;
    if(!g){if(isDrawTool&&start){const sn=D.snapPoint(m,S2M(view,c),tolM,start);setCursor(sn.p);setSnapK(sn.kind);}return;}
    if(g.type==='pinch') return;
    if(g.type==='pan'||(g.type==='tapOrPan')){const dx=c.x-g.start.x,dy=c.y-g.start.y;if(Math.hypot(dx,dy)>6) g.moved=true;if(g.moved) setView({...g.view,ox:g.view.ox+dx,oy:g.view.oy+dy});return;}
    if(g.type==='place'){if(isDrawTool){const sn=D.snapPoint(m,S2M(view,c),tolM,start);setCursor(sn.p);setSnapK(sn.kind);}return;}
    if(Math.hypot(c.x-g.start.x,c.y-g.start.y)<4&&!g.moved) return;g.moved=true;const pm=S2M(view,c);
    if(g.type==='node'){const sn=D.snapPoint({...g.base,walls:g.base.walls.filter((w:D.Wall)=>!(dist(w.a,g.from)<.5||dist(w.b,g.from)<.5))},pm,tolM);setSnapK(sn.kind);live(D.moveNode(g.base,g.from,sn.p));return;}
    if(g.type==='move'){const gr=m.grid||1;const dx=Math.round((pm.x-S2M(view,g.start).x)/gr)*gr,dy=Math.round((pm.y-S2M(view,g.start).y)/gr)*gr;live(D.moveEl(g.base,g.id,dx,dy));return;}
    if(g.type==='moveOpening'){const o=g.base.openings.find((x:D.DOpening)=>x.id===g.id);const w=g.base.walls.find((x:D.Wall)=>x.id===o.wallId);const L=D.wallLength(w);const u=D.wallDir(w);const s=(pm.x-w.a.x)*u.x+(pm.y-w.a.y)*u.y;const gr=m.grid||1;const pos=Math.max(o.width/2,Math.min(L-o.width/2,Math.round(s/gr)*gr));live({...g.base,openings:g.base.openings.map((x:D.DOpening)=>x.id===g.id?{...x,pos}:x)});return;}
  };
  const onUp=(e:React.PointerEvent)=>{pointers.current.delete(e.pointerId);const g=gesture.current;const c=client(e);
    if(g?.type==='pinch'){if(pointers.current.size===0) setTimeout(()=>{if(pointers.current.size===0&&gesture.current?.type==='pinch') gesture.current=null;},0);return;}
    gesture.current=null;if(!g) return;
    if(g.type==='tapOrPan'&&!g.moved){setSel(g.hit??null);return;}
    if(g.type==='place'){const v=g.view as View;if(Math.hypot(c.x-g.start.x,c.y-g.start.y)<40||isDrawTool) place(S2M(v,isDrawTool?c:g.start));return;}
    if((g.type==='node'||g.type==='move'||g.type==='moveOpening')&&g.moved){const final=hRef.current!.present;setH(cur=>cur?{past:[...cur.past,g.base].slice(-100),present:final,future:[]}:cur);dirty.current=true;clearTimeout(saveT.current);saveT.current=setTimeout(persist,400);}
    else if(g.type==='node'||g.type==='move'||g.type==='moveOpening'){ if(g.type!=='node'){/* касание без движения */} }
  };
  const onWheel=(e:React.WheelEvent)=>{const c=client(e);const f=e.deltaY<0?1.12:1/1.12;const k=clampK(view.k*f);const w=S2M(view,c);setView({k,ox:c.x-w.x*k,oy:c.y+w.y*k});};
  // ---- выделенный элемент ----
  const selWall=m.walls.find(x=>x.id===sel);const selOp=m.openings.find(x=>x.id===sel);const selItem=m.items.find(x=>x.id===sel);
  const setItem=(p:any)=>commit({...m,items:m.items.map(i=>i.id===sel?({...i,...p} as D.Item):i)});
  const setOp=(p:Partial<D.DOpening>)=>commit({...m,openings:m.openings.map(o=>o.id===sel?{...o,...p}:o)});
  const del=()=>{if(sel){commit(D.deleteEl(m,sel));setSel(null);}};
  const cp=()=>{if(sel){const r=D.copyEl(m,sel);commit(r.model);setSel(r.newId);}};
  const inspector=sel&&(selWall||selOp||selItem);
  // точный ввод стены
  const addPrecise=(deg?:number)=>{const ang=deg??precise.ang;if(!(precise.len>0)){toast(t('Укажите длину'),'err');return;}const a=start??(m.walls.length?m.walls[m.walls.length-1].b:{x:0,y:0});const L=Math.round(precise.len*1000*1000)/1000;const n=D.addWallPolar(m,a,L,ang,tool==='partition'?Math.min(m.defaultThickness,100):undefined);if(n.walls.length===m.walls.length) return;commit(tool==='partition'?{...n,walls:n.walls.map((w,i)=>i===n.walls.length-1?{...w,kind:'partition'}:w)}:n);const end=n.walls[n.walls.length-1].b;if(!chainStart) setChainStart(a);setStart(end);setPrecise(x=>({...x,ang}));if(!D.modelBounds(m)) requestAnimationFrame(()=>fit(n));};
  const closeChain=()=>{if(start&&chainStart&&dist(start,chainStart)>1){commit(D.addWall(m,start,chainStart));setStart(null);setChainStart(null);setTool('select');setTimeout(()=>fit(hRef.current!.present),0);}};
  const exportOpts=()=>({labels});
  const pdf=async(sheetName:'A4'|'A3',denom?:number,open=false)=>{const{drawingPdf}=await import('../docs/pdf');const p=doc.projectId?await db.projects.get(doc.projectId):null;const r=await drawingPdf(m,{sheet:sheetName,denom,title:doc.name,project:p?.name,date:fmtDate(Date.now()),labels});if(!r.fits) toast(t('Чертёж не помещается на лист в этом масштабе'),'err');const blob=new Blob([r.bytes as BlobPart],{type:'application/pdf'});if(open){openBlob(blob);return;}await saveFile(blob,`${doc.name}.pdf`,'application/pdf',true);};
  const svgStr=(pxPerMm=.12)=>{const b=D.modelBounds(m)??{minX:0,minY:0,maxX:1000,maxY:1000};const tm=Math.max(b.maxX-b.minX,b.maxY-b.minY)/60;return D.primsToSvg(D.modelPrims(m,{textMm:tm,autoDims:true,roomLabels:exportOpts().labels}),b,tm*3,pxPerMm,doc.name);};
  const exportSvg=()=>saveFile(new Blob([svgStr()],{type:'image/svg+xml'}),`${doc.name}.svg`,'image/svg+xml',true);
  const exportPng=async()=>{const b=D.modelBounds(m)??{minX:0,minY:0,maxX:1000,maxY:1000};const px=Math.min(.4,3000/Math.max(b.maxX-b.minX,b.maxY-b.minY,1));const s=svgStr(px);const img=new Image();const u=URL.createObjectURL(new Blob([s],{type:'image/svg+xml'}));await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src=u;});const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const x=c.getContext('2d')!;x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0);URL.revokeObjectURL(u);const blob=await new Promise<Blob>(r=>c.toBlob(v=>r(v!),'image/png'));await saveFile(blob,`${doc.name}.png`,'image/png',true);};
  const previewA=start&&cursor&&isDrawTool?M2S(view,start):null;const previewB=start&&cursor&&isDrawTool?M2S(view,cursor):null;const prevLen=start&&cursor?dist(start,cursor):0;
  const gridPx=Math.max((m.grid||50)*view.k,1);const showGrid=gridPx>7;const majorPx=1000*view.k;
  return <div className="fixed inset-0 flex flex-col bg-[#F8F7F3]" style={{overscrollBehavior:'none'}}>
   <div className="absolute top-0 left-0 right-0 z-20 safe-top px-3 pb-2 pointer-events-none"><div className="flex items-center gap-2 pointer-events-auto">
     <button aria-label={t('Назад')} data-testid="dr-back" className="iconbtn shadow-card" onClick={async()=>{await persist();nav(-1);}}><ChevronLeft size={22}/></button>
     <div className="flex-1 min-w-0 text-center"><div className="text-[16px] truncate">{doc.name}</div><div className="text-[12px] text-ink2 truncate">{t(mode.label)}</div></div>
     <button aria-label={t('Отменить')} data-testid="dr-undo" disabled={!h.past.length} className="iconbtn shadow-card" onClick={doUndo}><Undo2 size={20}/></button><button aria-label={t('Повторить')} data-testid="dr-redo" disabled={!h.future.length} className="iconbtn shadow-card" onClick={doRedo}><Redo2 size={20}/></button>{mode.walls&&<button aria-label="3D" data-testid="dr-3d" className="iconbtn shadow-card" onClick={async()=>{await persist();nav(`/drawings/${doc.id}/3d`);}}><Box size={20}/></button>}<button aria-label={t('Ещё')} data-testid="dr-more" className="iconbtn shadow-card" onClick={()=>setSheet('more')}><MoreHorizontal size={20}/></button>
   </div></div>
   <svg ref={svgRef} data-testid="dr-canvas" className="dr-canvas flex-1 w-full h-full select-none" style={{touchAction:'none',cursor:tool==='pan'?'grab':isDrawTool?'crosshair':'default'}} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={e=>{pointers.current.delete(e.pointerId);const g=gesture.current;if(g?.type==='pinch') return;if(g?.base&&g.moved) setH(c=>c?{...c,present:g.base}:c);gesture.current=null;}} onWheel={onWheel}>
    <defs><pattern id="g1" width={gridPx} height={gridPx} patternUnits="userSpaceOnUse" x={view.ox%gridPx} y={view.oy%gridPx}><path d={`M ${gridPx} 0 L 0 0 0 ${gridPx}`} fill="none" stroke="#EAE7E0" strokeWidth=".6"/></pattern><pattern id="g2" width={majorPx} height={majorPx} patternUnits="userSpaceOnUse" x={view.ox%majorPx} y={view.oy%majorPx}><path d={`M ${majorPx} 0 L 0 0 0 ${majorPx}`} fill="none" stroke="#DDD9D0" strokeWidth="1"/></pattern></defs>
    {showGrid&&<rect width="100%" height="100%" fill="url(#g1)"/>}{majorPx>14&&<rect width="100%" height="100%" fill="url(#g2)"/>}
    {faces.map(f=><polygon key={f.key} points={f.inner.map(p=>{const s=M2S(view,p);return`${s.x},${s.y}`;}).join(' ')} fill="#FFF3E8"/>)}
    {prims.map((p,i)=>{
      if(p.k==='poly'){const pts=p.pts.map(q=>{const s=M2S(view,q);return`${s.x.toFixed(1)},${s.y.toFixed(1)}`;}).join(' ');return p.close?<polygon key={i} points={pts} fill={p.fill??'none'} stroke={p.stroke??'none'} strokeWidth={p.sw??0}/>:<polyline key={i} points={pts} fill="none" stroke={p.stroke} strokeWidth={p.sw??1} strokeDasharray={p.dash?'7 5':undefined}/>;}
      if(p.k==='circle'){const s=M2S(view,p.c);return <circle key={i} cx={s.x} cy={s.y} r={p.r*view.k} fill={p.fill??'none'} stroke={p.stroke} strokeWidth={p.sw??1}/>;}
      const s=M2S(view,p.p);return <text key={i} x={s.x} y={s.y} fontSize={p.size*view.k} fontWeight={p.bold?600:400} fill={p.fill} textAnchor={p.anchor??'start'} dominantBaseline="middle" transform={p.rot?`rotate(${-p.rot} ${s.x} ${s.y})`:undefined} style={{pointerEvents:'none',paintOrder:'stroke',stroke:'#F8F7F3',strokeWidth:p.bold?3:2}}>{p.t}</text>;})}
    {selWall&&[selWall.a,selWall.b].map((p,i)=>{const s=M2S(view,p);return <circle key={i} cx={s.x} cy={s.y} r={9} fill="#fff" stroke="#F4660F" strokeWidth={3}/>;})}
    {start&&isDrawTool&&(()=>{const s=M2S(view,start);return <circle cx={s.x} cy={s.y} r={6} fill="#F4660F"/>;})()}
    {(sheet==='roomsize'||pickCorner)&&(()=>{const pts=D.addRoomRect(m,{w:rr.w*1000,h:rr.h*1000,t:m.defaultThickness,inner:rr.inner,anchor:anchor??(m.walls.length?null:{x:0,y:0}),dir:anchor?rdir:{x:1,y:-1}}).corners.map(p=>M2S(view,p));
      return <g pointerEvents="none">{pickCorner&&[...new Map(m.walls.flatMap(w=>[w.a,w.b]).map(p=>[`${Math.round(p.x)},${Math.round(p.y)}`,p])).values()].map((p,i)=>{const sp=M2S(view,p);return <circle key={i} cx={sp.x} cy={sp.y} r={10} fill="#fff" stroke="#F4660F" strokeWidth={3}/>;})}{!pickCorner&&<polygon points={pts.map(p=>`${p.x},${p.y}`).join(' ')} fill="#F4660F" fillOpacity={.12} stroke="#F4660F" strokeWidth={2} strokeDasharray="6 4"/>}{anchor&&(()=>{const a2=M2S(view,anchor);return <circle cx={a2.x} cy={a2.y} r={9} fill="#F4660F" stroke="#fff" strokeWidth={2}/>;})()}</g>;})()}
    {previewA&&previewB&&<g><line x1={previewA.x} y1={previewA.y} x2={previewB.x} y2={previewB.y} stroke="#F4660F" strokeWidth={tool==='wall'?Math.max(2,m.defaultThickness*view.k):2} strokeOpacity=".55"/><circle cx={previewB.x} cy={previewB.y} r={6} fill={snapK==='end'||snapK==='mid'||snapK==='line'?'#6CBF6A':'#F4660F'}/><text x={(previewA.x+previewB.x)/2} y={(previewA.y+previewB.y)/2-12} fontSize="13" textAnchor="middle" fill="#F4660F" style={{paintOrder:'stroke',stroke:'#fff',strokeWidth:3}}>{(prevLen/1000).toFixed(3).replace('.',',')} {t('м')}</text></g>}
   </svg>
   <div className="absolute bottom-0 left-0 right-0 z-20 pb-[calc(var(--sab)+8px)] pointer-events-none"><div className="pointer-events-auto px-2 max-w-[640px] mx-auto space-y-2">
     {inspector&&<div className="glass rounded-[22px] shadow-bar p-3" data-testid="inspector">
       {selWall&&(()=>{const inner=D.innerLength(selWall,faces);const axis=D.wallLength(selWall);return <div className="grid grid-cols-2 gap-2"><NumField key={sel+'L'} required testid="wall-len" label="Длина по оси" unit="м" value={Math.round(axis)/1000} onChange={v=>{if(v>0) commit(D.setWallLength(m,selWall.id,Math.round(v*1e6)/1000));}}/>{inner!=null?<NumField key={sel+'I'} required testid="wall-inner" label="Внутри помещения" unit="м" value={Math.round(inner)/1000} onChange={v=>{if(v>0){const na=axis-inner+v*1000;if(na>0) commit(D.setWallLength(m,selWall.id,Math.round(na*1000)/1000));}}}/>:<div/>}<NumField key={sel+'T'} required testid="wall-t" label="Толщина" unit="мм" value={selWall.t} onChange={v=>{if(v>0) commit(D.setWallThickness(m,selWall.id,v));}}/><NumField key={sel+'A'} required testid="wall-ang" min={-360} label="Угол" unit="°" value={Math.round(D.wallAngle(selWall)*100)/100} onChange={v=>commit(D.setWallAngle(m,selWall.id,v))}/></div>;})()}
       {selOp&&<div className="grid grid-cols-3 gap-2"><NumField key={sel+'w'} required testid="op-width" label="Ширина" unit="мм" value={selOp.width} onChange={v=>{if(v>0) setOp({width:v});}}/><NumField key={sel+'h'} required testid="op-height" label="Высота" unit="мм" value={selOp.height} onChange={v=>{if(v>0) setOp({height:v});}}/><NumField key={sel+'p'} required label="От угла" unit="мм" value={Math.round(selOp.pos-selOp.width/2)} onChange={v=>setOp({pos:v+selOp.width/2})}/></div>}
       {selItem?.type==='column'&&<div className="grid grid-cols-2 gap-2"><NumField key={sel+'cw'} required label="Ширина" unit="мм" value={selItem.w} onChange={v=>{if(v>0) setItem({w:v});}}/><NumField key={sel+'ch'} required label="Глубина" unit="мм" value={selItem.h} onChange={v=>{if(v>0) setItem({h:v});}}/></div>}
       {selItem?.type==='stair'&&<div className="grid grid-cols-4 gap-2"><NumField key={sel+'sl'} required label="Длина" value={selItem.l} onChange={v=>{if(v>0) setItem({l:v});}}/><NumField key={sel+'sw'} required label="Ширина" value={selItem.w} onChange={v=>{if(v>0) setItem({w:v});}}/><NumField key={sel+'sn'} required label="Ступ." min={1} value={selItem.steps} onChange={v=>{if(v>=1) setItem({steps:Math.round(v)});}}/><NumField key={sel+'sr'} required min={-360} label="Угол" value={selItem.rot} onChange={v=>setItem({rot:v})}/></div>}
       {selItem?.type==='symbol'&&<NumField key={sel+'r'} required min={-360} label="Поворот" unit="°" value={selItem.rot} onChange={v=>setItem({rot:v})}/>}
       {selItem?.type==='furn'&&<div className="space-y-2"><div className="flex items-center gap-2"><div className="text-[15px] flex-1">{t(furnDef(selItem.kind).label)}</div><button aria-label={t('Повернуть')} className="iconbtn-soft" onClick={()=>setItem({rot:(selItem.rot+90)%360})}><RotateCw size={18}/></button></div><div className="grid grid-cols-3 gap-2"><NumField key={sel+'fw'} label="Ширина" unit="мм" value={selItem.w} onChange={v=>{if(v>0) setItem({w:v});}} required/><NumField key={sel+'fd'} label="Глубина" unit="мм" value={selItem.d} onChange={v=>{if(v>0) setItem({d:v});}} required/><NumField key={sel+'fr'} min={-360} label="Поворот" unit="°" value={selItem.rot} onChange={v=>setItem({rot:v})} required/></div></div>}
       {selItem?.type==='route'&&<div className="text-[15px] num">{t(routeDef(selItem.kind).label)}: {q(routeLength(selItem.pts)/1000)} {t('м')}</div>}
       {selItem?.type==='text'&&<TextField value={selItem.text} onChange={v=>setItem({text:v})}/>}
       {selItem?.type==='dim'&&<div className="text-[14px] num">{t('Размер')}: {Math.round(dist(selItem.a,selItem.b))} {t('мм')}</div>}
       {selItem?.type==='rect'&&<div className="grid grid-cols-2 gap-2"><NumField key={sel+'rw'} required label="Ширина" unit="мм" value={selItem.w} onChange={v=>{if(v>0) setItem({w:v});}}/><NumField key={sel+'rh'} required label="Высота" unit="мм" value={selItem.h} onChange={v=>{if(v>0) setItem({h:v});}}/></div>}
       {selItem?.type==='circle'&&<NumField key={sel+'cr'} required label="Радиус" unit="мм" value={selItem.r} onChange={v=>{if(v>0) setItem({r:v});}}/>}
       {selItem?.type==='line'&&<NumField key={sel+'ll'} required label="Длина" unit="мм" value={Math.round(dist(selItem.a,selItem.b))} onChange={v=>{if(v>0){const L=dist(selItem.a,selItem.b)||1;setItem({b:{x:selItem.a.x+(selItem.b.x-selItem.a.x)/L*v,y:selItem.a.y+(selItem.b.y-selItem.a.y)/L*v}});}}}/>}
       <div className="flex gap-2 mt-2">{selWall&&<button className="btn btn-s flex-1 !min-h-[44px] text-[14px]" onClick={()=>commit({...m,walls:m.walls.map(w=>w.id===sel?{...w,kind:w.kind==='wall'?'partition':'wall'}:w)})}>{selWall.kind==='wall'?t('Сделать перегородкой'):t('Сделать стеной')}</button>}{selOp?.type==='door'&&<button className="btn btn-s flex-1 !min-h-[44px] text-[14px]" onClick={()=>setOp({flip:!selOp.flip})}>{t('Сторона')}</button>}<button aria-label={t('Копировать')} data-testid="el-copy" className="iconbtn-soft" onClick={cp}><Copy size={18}/></button><button aria-label={t('Удалить')} data-testid="el-del" className="iconbtn-soft !text-bad" onClick={del}><Trash2 size={18}/></button></div>
     </div>}
     {(tool==='wall'||tool==='partition')&&!inspector&&<div className="glass rounded-[22px] shadow-bar p-3" data-testid="precise">
       <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end"><NumField testid="pr-len" label="Длина стены" unit="м" value={precise.len} onChange={v=>setPrecise(x=>({...x,len:v}))}/><NumField testid="pr-ang" min={-360} label="Угол" unit="°" value={precise.ang} onChange={v=>setPrecise(x=>({...x,ang:v}))}/><button data-testid="pr-go" className="btn btn-p !min-h-[52px] !px-4" onClick={()=>addPrecise()}>{t('Стена')}</button></div>
       <div className="flex gap-1.5 mt-2">{([['→',0],['↑',90],['←',180],['↓',270]] as const).map(([l,a])=><button key={l} data-testid={`pr-dir-${a}`} className="btn btn-s flex-1 !min-h-[44px] !px-0 text-[18px]" onClick={()=>addPrecise(a)}>{l}</button>)}{start&&chainStart&&dist(start,chainStart)>1&&<button data-testid="pr-close" className="btn btn-s flex-[1.6] !min-h-[44px] !px-1 text-[14px]" onClick={closeChain}>{t('Замкнуть')}</button>}</div>
     </div>}
     {tool==='symbol'&&!inspector&&<button className="glass rounded-[18px] shadow-bar px-4 h-11 text-[14px] w-full text-left" onClick={()=>setSheet('symbols')}>{t('Знак')}: <b className="font-medium">{t(D.SYMBOLS.find(s=>s.key===symbol)!.label)}</b> · {t('коснитесь плана')}</button>}
     <div className="glass rounded-[22px] shadow-bar p-1.5 flex gap-1 overflow-x-auto noscroll" style={{touchAction:'pan-x'}}>{toolset.map(([k,l,I])=><button key={k} data-testid={`tool-${k}`} aria-pressed={tool===k} onClick={()=>{setTool(k);setStart(null);setChainStart(null);setCursor(null);if(k!=='select') setSel(null);if(k==='symbol') setSheet('symbols');}} className={`shrink-0 w-[60px] h-[56px] rounded-[16px] flex flex-col items-center justify-center gap-0.5 text-[11px] ${tool===k?'text-white':'text-ink'}`} style={tool===k?{background:'linear-gradient(160deg,#F4660F,#F9A24A)'}:undefined}><I size={20}/><span className="truncate max-w-full px-0.5">{t(l)}</span></button>)}</div>
   </div></div>
   <button aria-label={t('Приблизить')} data-testid="dr-zoom-in" className="absolute right-3 z-10 iconbtn shadow-card" style={{top:'calc(var(--sat) + 250px)'}} onClick={()=>zoomAt(1.4)}><Plus size={20}/></button>
   <button aria-label={t('Отдалить')} data-testid="dr-zoom-out" className="absolute right-3 z-10 iconbtn shadow-card" style={{top:'calc(var(--sat) + 308px)'}} onClick={()=>zoomAt(1/1.4)}><Minus size={20}/></button>
   {mode.walls&&<button data-testid="dr-roomsize" className="absolute left-3 z-10 h-11 px-3 rounded-full glass shadow-card text-[14px] flex items-center gap-1.5" style={{top:'calc(var(--sat) + 76px)'}} onClick={()=>{setPickCorner(false);setSheet('roomsize');}}><Plus size={17}/>{t('Комната по размерам')}</button>}
   {pickCorner&&<div className="absolute left-3 right-3 z-20 glass rounded-[16px] shadow-card px-3 py-2 text-[14px] flex items-center gap-2" style={{bottom:'calc(var(--sab) + 104px)'}} data-testid="pick-corner"><span className="flex-1">{t('Коснитесь угла, от которого строить комнату')}</span><button className="btn btn-s !min-h-[36px] !px-3 text-[14px]" onClick={()=>{setPickCorner(false);setSheet('roomsize');}}>{t('Отмена')}</button></div>}
   <button aria-label={t('Показать всё')} data-testid="dr-fit" className="absolute right-3 z-10 iconbtn shadow-card" style={{top:'calc(var(--sat) + 76px)'}} onClick={()=>fit(m)}><Maximize size={20}/></button>
   <button aria-label={t('Слои')} data-testid="dr-layers" className="absolute right-3 z-10 iconbtn shadow-card" style={{top:'calc(var(--sat) + 134px)'}} onClick={()=>setSheet('layers')}><Layers size={20}/></button>
   {mode.walls&&<button aria-label={t('Помещения')} data-testid="dr-rooms" className="absolute right-3 z-10 iconbtn shadow-card" style={{top:'calc(var(--sat) + 192px)'}} onClick={()=>setSheet('rooms')}><Home size={20}/>{faces.length>0&&<span className="absolute -top-1 -right-1 bg-acc text-white text-[11px] rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center num">{faces.length}</span>}</button>}
   <Sheet open={sheet==='roomsize'} onClose={()=>setSheet(null)} title={t('Комната по размерам')} testid="roomsize-sheet"><div className="space-y-3">
     <div className="grid grid-cols-2 gap-3"><NumField testid="rs-w" label="Длина (→)" unit="м" value={rr.w} onChange={v=>{if(v>0) setRr({...rr,w:v});}} required/><NumField testid="rs-h" label="Ширина (↑)" unit="м" value={rr.h} onChange={v=>{if(v>0) setRr({...rr,h:v});}} required/></div>
     <div className="flex gap-2"><button onClick={()=>setRr({...rr,inner:true})} className={`chip flex-1 justify-center ${rr.inner?'!bg-ink text-white':'!bg-soft'}`}>{t('В чистоте (замер)')}</button><button onClick={()=>setRr({...rr,inner:false})} className={`chip flex-1 justify-center ${!rr.inner?'!bg-ink text-white':'!bg-soft'}`}>{t('По осям стен')}</button></div>
     <div className="text-[13px] text-ink2">{t('Толщина стен')}: <span className="num">{m.defaultThickness}</span> {t('мм')} · {t('меняется в «Ещё»')}</div>
     {doc.projectId&&<TextField testid="rs-name" label="Название помещения" value={rr.name} onChange={v=>setRr({...rr,name:v})} placeholder={t('Кухня')}/>}
     <div className="bg-soft rounded-[18px] p-3 space-y-2"><div className="text-[15px]">{anchor?t('Привязка: от выбранного угла'):m.walls.length?t('Привязка: справа от плана'):t('Привязка: начало чертежа')}</div>
      {anchor&&<><div className="text-[13px] text-ink2">{t('В какую сторону от угла строить:')}</div><div className="grid grid-cols-4 gap-2">{([[-1,1,'↖'],[1,1,'↗'],[-1,-1,'↙'],[1,-1,'↘']] as const).map(([dx,dy,l])=><button key={l} data-testid={`rs-dir-${dx}${dy}`} onClick={()=>setRdir({x:dx,y:dy})} className={`h-11 rounded-[12px] text-[20px] ${rdir.x===dx&&rdir.y===dy?'bg-ink text-white':'bg-white'}`}>{l}</button>)}</div></>}
      <div className="flex gap-2">{m.walls.length>0&&<button data-testid="rs-pick" className="btn btn-s flex-1 !min-h-[44px] text-[14px]" onClick={()=>{setSheet(null);setPickCorner(true);}}>{anchor?t('Другой угол'):t('Выбрать угол на плане')}</button>}{anchor&&<button className="btn btn-s !min-h-[44px] text-[14px]" onClick={()=>setAnchor(null)}>{t('Сбросить')}</button>}</div></div>
     <button data-testid="rs-build" className="btn btn-p w-full" onClick={async()=>{const r=D.addRoomRect(m,{w:Math.round(rr.w*1000),h:Math.round(rr.h*1000),t:m.defaultThickness,inner:rr.inner,anchor:anchor??(m.walls.length?null:{x:0,y:0}),dir:anchor?rdir:{x:1,y:-1}});
       commit(r.model);setSheet(null);setAnchor(null);fit(r.model);
       if(doc.projectId){const f=D.findFaces(r.model).find(x=>pointInPolygon(r.center,x.center));if(f){const nm=rr.name.trim()||`${t('Помещение')} ${D.findFaces(r.model).length}`;const sv=await saveDrawingModel(docRef.current??doc,r.model);docRef.current=sv.doc;await linkFace(sv.doc,r.model,f,{...emptyRoom(doc.projectId,nm),height:r.model.defaultHeight/1000});setRooms(await projectRooms(doc.projectId));toast(`${nm}: ${q(f.area/1e6)} ${t('м²')} — ${t('размеры переданы в замер')}`);}}
       setRr({...rr,name:''});}}>{t('Построить')}</button>
   </div></Sheet>
   <Sheet open={sheet==='layers'} onClose={()=>setSheet(null)} title={t('Слои')} testid="layers-sheet"><div>{D.LAYERS.map(l=>{const off=m.layerOff.includes(l.key),lk=m.layerLocked.includes(l.key);return <div key={l.key} className="flex items-center gap-2 py-2 border-t border-line first:border-0"><span className="w-3 h-3 rounded-full" style={{background:D.LAYER_COLOR[l.key]}}/><span className="flex-1 text-[16px]">{t(l.label)}</span><button aria-label={t(off?'Показать':'Скрыть')} data-testid={`layer-vis-${l.key}`} className="iconbtn-soft" onClick={()=>commit({...m,layerOff:off?m.layerOff.filter(x=>x!==l.key):[...m.layerOff,l.key]})}>{off?<EyeOff size={18}/>:<Eye size={18}/>}</button><button aria-label={t(lk?'Разблокировать':'Заблокировать')} data-testid={`layer-lock-${l.key}`} className="iconbtn-soft" onClick={()=>commit({...m,layerLocked:lk?m.layerLocked.filter(x=>x!==l.key):[...m.layerLocked,l.key]})}>{lk?<Lock size={18} className="text-acc"/>:<Unlock size={18}/>}</button></div>;})}</div></Sheet>
   <Sheet open={sheet==='symbols'} onClose={()=>setSheet(null)} title={t('Условные знаки')}><div className="grid grid-cols-3 gap-2">{D.SYMBOLS.map(s=><button key={s.key} data-testid={`sym-${s.key}`} className={`btn !min-h-[56px] !px-1 text-[14px] ${symbol===s.key?'btn-p':'btn-s'}`} onClick={()=>{setSymbol(s.key);setSheet(null);}}>{t(s.label)}</button>)}</div></Sheet>
   <Sheet open={sheet==='text'} onClose={()=>setSheet(null)} title={t('Подпись')}><div className="space-y-3"><TextField testid="txt-val" value={textVal} onChange={setTextVal}/><button data-testid="txt-ok" className="btn btn-p w-full" disabled={!textVal.trim()} onClick={()=>{commit({...m,items:[...m.items,{id:uid(),type:'text',p:pendingText!,text:textVal.trim(),layer:'notes'}]});setSheet(null);setTool('select');}}>{t('Добавить')}</button></div></Sheet>
   <Sheet open={sheet==='rooms'} onClose={()=>setSheet(null)} title={t('Помещения на плане')} testid="rooms-sheet"><RoomsPanel doc={doc} model={m} faces={faces} rooms={rooms} onChanged={async()=>{if(doc.projectId) setRooms((await db.rooms.where('projectId').equals(doc.projectId).toArray()).filter(r=>!r.deletedAt));}}/></Sheet>
   <Sheet open={sheet==='more'} onClose={()=>setSheet(null)} title={doc.name}><div className="space-y-2"><TextField label="Название" value={doc.name} onChange={v=>{const d={...doc,name:v};setDoc(d);docRef.current=d;db.drawings.update(doc.id,{name:v});}}/><div className="grid grid-cols-2 gap-2"><NumField key="dt" label="Толщина новых стен" unit="мм" value={m.defaultThickness} onChange={v=>{if(v>0) commit({...m,defaultThickness:v});}}/><NumField key="dh" label="Высота помещений" unit="мм" value={m.defaultHeight} onChange={v=>{if(v>0) commit({...m,defaultHeight:v});}}/><NumField key="dg" label="Шаг сетки" unit="мм" value={m.grid} onChange={v=>{if(v>0) commit({...m,grid:v});}}/></div>
     <button data-testid="dr-export" className="btn btn-p w-full" onClick={()=>setSheet('export')}><Download size={18}/>{t('Экспорт и печать')}</button><button data-testid="dr-versions" className="btn btn-s w-full" onClick={()=>setSheet('versions')}><History size={18}/>{t('Версии')} ({doc.versions.length})</button></div></Sheet>
   <ExportSheet open={sheet==='export'} onClose={()=>setSheet(null)} onPdf={pdf} onSvg={exportSvg} onPng={exportPng} model={m}/>
   <Sheet open={sheet==='versions'} onClose={()=>setSheet(null)} title={t('Версии чертежа')} testid="versions-sheet"><Versions doc={doc} model={m} onSave={d=>{setDoc(d);docRef.current=d;}} onRestore={md=>{commit(md);setSheet(null);setTimeout(()=>fit(md),0);}}/></Sheet>
  </div>;
}
function ExportSheet({open,onClose,onPdf,onSvg,onPng,model}:{open:boolean;onClose:()=>void;onPdf:(s:'A4'|'A3',d?:number,o?:boolean)=>void;onSvg:()=>void;onPng:()=>void;model:D.DrawingModel}){
  const[s,setS]=useState<'A4'|'A3'>('A4');const[d,setD]=useState('auto');const b=D.modelBounds(model);const auto=b?D.fitScale(b.maxX-b.minX+1000,b.maxY-b.minY+1000,D.SHEETS[s]).denom:null;
  return <Sheet open={open} onClose={onClose} title={t('Экспорт и печать')}><div className="space-y-3"><div className="grid grid-cols-2 gap-3"><Select testid="ex-sheet" label="Лист" value={s} onChange={v=>setS(v as any)} options={[{value:'A4',label:'A4'},{value:'A3',label:'A3'}]}/><Select testid="ex-scale" label="Масштаб" value={d} onChange={setD} options={[{value:'auto',label:auto?`${t('Авто')} (1:${auto})`:t('Авто')},...D.SCALES.map(x=>({value:String(x),label:`1:${x}`}))]}/></div>
    <button data-testid="ex-pdf" className="btn btn-p w-full" onClick={()=>onPdf(s,d==='auto'?undefined:+d)}><Download size={18}/>PDF</button><div className="grid grid-cols-2 gap-2"><button data-testid="ex-png" className="btn btn-s" onClick={onPng}><ImageIcon size={18}/>PNG</button><button data-testid="ex-svg" className="btn btn-s" onClick={onSvg}><Spline size={18}/>SVG</button></div><button data-testid="ex-print" className="btn btn-s w-full" onClick={()=>onPdf(s,d==='auto'?undefined:+d,true)}><Printer size={18}/>{t('Открыть для печати')}</button><Notice kind="info">{t('PDF содержит название, дату, масштаб и лист. При печати выбирайте масштаб 100%, иначе размеры на бумаге изменятся.')}</Notice></div></Sheet>;
}
function Versions({doc,model,onSave,onRestore}:{doc:Drawing;model:D.DrawingModel;onSave:(d:Drawing)=>void;onRestore:(m:D.DrawingModel)=>void}){
  const[name,setName]=useState('');
  return <div className="space-y-3"><div className="grid grid-cols-[1fr_auto] gap-2"><TextField testid="ver-name" value={name} onChange={setName} placeholder={t('Название версии')}/><button data-testid="ver-save" className="btn btn-p" onClick={async()=>{const v={id:uid(),name:name.trim()||fmtDate(Date.now()),at:now(),model};const d={...doc,versions:[...doc.versions,v]};await db.drawings.update(doc.id,{versions:d.versions});onSave(d);setName('');toast(t('Версия сохранена'));}}>{t('Сохранить')}</button></div>{doc.versions.slice().reverse().map(v=><div key={v.id} className="flex items-center gap-2 py-2 border-t border-line"><div className="flex-1 min-w-0"><div className="text-[15px] truncate">{v.name}</div><div className="text-[12px] text-mute">{new Date(v.at).toLocaleString()} · {t('Стен')}: {v.model.walls.length}</div></div><button data-testid="ver-restore" className="btn btn-s !min-h-[44px] text-[14px]" onClick={()=>onRestore(v.model)}>{t('Вернуть')}</button></div>)}</div>;
}
function RoomsPanel({doc,model,faces,rooms,onChanged}:{doc:Drawing;model:D.DrawingModel;faces:D.Face[];rooms:Room[];onChanged:()=>void}){
  const[names,setNames]=useState<Record<string,string>>({});const[picks,setPicks]=useState<Record<string,string>>({});
  if(!doc.projectId) return <Notice>{t('Чертёж не привязан к объекту: помещения создавать негде.')}</Notice>;
  const link=async(f:D.Face,r:Room)=>{await linkFace(doc,model,f,r);onChanged();toast(t('Размеры переданы в замер'));};
  const lost=rooms.filter(r=>r.drawingId===doc.id&&!faces.find(f=>f.key===r.faceKey));const free=rooms.filter(r=>!r.faceKey||lost.includes(r));
  return <div className="space-y-3">{!faces.length&&<Notice kind="info">{t('Замкните стены в контур: помещение определится автоматически.')}</Notice>}
   {lost.length>0&&<Notice>{t('Контур изменён, связь потеряна')}: {lost.map(r=>r.name).join(', ')}. {t('В замере остались последние размеры. Привяжите помещение снова.')}</Notice>}
   {faces.map((f,i)=>{const r=rooms.find(x=>x.faceKey===f.key&&x.drawingId===doc.id);return <div key={f.key} data-testid="face-row" className="bg-soft rounded-[18px] p-3 space-y-2"><div className="flex justify-between gap-3"><span className="text-[16px] truncate">{r?r.name:`${t('Контур')} ${i+1}`}</span><span className="num text-[16px] shrink-0">{q(f.area/1e6,3)} {t('м²')}</span></div>
     {r?<div className="text-[13px] text-[#3f9a3d] flex items-center gap-1"><Link2 size={14}/>{t('Связано: замер следует за чертежом')}</div>:<>
      <div className="grid grid-cols-[1fr_auto] gap-2"><TextField testid="face-name" value={names[f.key]??''} onChange={v=>setNames(n=>({...n,[f.key]:v}))} placeholder={t('Название помещения')}/><button data-testid="face-create" className="btn btn-p !px-4" onClick={async()=>{const b={...emptyRoom(doc.projectId!,(names[f.key]||'').trim()||`${t('Помещение')} ${i+1}`),height:model.defaultHeight/1000};await link(f,b);}}>{t('Создать')}</button></div>
      {free.length>0&&<div className="grid grid-cols-[1fr_auto] gap-2"><select aria-label={t('Помещение')} className="field !bg-white" value={picks[f.key]??''} onChange={e=>setPicks(p=>({...p,[f.key]:e.target.value}))}><option value="">{t('Выбрать существующее')}</option>{free.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select><button className="btn btn-s !px-4" disabled={!picks[f.key]} onClick={()=>link(f,free.find(x=>x.id===picks[f.key])!)}>{t('Связать')}</button></div>}</>}
   </div>;})}
  </div>;
}
void getSettings;void tr;
