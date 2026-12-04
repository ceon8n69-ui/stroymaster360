import React,{useMemo,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {useLiveQuery} from 'dexie-react-hooks';
import {Plus,X,RotateCcw,ReceiptText,Search} from 'lucide-react';
import {db,newEstimate,worksToEstimate} from '../data/db';
import {Room,PriceItem} from '../data/types';
import {RoomMetrics} from '../core/room';
import {RoomWork,Surf,SurfKind,WorkMode,SURF_KINDS,MODE_UNIT,PM_HINT,surfQty,workQty,workCost,surfLabel,sameSurf,modeFromUnit,surfFromMetric} from '../core/works';
import {money,toKop,fromKop} from '../core/money';
import {uid} from '../core/drawing';
import {t,tr} from '../ui/i18n';
import {NumField,TextField,Sheet,Notice,q,toast} from '../ui/kit';
const MODE_SHORT:Record<WorkMode,string>={m2:'м²',pm:'п.м.',pcs:'шт',m3:'м³'};
export function surfacesOf(m:RoomMetrics,room:Room):Surf[]{
  const s:Surf[]=[{kind:'floor'},{kind:'ceiling'},{kind:'walls'}];
  m.wallLengths.forEach((_,i)=>s.push({kind:'wall',wall:i}));
  if((room.openings??[]).length) s.push({kind:'openings'});
  if(m.slopesArea>0||(room.openings??[]).length) s.push({kind:'slopes'});
  return s;
}
/** Фронт работ: выбрать поверхность, добавить работы, посчитать по м² или пог. м. */
export function WorksPanel({room,m,onChange,fixedSurf,projectId}:{room:Room;m:RoomMetrics;onChange:(w:RoomWork[])=>void;fixedSurf?:Surf|null;projectId:string}){
  const works=room.works??[];const[cur,setCur]=useState<Surf>(fixedSurf??{kind:'walls'});const surf=fixedSurf??cur;
  const[pick,setPick]=useState(false);const[toEst,setToEst]=useState(false);
  const list=works.filter(w=>sameSurf(w.surf,surf));const def=SURF_KINDS.find(k=>k.kind===surf.kind)!;
  const set=(id:string,p:Partial<RoomWork>)=>onChange(works.map(w=>w.id===id?{...w,...p}:w));
  const area=surfQty(m,surf,'m2'),pm=surfQty(m,surf,'pm');
  const totalRoom=works.reduce((s,w)=>s+workCost(m,w),0),totalSurf=list.reduce((s,w)=>s+workCost(m,w),0);
  const counts=useMemo(()=>{const c=new Map<string,number>();for(const w of works){const k=w.surf.kind==='wall'?`wall:${w.surf.wall}`:w.surf.kind;c.set(k,(c.get(k)??0)+1);}return c;},[works]);
  const add=(name:string,mode:WorkMode,price:number,kind:'work'|'material',priceItemId?:string)=>{const md=def.modes.includes(mode)?mode:def.modes[0];onChange([...works,{id:uid(),surf:{...surf},name,mode:md,price,kind,qty:null,factor:1,priceItemId:priceItemId??null,thick:md==='m3'?50:undefined}]);};
  return <div className="space-y-3" data-testid="works">
    {!fixedSurf&&<div className="flex gap-2 overflow-x-auto noscroll -mx-1 px-1">{surfacesOf(m,room).map(s=>{const k=s.kind==='wall'?`wall:${s.wall}`:s.kind;const n=counts.get(k)??0;const on=sameSurf(s,surf);return <button key={k} data-testid={`surf-${k}`} onClick={()=>setCur(s)} className={`chip shrink-0 !h-10 ${on?'!bg-ink text-white':'!bg-soft'}`}>{surfLabel(s,t)}{n>0&&<span className={`num text-[12px] rounded-full min-w-[20px] h-5 px-1.5 inline-flex items-center justify-center ${on?'bg-white/25':'bg-acc text-white'}`}>{n}</span>}</button>;})}</div>}
    <div className="bg-soft rounded-[16px] p-3 text-[14px] grid grid-cols-2 gap-2">
      <div><div className="text-mute text-[12px]">{surf.kind==='openings'?t('Площадь проёмов'):t('Площадь')}</div><div className="num text-[17px]">{area!=null?q(area):'—'} {t('м²')}</div></div>
      <div><div className="text-mute text-[12px]">{t('Погонные метры')}</div><div className="num text-[17px]">{pm!=null?q(pm):'—'} {t('м')}</div><div className="text-[11px] text-mute leading-tight">{t(PM_HINT[surf.kind])}</div></div>
      {surf.kind==='wall'&&m.unassignedArea>0&&<div className="col-span-2 text-[12px] text-warn">{t('Есть проёмы без указанной стены — укажите стену у проёма, чтобы вычесть его здесь.')}</div>}
    </div>
    {list.map(w=>{const auto=surfQty(m,w.surf,w.mode,w.thick);const qty=workQty(m,w);return <div key={w.id} data-testid="work-row" className="rounded-[18px] border border-line p-3 space-y-2">
      <div className="flex gap-2 items-center"><div className="flex-1 min-w-0"><TextField testid="work-name" value={tr(w.name)} onChange={v=>set(w.id,{name:v})}/></div><button aria-label={t('Удалить')} className="iconbtn-soft" onClick={()=>onChange(works.filter(x=>x.id!==w.id))}><X size={18}/></button></div>
      <div className="flex gap-1 bg-soft rounded-[14px] p-1">{def.modes.map(md=><button key={md} data-testid={`work-mode-${md}`} onClick={()=>set(w.id,{mode:md,qty:null,thick:md==='m3'?(w.thick??50):w.thick})} className={`flex-1 h-9 rounded-[11px] text-[14px] ${w.mode===md?'bg-white shadow-card font-medium':'text-ink2'}`}>{t(MODE_SHORT[md])}</button>)}</div>
      <div className={`grid gap-2 ${w.mode==='m3'?'grid-cols-4':'grid-cols-3'}`}>
        <NumField testid="work-qty" label={`${t('Объём')}, ${t(MODE_SHORT[w.mode])}`} value={qty} onChange={v=>set(w.id,{qty:v})} required/>
        {w.mode==='m3'&&<NumField label="Слой, мм" value={w.thick??0} onChange={v=>set(w.id,{thick:v,qty:null})} required/>}
        <NumField label="× коэф." value={w.factor} onChange={v=>{if(v>0) set(w.id,{factor:v,qty:null});}} required/>
        <NumField testid="work-price" label={`₴ / ${t(MODE_SHORT[w.mode])}`} value={fromKop(w.price)} onChange={v=>set(w.id,{price:toKop(v)})}/>
      </div>
      <div className="flex items-center justify-between gap-2 text-[13px]">{w.qty!=null?<button className="text-acc inline-flex items-center gap-1" onClick={()=>set(w.id,{qty:null})}><RotateCcw size={14}/>{t('Из замера')}: {auto!=null?q(auto*(w.factor||1),3):'—'}</button>:<span className="text-mute">{t('Из замера')}</span>}<span className="text-[18px] num" data-testid="work-cost">{money(workCost(m,w))}</span></div>
    </div>;})}
    {!list.length&&<div className="text-[14px] text-ink2">{t('Работ на этой поверхности пока нет.')}</div>}
    <button data-testid="work-add" className="btn btn-s w-full" onClick={()=>setPick(true)}><Plus size={18}/>{t('Работа на')} {surfLabel(surf,t).toLowerCase()}</button>
    <div className="flex items-baseline justify-between pt-1"><span className="text-[14px] text-ink2">{surfLabel(surf,t)}: <span className="num">{money(totalSurf)}</span></span><span className="text-[14px] text-ink2">{t('Всё помещение')}: <b className="text-[18px] num font-medium text-ink" data-testid="works-total">{money(totalRoom)}</b></span></div>
    {works.length>0&&<button data-testid="works-to-est" className="btn btn-p w-full" onClick={()=>setToEst(true)}><ReceiptText size={18}/>{t('Перенести фронт работ в смету')}</button>}
    <PickWork open={pick} onClose={()=>setPick(false)} surf={surf} onPick={(p,custom)=>{if(p) add(p.name,modeFromUnit(p.unit),Math.round(p.price*(p.coef||1)),p.kind,p.id);else add(custom||t('Работа'),def.modes[0],0,'work');setPick(false);}}/>
    <ToEstimate open={toEst} onClose={()=>setToEst(false)} room={room} projectId={projectId}/>
  </div>;
}
function PickWork({open,onClose,surf,onPick}:{open:boolean;onClose:()=>void;surf:Surf;onPick:(p:PriceItem|null,custom?:string)=>void}){
  const prices=useLiveQuery(()=>db.priceItems.toArray().then(a=>a.filter(x=>!x.deletedAt)),[])??[];const[s,setS]=useState('');const[kind,setKind]=useState<'work'|'material'>('work');
  const fit=(p:PriceItem)=>{const sf=surfFromMetric(p.metric);return sf?sf.kind===surf.kind||(surf.kind==='wall'&&sf.kind==='walls'):false;};
  const list=prices.filter(p=>p.kind===kind&&(!s||tr(p.name).toLowerCase().includes(s.toLowerCase())||tr(p.category).toLowerCase().includes(s.toLowerCase()))).sort((a,b)=>Number(fit(b))-Number(fit(a)));
  return <Sheet open={open} onClose={onClose} title={`${t('Работа на')} ${surfLabel(surf,t).toLowerCase()}`} testid="work-pick"><div className="space-y-3">
    <div className="flex gap-2"><button onClick={()=>setKind('work')} className={`chip flex-1 justify-center ${kind==='work'?'!bg-ink text-white':'!bg-soft'}`}>{t('Работы')}</button><button onClick={()=>setKind('material')} className={`chip flex-1 justify-center ${kind==='material'?'!bg-ink text-white':'!bg-soft'}`}>{t('Материалы')}</button></div>
    <div className="relative"><Search size={18} className="absolute left-3 top-[17px] text-mute"/><input data-testid="work-search" className="field !pl-10" value={s} onChange={e=>setS(e.target.value)} placeholder={t('Поиск по прайсу')}/></div>
    {s.trim()&&<button data-testid="work-custom" className="btn btn-s w-full" onClick={()=>onPick(null,s.trim())}><Plus size={18}/>{t('Своя работа')}: «{s.trim()}»</button>}
    <div>{list.slice(0,80).map(p=><button key={p.id} data-testid="work-pick-item" className="w-full text-left flex items-center gap-3 py-3 border-t border-line" onClick={()=>onPick(p)}><span className="flex-1 min-w-0"><span className="block text-[16px]">{t(p.name)}{fit(p)&&<span className="ml-2 text-[11px] text-acc align-middle">●</span>}</span><span className="block text-[13px] text-mute">{t(p.category)}</span></span><span className={`num text-[15px] text-right ${p.price?'':'text-mute'}`}>{p.price?money(Math.round(p.price*(p.coef||1))):t('нет цены')}<span className="text-[12px] text-mute"> / {t(p.unit)}</span></span></button>)}
    {!list.length&&<div className="text-[14px] text-ink2 py-2">{t('В прайсе не найдено. Добавьте свою работу кнопкой выше.')}</div>}</div>
    {!s.trim()&&<button className="btn btn-s w-full" onClick={()=>onPick(null)}><Plus size={18}/>{t('Своя работа')}</button>}
  </div></Sheet>;
}
function ToEstimate({open,onClose,room,projectId}:{open:boolean;onClose:()=>void;room:Room;projectId:string}){
  const nav=useNavigate();const est=useLiveQuery(()=>db.estimates.where('projectId').equals(projectId).toArray().then(a=>a.filter(e=>!e.deletedAt&&e.status==='draft')),[projectId])??[];
  const go=async(id:string)=>{const r=await worksToEstimate(id,room,s=>surfLabel(s,tr));onClose();toast(`${t('Добавлено')}: ${r.added}, ${t('обновлено')}: ${r.updated}`);nav(`/estimates/${id}`);};
  return <Sheet open={open} onClose={onClose} title={t('Перенести в смету')} testid="works-est"><div className="space-y-2">
    <Notice kind="info">{t('Строки сметы следят за замером: поменяете размеры — объёмы пересчитаются. Повторный перенос обновит строки, а не задвоит их.')}</Notice>
    {est.map(e=><button key={e.id} data-testid="works-est-pick" className="btn btn-s w-full" onClick={()=>go(e.id)}>{e.name} · {e.number}</button>)}
    <button data-testid="works-est-new" className="btn btn-p w-full" onClick={async()=>{const e=await newEstimate(projectId,`${t('Смета')} · ${room.name}`);await go(e.id);}}><Plus size={18}/>{t('Новая смета')}</button>
  </div></Sheet>;
}
export const SURF_KIND_LIST:SurfKind[]=SURF_KINDS.map(k=>k.kind);
