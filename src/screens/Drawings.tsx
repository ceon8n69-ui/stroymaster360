import React,{useState} from 'react';
import {faceOpenings} from '../data/drawingSync';
import {useLiveQuery} from 'dexie-react-hooks';
import {useNavigate} from 'react-router-dom';
import {Plus,ArrowUpRight,Trash2,PencilRuler,LayoutGrid} from 'lucide-react';
import {db,base,now,saveRoom} from '../data/db';
import {Room,Drawing} from '../data/types';
import {emptyModel,DRAW_MODES,modelFromRooms,findFaces,faceToVertices,elevationModel} from '../core/drawing';
import {computeRoom,roomPolygon} from '../core/room';
import {t} from '../ui/i18n';
import {Header,Sheet,TextField,Select,Empty,Notice,confirmDlg,q,toast} from '../ui/kit';
import {IsoView} from '../ui/Iso';
export const modeNote=(tag:string)=>tag==='plan'?'Стены, проёмы, привязки и площади помещений.':tag==='auto'?'Чертёж строится автоматически, затем дополняется вручную.':'Режим черчения: линии, фигуры, размеры и подписи в точных миллиметрах. Автоматического расчёта нет.';
export function DrawingList({projectId}:{projectId?:string}){
  const nav=useNavigate();const data=useLiveQuery(async()=>{const d=(await db.drawings.toArray()).filter(x=>!x.deletedAt&&(!projectId||x.projectId===projectId)).sort((a,b)=>b.updatedAt-a.updatedAt);const p=await db.projects.toArray();return d.filter(x=>!x.projectId||p.find(q=>q.id===x.projectId&&!q.deletedAt)).map(x=>({d:x,p:p.find(q=>q.id===x.projectId)}));},[projectId]);
  if(!data) return null;if(!data.length) return <Empty icon={<PencilRuler size={30}/>} title="Чертежей пока нет" text="Постройте план из замеров или начертите с нуля."/>;
  return <div className="space-y-3">{data.map(({d,p})=><div key={d.id} className="card p-4" data-testid="drawing-card"><button className="w-full text-left" onClick={()=>nav(`/drawings/${d.id}`)}><div className="flex items-start gap-3"><div className="flex-1 min-w-0"><div className="text-[17px] truncate">{d.name}</div><div className="text-[13px] text-mute truncate">{t(DRAW_MODES.find(m=>m.key===d.mode)?.label??'')}{p?` · ${p.name}`:''}</div></div><span className="iconbtn-soft"><ArrowUpRight size={20}/></span></div>
    {d.model.walls.length>2&&<IsoView className="w-full h-[130px] mt-1" walls={d.model.walls} height={d.model.defaultHeight/1000}/>}</button>
    <div className="flex justify-between items-center mt-2 text-[13px] text-ink2"><span>{t('Стен')}: {d.model.walls.length} · {t('Версий')}: {d.versions.length}</span><button aria-label={t('Удалить')} data-testid="drawing-del" className="iconbtn-soft" onClick={async()=>{if(await confirmDlg('Удалить чертёж?',d.name)) await db.drawings.update(d.id,{deletedAt:now()});}}><Trash2 size={18}/></button></div></div>)}</div>;
}
/** Строит чертёж из замеров и связывает контуры с помещениями: дальше размеры одни на всё приложение. */
export async function planFromRooms(projectId:string,rooms:Room[],name:string,mode:string):Promise<Drawing>{
  const ok=rooms.filter(r=>computeRoom(r).ok&&!r.faceKey).sort((a,b)=>a.createdAt-b.createdAt);
  const{model,links}=modelFromRooms(ok.map(r=>({id:r.id,poly:roomPolygon(r),height:r.height||2.7,openings:r.openings})));
  const d:Drawing={...base(),projectId,name,mode,model,versions:[]};await db.drawings.add(d);const faces=findFaces(model);
  for(const l of links){const r=ok.find(x=>x.id===l.roomId)!;const f=faces.find(x=>x.key===l.key);if(!f) continue;
    await saveRoom({...r,shape:'poly',polyMode:'vertices',vertices:faceToVertices(f),drawingId:d.id,faceKey:f.key,openings:faceOpenings(f,[]).map(o=>({...o,depth:r.openings.find(x=>x.type===o.type&&Math.abs(x.width-o.width)<1e-6&&Math.abs(x.height-o.height)<1e-6)?.depth}))});}
  return d;
}
export function NewDrawingSheet({open,onClose,projectId,rooms}:{open:boolean;onClose:()=>void;projectId?:string;rooms?:Room[]}){
  const nav=useNavigate();const[name,setName]=useState('');const[mode,setMode]=useState('flat');const[pid,setPid]=useState(projectId??'');const[roomId,setRoomId]=useState('');
  const projects=useLiveQuery(()=>db.projects.toArray().then(a=>a.filter(p=>!p.deletedAt)),[])??[];const curP=projectId??pid;
  const allRooms=useLiveQuery(()=>curP?db.rooms.where('projectId').equals(curP).toArray().then(a=>a.filter(r=>!r.deletedAt).sort((x,y)=>x.createdAt-y.createdAt)):[],[curP])??rooms??[];
  const m=DRAW_MODES.find(x=>x.key===mode)!;const free=allRooms.filter(r=>computeRoom(r).ok&&!r.faceKey);
  const nm=name.trim()||t(m.label);
  const fresh=async()=>{const d:Drawing={...base(),projectId:curP||null,name:nm,mode,model:{...emptyModel(),...(m.walls?{}:{grid:10})},versions:[]};await db.drawings.add(d);onClose();nav(`/drawings/${d.id}`);};
  const fromRooms=async()=>{const d=await planFromRooms(curP,allRooms,nm,mode);onClose();toast(t('План построен. Контуры связаны с помещениями.'));nav(`/drawings/${d.id}`);};
  const elevation=async()=>{const r=allRooms.find(x=>x.id===roomId)??allRooms[0];if(!r) return;const c=computeRoom(r);if(!c.ok){toast(t('В помещении не заполнены размеры'),'err');return;}const h=r.ceiling?.kind==='sloped'?Math.max(r.ceiling.hLow,r.ceiling.hHigh):r.height;const d:Drawing={...base(),projectId:curP||null,name:`${t('Развёртка')} · ${r.name}`,mode,model:elevationModel(c.wallLengths,h,r.name),versions:[]};await db.drawings.add(d);onClose();nav(`/drawings/${d.id}`);};
  return <Sheet open={open} onClose={onClose} title={t('Новый чертёж')} testid="new-drawing"><div className="space-y-3">
   {!projectId&&<Select testid="nd-project" label="Объект" value={pid} onChange={setPid} options={[{value:'',label:'Без объекта'},...projects.map(p=>({value:p.id,label:p.name}))]}/>}
   <Select testid="nd-mode" label="Режим" value={mode} onChange={setMode} options={DRAW_MODES.map(x=>({value:x.key,label:x.label}))}/>
   <Notice kind="info">{t(modeNote(m.tag))}</Notice>
   <TextField testid="nd-name" label="Название" value={name} onChange={setName} placeholder={t(m.label)}/>
   {mode==='elevation'?<>{allRooms.length?<Select label="Помещение" value={roomId||allRooms[0]?.id} onChange={setRoomId} options={allRooms.map(r=>({value:r.id,label:r.name}))}/>:<Notice>{t('Нужно помещение с размерами.')}</Notice>}<button data-testid="nd-elev" className="btn btn-p w-full" disabled={!allRooms.length} onClick={elevation}>{t('Построить развёртку')}</button></>:<>
   {m.walls&&free.length>0&&<button data-testid="nd-from-rooms" className="btn btn-p w-full" onClick={fromRooms}><LayoutGrid size={18}/>{t('Построить из замеров')} ({free.length})</button>}
   <button data-testid="nd-empty" className={`btn w-full ${m.walls&&free.length>0?'btn-s':'btn-p'}`} onClick={fresh}><Plus size={18}/>{t('Начать с нуля')}</button></>}
   {mode==='stairs'&&<Notice kind="info">{t('Лестницу удобнее начать в калькуляторе: «Прайс» → «Калькуляторы» → «Лестница» → «Открыть как чертёж».')}</Notice>}
  </div></Sheet>;
}
export function DrawingsScreen(){const[open,setOpen]=useState(false);return <div className="tabbar-space min-h-full"><div className="hero-soft"><Header title={t('Чертежи')}/></div><div className="px-4 space-y-3 max-w-[640px] mx-auto"><button data-testid="drawing-new" className="btn btn-p w-full" onClick={()=>setOpen(true)}><Plus size={20}/>{t('Новый чертёж')}</button><DrawingList/></div><NewDrawingSheet open={open} onClose={()=>setOpen(false)}/></div>;}
