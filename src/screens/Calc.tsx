import React,{useEffect,useMemo,useState} from 'react';
import {useParams,useNavigate,useSearchParams} from 'react-router-dom';
import {useLiveQuery} from 'dexie-react-hooks';
import {Plus,Save,X,RotateCcw,PencilRuler} from 'lucide-react';
import {db,base,getSettings,patchSettings,now} from '../data/db';
import {calcById} from '../core/special';
import {defaults,runCalc,Inputs,Norms,Figure,Prim,InputDef} from '../core/calc';
import {computeRoom,metricValue,MetricKey} from '../core/room';
import {emptyModel,primsToItems,modelBounds} from '../core/drawing';
import {fmt} from '../core/units';
import {t,tr} from '../ui/i18n';
import {Header,NumField,Select,TextField,Notice,q,toast} from '../ui/kit';
export function FigureView({fig}:{fig:Figure}){
  const pts:[number,number][]=[];fig.prims.forEach((p:Prim)=>{if(p.k==='line'){pts.push(p.a,p.b);}else if(p.k==='circle'){pts.push([p.c[0]-p.r,p.c[1]-p.r],[p.c[0]+p.r,p.c[1]+p.r]);}else pts.push(p.p);});if(!pts.length) return null;
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);const W=maxX-minX||1,H=maxY-minY||1,pad=Math.max(W,H)*.06;const sw=Math.max(W,H)/300;
  return <div><div className="text-[14px] text-ink2 mb-1">{t(fig.title)}</div><svg className="static w-full bg-soft rounded-[16px]" style={{maxHeight:300}} viewBox={`${minX-pad} ${-maxY-pad} ${W+2*pad} ${H+2*pad}`} role="img" aria-label={t(fig.title)}>
    {fig.prims.map((p,i)=>p.k==='line'?<line key={i} x1={p.a[0]} y1={-p.a[1]} x2={p.b[0]} y2={-p.b[1]} stroke={p.w?'#F4660F':'#23262B'} strokeWidth={sw}/>:p.k==='circle'?<circle key={i} cx={p.c[0]} cy={-p.c[1]} r={p.r} fill="none" stroke="#23262B" strokeWidth={sw}/>:<text key={i} x={p.p[0]} y={-p.p[1]} fontSize={Math.max(W,H)/24} fill="#50545C">{p.t}</text>)}
  </svg></div>;
}
const isShown=(d:{when?:(i:Inputs)=>boolean},i:Inputs)=>!d.when||d.when(i);
export function CalcScreen(){
  const{id}=useParams();const[sp]=useSearchParams();const nav=useNavigate();const project=sp.get('project');const runId=sp.get('run');const def=calcById(id!);
  const[inp,setInp]=useState<Inputs|null>(null);const[norms,setNorms]=useState<Norms|null>(null);const[showNorms,setShowNorms]=useState(false);const[roomId,setRoomId]=useState('');
  const rooms=useLiveQuery(()=>project?db.rooms.where('projectId').equals(project).toArray().then(a=>a.filter(r=>!r.deletedAt).sort((x,y)=>x.createdAt-y.createdAt)):[],[project])??[];
  useEffect(()=>{(async()=>{if(!def) return;const d=defaults(def);const s=await getSettings();const ov=s.normOverrides[def.id]??{};if(runId){const r=await db.calcRuns.get(runId);if(r){setInp({...d.inputs,...r.inputs});setNorms({...d.norms,...r.norms});return;}}setInp(d.inputs);setNorms({...d.norms,...ov});})();},[id,runId]);
  const res=useMemo(()=>def&&inp&&norms?runCalc(def,inp,norms):null,[def,inp,norms]);
  if(!def) return <Header back title={t('Калькулятор не найден')}/>;if(!inp||!norms) return null;
  const setI=(k:string,v:any)=>setInp(x=>({...x!,[k]:v}));
  const fromRoom=(rid:string)=>{setRoomId(rid);const r=rooms.find(x=>x.id===rid);if(!r) return;const m=computeRoom(r);if(!m.ok){toast(t('В помещении не заполнены размеры'),'err');return;}const nx={...inp};for(const x of def.inputs) if(x.metric) nx[x.key]=Math.round(metricValue(m,x.metric as MetricKey)*1000)/1000;setInp(nx);toast(t('Объёмы взяты из замера'));};
  const hasMetric=def.inputs.some(x=>x.metric);
  const save=async()=>{if(!res?.result||!project) return;await db.calcRuns.add({...base(),projectId:project,roomId:roomId||null,calcId:def.id,title:def.title+(roomId?` · ${rooms.find(r=>r.id===roomId)?.name}`:''),inputs:inp,norms,result:res.result});await db.projects.update(project,{updatedAt:now()});toast(t('Расчёт сохранён в объекте'));nav(`/objects/${project}/materials`,{replace:true});};
  const toDrawing=async()=>{if(!res?.result?.figures) return;const m=emptyModel();m.grid=10;let ox=0;for(const f of res.result.figures){const items=primsToItems(f.prims,ox,0);m.items.push(...items,{id:crypto.randomUUID?.()??String(Math.random()),type:'text',p:{x:ox,y:-600},text:tr(f.title),layer:'notes'});const b=modelBounds({...m,items});ox=(b?.maxX??ox)+1200;}
    const d={...base(),projectId:project,name:tr(def.title),mode:'stairs',model:m,versions:[]};await db.drawings.add(d);nav(`/drawings/${d.id}`);};
  const Field=(x:InputDef)=>{if(x.rows) return <Rows key={x.key} def={x} value={inp[x.key]||[]} onChange={v=>setI(x.key,v)}/>;if(x.options) return <Select key={x.key} testid={`in-${x.key}`} label={x.label} value={String(inp[x.key])} onChange={v=>setI(x.key,v)} options={x.options}/>;return <NumField key={x.key} testid={`in-${x.key}`} label={x.label} unit={x.unit} value={inp[x.key]} onChange={v=>setI(x.key,v)}/>;};
  return <div className="tabbar-space min-h-full"><div className="hero-soft"><Header back title={t(def.title)}/></div>
   <div className="px-4 space-y-3 max-w-[640px] mx-auto">
    {def.note&&<Notice>{t(def.note)}</Notice>}
    {project&&hasMetric&&rooms.length>0&&<div className="card p-4"><Select testid="calc-room" label="Взять размеры из помещения" value={roomId} onChange={fromRoom} options={[{value:'',label:'Ввести вручную'},...rooms.map(r=>({value:r.id,label:r.name}))]}/></div>}
    <div className="card p-4"><div className="grid grid-cols-2 gap-3 [&>*:has(select)]:col-span-2">{def.inputs.filter(x=>isShown(x,inp)&&!x.rows).map(Field)}</div>{def.inputs.filter(x=>x.rows).map(Field)}</div>
    {def.norms.length>0&&<div className="card p-4"><button data-testid="norms-toggle" className="w-full text-left flex items-center" onClick={()=>setShowNorms(!showNorms)}><span className="h-sec flex-1">{t('Нормы расхода')}</span><span className="text-[14px] text-acc">{showNorms?t('Скрыть'):t('Изменить')}</span></button>
      {!showNorms&&<div className="text-[13px] text-ink2 mt-1">{def.norms.filter(x=>isShown(x,inp)).map(x=>`${t(x.label)}: ${fmt(norms[x.key],3)}${x.unit?' '+t(x.unit):''}`).join(' · ')}</div>}
      {showNorms&&<div className="mt-3 space-y-3"><Notice kind="info">{t('Стартовые значения типовые. Для сухих смесей укажите расход с упаковки производителя.')}</Notice><div className="grid grid-cols-2 gap-3">{def.norms.filter(x=>isShown(x,inp)).map(x=><NumField key={x.key} testid={`norm-${x.key}`} label={x.label} unit={x.unit} value={norms[x.key]} onChange={v=>setNorms({...norms,[x.key]:v})}/>)}</div><div className="grid grid-cols-2 gap-2"><button data-testid="norms-save" className="btn btn-s !px-2 text-[14px]" onClick={async()=>{const s=await getSettings();await patchSettings({normOverrides:{...s.normOverrides,[def.id]:norms}});toast(t('Нормы сохранены'));}}><Save size={17}/>{t('Запомнить')}</button><button className="btn btn-s !px-2 text-[14px]" onClick={async()=>{const s=await getSettings();const n={...s.normOverrides};delete n[def.id];await patchSettings({normOverrides:n});setNorms(defaults(def).norms);}}><RotateCcw size={17}/>{t('По умолчанию')}</button></div></div>}</div>}
    {res?.errors.length?<Notice kind="bad">{res.errors.map(e=><div key={e}>{e.split(':').map(x=>tr(x.trim())).join(': ')}</div>)}</Notice>:null}
    {res?.result&&<>
     {res.result.warnings.map(w=><Notice key={w}>{t(w)}</Notice>)}
     {res.result.steps.length>0&&<div className="card p-4"><h3 className="h-sec mb-1">{t('Расчёт')}</h3><div data-testid="calc-steps">{res.result.steps.map(s=><div key={s.label} className="py-2.5 border-t border-line first:border-0"><div className="flex justify-between gap-3"><span className="min-w-0 text-[15px]">{t(s.label)}</span><span className="num text-[16px] shrink-0">{fmt(s.value,s.d??3)} {t(s.unit)}</span></div><div className="text-[13px] text-mute">{tr(s.formula)}</div></div>)}</div></div>}
     {res.result.materials.length>0&&<div className="card p-4"><h3 className="h-sec mb-1">{t('Материалы')}</h3><div data-testid="calc-mats">{res.result.materials.map(m=><div key={m.name} className="flex justify-between gap-3 py-2.5 border-t border-line first:border-0"><div className="min-w-0"><div className="text-[15px]">{t(m.name)}</div>{m.note&&<div className="text-[13px] text-mute">{t(m.note)}</div>}</div><div className="num text-[16px] shrink-0">{q(m.qty)} {t(m.unit)}</div></div>)}</div></div>}
     {res.result.figures&&<div className="card p-4 space-y-3">{res.result.figures.map(f=><FigureView key={f.title} fig={f}/>)}<button data-testid="calc-to-drawing" className="btn btn-s w-full" onClick={toDrawing}><PencilRuler size={18}/>{t('Открыть как чертёж')}</button></div>}
     {project?<button data-testid="calc-save" className="btn btn-p w-full" onClick={save}><Save size={18}/>{t('Сохранить в объект')}</button>:<Notice kind="info">{t('Откройте калькулятор из объекта, чтобы сохранить расчёт в ведомость.')}</Notice>}
    </>}
   </div></div>;
}
function Rows({def,value,onChange}:{def:InputDef;value:any[];onChange:(v:any[])=>void}){
  const cols=def.rows!;const blank=Object.fromEntries(cols.map(c=>[c.key,c.def]));const set=(i:number,k:string,v:any)=>onChange(value.map((r,j)=>j===i?{...r,[k]:v}:r));
  return <div className="mt-3 space-y-2"><div className="lbl">{t(def.label)}</div>{value.map((r,i)=><div key={i} className="bg-soft rounded-[18px] p-3 space-y-2"><div className="grid grid-cols-[1fr_44px] gap-2"><TextField testid={`row-name-${i}`} value={r.name} onChange={v=>set(i,'name',v)}/><button aria-label={t('Удалить')} className="iconbtn-soft !bg-white !h-[52px]" onClick={()=>onChange(value.filter((_,j)=>j!==i))}><X size={18}/></button></div><div className="grid grid-cols-3 gap-2">{cols.filter(c=>c.key!=='name').map(c=>c.options?<div key={c.key} className="col-span-3"><Select label={c.label} value={r[c.key]} onChange={v=>set(i,c.key,v)} options={c.options}/></div>:<NumField key={c.key} label={c.label} value={r[c.key]} onChange={v=>set(i,c.key,v)}/>)}</div></div>)}<button data-testid="row-add" className="btn btn-s w-full" onClick={()=>onChange([...value,blank])}><Plus size={18}/>{t('Деталь')}</button></div>;
}
