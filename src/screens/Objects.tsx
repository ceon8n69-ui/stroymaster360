import React,{useMemo,useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {useNavigate} from 'react-router-dom';
import {Plus,Settings as Cog,ArrowUpRight,Ruler,Calendar,Building2,Layers,Search} from 'lucide-react';
import {db,base,emptyRoom,saveRoom,getSettings} from '../data/db';
import {Project,PROJECT_TYPES,PROJECT_STATUS,Room} from '../data/types';
import {computeRoom,roomPolygon} from '../core/room';
import {projectFinance} from '../core/finance';
import {money} from '../core/money';
import {computeTotals} from '../core/estimate';
import {uid} from '../core/drawing';
import {t} from '../ui/i18n';
import {Sheet,NumField,TextField,Select,Empty,q,toast,today,Notice} from '../ui/kit';
import {IsoView,TickChart} from '../ui/Iso';
import {isIOS,isNative} from '../ui/platform';
export const Logo=({white}:{white?:boolean})=><svg className="static" width="30" height="30" viewBox="0 0 30 30" aria-hidden><path d="M15 2 a13 13 0 1 0 0.01 0 Z" fill={white?'#fff':'#F4660F'} opacity=".45"/><path d="M15 2 v13 l-9.2 9.2 A13 13 0 0 1 15 2Z" fill={white?'#fff':'#F4660F'}/></svg>;
export function ProjectForm({init,onDone}:{init?:Project;onDone:(p:Project)=>void}){
  const[p,set]=useState<Project>(init??{...base(),name:'',type:'Квартира',address:'',client:'',phone:'',startDate:today(),status:'Замер',notes:''});
  const up=(k:keyof Project)=>(v:string)=>set(x=>({...x,[k]:v}));
  return <div className="space-y-3">
    <TextField testid="p-name" label="Название" value={p.name} onChange={up('name')} placeholder={t('Например, Квартира на Победы')}/>
    <div className="grid grid-cols-2 gap-3"><Select testid="p-type" label="Тип" value={p.type} onChange={up('type')} options={PROJECT_TYPES.map(v=>({value:v,label:v}))}/><Select label="Статус" value={p.status} onChange={up('status')} options={PROJECT_STATUS.map(v=>({value:v,label:v}))}/></div>
    <TextField label="Адрес" value={p.address} onChange={up('address')}/>
    <div className="grid grid-cols-2 gap-3"><TextField label="Заказчик" value={p.client} onChange={up('client')}/><TextField label="Телефон" type="tel" value={p.phone} onChange={up('phone')}/></div>
    <TextField label="Дата начала" type="date" value={p.startDate} onChange={up('startDate')}/>
    <TextField label="Примечания" area value={p.notes} onChange={up('notes')}/>
    <button data-testid="p-save" className="btn btn-p w-full" disabled={!p.name.trim()} onClick={async()=>{const n={...p,name:p.name.trim(),updatedAt:Date.now()};await db.projects.put(n);onDone(n);}}>{t('Сохранить')}</button>
  </div>;
}
/** Быстрый замер: объект → помещение → размеры → проёмы → сохранить → к расчёту. */
export function QuickMeasure({open,onClose,projectId}:{open:boolean;onClose:()=>void;projectId?:string}){
  const nav=useNavigate();const projects=useLiveQuery(()=>db.projects.toArray().then(a=>a.filter(p=>!p.deletedAt).sort((x,y)=>y.updatedAt-x.updatedAt)),[])??[];
  const[pid,setPid]=useState(projectId??'');const[newP,setNewP]=useState('');const cur=pid||projects[0]?.id||'';
  const rooms=useLiveQuery(()=>cur?db.rooms.where('projectId').equals(cur).toArray().then(a=>a.filter(r=>!r.deletedAt).sort((x,y)=>x.createdAt-y.createdAt)):[],[cur])??[];
  const[rid,setRid]=useState('new');const[name,setName]=useState('');const[L,sL]=useState(0);const[W,sW]=useState(0);const[H,sH]=useState(2.7);const[ops,setOps]=useState<{id:string;type:'window'|'door';width:number;height:number;count:number}[]>([]);
  const loadRoom=(id:string)=>{setRid(id);const r=rooms.find(x=>x.id===id);if(r){sL(r.length);sW(r.width);sH(r.height);setOps(r.openings.filter(o=>!o.fromDrawing) as any);}else{sL(0);sW(0);sH(2.7);setOps([]);}};
  const metrics=computeRoom({shape:'rect',length:L,width:W,height:H,vertices:[],ceiling:{kind:'flat'},levels:[],openings:ops});
  const save=async(go:boolean)=>{
    let project=cur;if(!projects.length||cur==='__new'){if(!newP.trim()){toast(t('Укажите название объекта'),'err');return;}const p:Project={...base(),name:newP.trim(),type:'Квартира',address:'',client:'',phone:'',startDate:today(),status:'Замер',notes:''};await db.projects.add(p);project=p.id;}
    const ex=rooms.find(x=>x.id===rid);const r:Room=ex?{...ex,shape:ex.faceKey?ex.shape:'rect',length:L,width:W,height:H,openings:[...ex.openings.filter(o=>o.fromDrawing),...ops]}:{...emptyRoom(project,name.trim()||t('Помещение')),length:L,width:W,height:H,openings:ops};
    if(!computeRoom(r).ok){toast(t('Проверьте размеры'),'err');return;}
    await saveRoom(r);await db.projects.update(project,{updatedAt:Date.now()});onClose();setName('');sL(0);sW(0);setOps([]);setRid('new');toast(t('Замер сохранён'));
    nav(go?`/objects/${project}/estimates?room=${r.id}`:`/objects/${project}/rooms`);
  };
  const exLocked=rooms.find(x=>x.id===rid)?.faceKey;
  return <Sheet open={open} onClose={onClose} title={t('Добавить замер')} testid="quick"><div className="space-y-3">
    {projects.length>0?<Select testid="q-project" label="Объект" value={cur} onChange={setPid} options={[...projects.map(p=>({value:p.id,label:p.name})),{value:'__new',label:'+ Новый объект'}]}/>:null}
    {(!projects.length||cur==='__new')&&<TextField testid="q-newp" label="Название объекта" value={newP} onChange={setNewP}/>}
    <Select testid="q-room" label="Помещение" value={rid} onChange={loadRoom} options={[{value:'new',label:'+ Новое помещение'},...rooms.map(r=>({value:r.id,label:r.name}))]}/>
    {rid==='new'&&<TextField testid="q-rname" label="Название" value={name} onChange={setName} placeholder={t('Кухня')}/>}
    {exLocked?<Notice>{t('Контур этого помещения ведётся на чертеже. Измените его там или в карточке помещения.')}</Notice>:<div className="grid grid-cols-3 gap-2"><NumField testid="q-l" label="Длина" unit="м" value={L} onChange={sL}/><NumField testid="q-w" label="Ширина" unit="м" value={W} onChange={sW}/><NumField testid="q-h" label="Высота" unit="м" value={H} onChange={sH}/></div>}
    {ops.map((o,i)=><div key={o.id} className="grid grid-cols-[1fr_1fr_60px_44px] gap-2 items-end"><NumField label={o.type==='door'?'Дверь, ширина':'Окно, ширина'} value={o.width} onChange={v=>setOps(a=>a.map((x,j)=>j===i?{...x,width:v}:x))}/><NumField label="Высота" value={o.height} onChange={v=>setOps(a=>a.map((x,j)=>j===i?{...x,height:v}:x))}/><NumField label="Шт" min={1} value={o.count} onChange={v=>setOps(a=>a.map((x,j)=>j===i?{...x,count:v}:x))}/><button aria-label={t('Удалить')} className="iconbtn-soft mb-1" onClick={()=>setOps(a=>a.filter((_,j)=>j!==i))}>×</button></div>)}
    <div className="grid grid-cols-2 gap-2"><button data-testid="q-add-window" className="btn btn-s" onClick={()=>setOps(a=>[...a,{id:uid(),type:'window',width:1.5,height:1.4,count:1}])}>+ {t('Окно')}</button><button data-testid="q-add-door" className="btn btn-s" onClick={()=>setOps(a=>[...a,{id:uid(),type:'door',width:.9,height:2.1,count:1}])}>+ {t('Дверь')}</button></div>
    {metrics.ok&&<div className="bg-soft rounded-[18px] p-3 grid grid-cols-3 gap-2 text-[13px]"><div><div className="text-mute">{t('Пол')}</div><div className="text-[17px] num">{q(metrics.floorArea)} {t('м²')}</div></div><div><div className="text-mute">{t('Стены чисто')}</div><div className="text-[17px] num">{q(metrics.wallNet)} {t('м²')}</div></div><div><div className="text-mute">{t('Объём')}</div><div className="text-[17px] num">{q(metrics.volume)} {t('м³')}</div></div></div>}
    <div className="grid grid-cols-2 gap-2"><button data-testid="q-save" className="btn btn-s" onClick={()=>save(false)}>{t('Сохранить')}</button><button data-testid="q-go" className="btn btn-p" onClick={()=>save(true)}>{t('К расчёту работ')}</button></div>
  </div></Sheet>;
}
export function ObjectsScreen(){
  const nav=useNavigate();const[quick,setQuick]=useState(false);const[add,setAdd]=useState(false);const[s,setS]=useState('');
  const data=useLiveQuery(async()=>{const projects=(await db.projects.toArray()).filter(p=>!p.deletedAt).sort((a,b)=>b.updatedAt-a.updatedAt);const rooms=(await db.rooms.toArray()).filter(r=>!r.deletedAt);const est=(await db.estimates.toArray()).filter(e=>!e.deletedAt);const txs=(await db.txs.toArray()).filter(x=>!x.deletedAt);const drawings=(await db.drawings.toArray()).filter(d=>!d.deletedAt);return{projects,rooms,est,txs,drawings,settings:await getSettings()};},[]);
  const active=data?.projects[0];
  const fin=useMemo(()=>active&&data?projectFinance(data.est.filter(e=>e.projectId===active.id),data.txs.filter(x=>x.projectId===active.id)):null,[data,active]);
  const series=useMemo(()=>{if(!active||!data) return[];const days=Array.from({length:30},(_,i)=>{const d=new Date();d.setDate(d.getDate()-29+i);return d.toISOString().slice(0,10);});return days.map(d=>data.txs.filter(x=>x.projectId===active.id&&x.type==='advance'&&x.date===d).reduce((a,x)=>a+x.amount,0));},[data,active]);
  if(!data) return null;
  const list=data.projects.filter(p=>!s||(p.name+p.client+p.address).toLowerCase().includes(s.toLowerCase()));
  const backupOld=(isIOS()&&!isNative())&&data.projects.length>0&&(!data.settings.lastBackupAt||Date.now()-data.settings.lastBackupAt>7*864e5);
  const pct=fin?.paidPct??0;const[pi,pf]=pct.toFixed(2).split('.');
  const activeRooms=active?data.rooms.filter(r=>r.projectId===active.id):[];const activeArea=activeRooms.reduce((a,r)=>{const m=computeRoom(r);return a+(m.ok?m.floorArea:0);},0);const[areaI,areaF]=q(activeArea).split(',');const draftSum=active?data.est.filter(e=>e.projectId===active.id).reduce((a,e)=>a+computeTotals(e).total,0):0;
  return <div className="tabbar-space min-h-full">
    <div className="hero safe-top px-4 pb-24">
      <div className="flex items-center gap-2.5 min-h-[48px] text-white"><Logo white/><span className="text-[21px] font-medium flex-1">{t('Строймастер 360')}</span><button aria-label={t('Настройки')} data-testid="open-settings" className="iconbtn" onClick={()=>nav('/settings')}><Cog size={20}/></button></div>
      {active?<button className="block w-full text-left text-white mt-5" onClick={()=>nav(`/objects/${active.id}/finance`)}>
        {fin&&fin.contract>0?<><div data-testid="hero-big" className="text-[52px] leading-none font-light num">{pi}<span className="opacity-70">,{pf}%</span></div><div className="text-[19px] font-light mt-2 truncate">{t('Оплачено')} · {active.name}</div></>:<><div data-testid="hero-big" className="text-[52px] leading-none font-light num">{areaI}<span className="opacity-70">{areaF?`,${areaF}`:''} {t('м²')}</span></div><div className="text-[19px] font-light mt-2 truncate">{t('Площадь пола')} · {active.name}</div></>}
        <div className="grid grid-cols-2 gap-4 mt-4"><div>{fin&&fin.contract>0?<><div className="text-[17px] num truncate">{money(fin.remaining)}</div><div className="text-[13px] opacity-80">{t('Остаток оплаты')}</div></>:<><div className="text-[17px] num truncate">{money(draftSum)}</div><div className="text-[13px] opacity-80">{t('Смета, не утверждена')}</div></>}</div><div><div className="text-[17px] num">{activeRooms.length}</div><div className="text-[13px] opacity-80">{t('Помещений')}</div></div></div>
      </button>:<div className="text-white mt-5"><div className="text-[34px] leading-tight font-light">{t('Замер, смета, чертёж — в одном месте')}</div></div>}
      <button data-testid="add-measure" className="btn w-full mt-5 bg-white text-ink text-[17px] min-h-[60px]" onClick={()=>setQuick(true)}><span className="w-9 h-9 rounded-[12px] flex items-center justify-center text-white" style={{background:'linear-gradient(135deg,#F4660F,#FB8A2E)'}}><Ruler size={19}/></span>{t('Добавить замер')}</button>
    </div>
    <div className="px-4 -mt-16 space-y-4 max-w-[640px] mx-auto">
      {active&&series.some(v=>v>0)&&<div className="card p-4"><div className="flex justify-between text-[14px] mb-2"><span>{t('Платежи за 30 дней')}</span><span className="num text-ink2">{money(series.reduce((a,b)=>a+b,0))}</span></div><TickChart values={series} height={84}/></div>}
      {!(active&&series.some(v=>v>0))&&<div className="h-1"/>}
      {import.meta.env.VITE_SINGLE&&<Notice kind="info">{t('Это просмотр с примером данных. Сохранение файлов и работа без сети доступны в установленной версии.')}</Notice>}
      {backupOld&&!import.meta.env.VITE_SINGLE&&<button className="block w-full text-left" onClick={()=>nav('/settings')}><Notice>{t('На iPhone браузер может очистить данные. Сделайте резервную копию.')}</Notice></button>}
      <div className="flex items-center gap-2 pt-1"><h2 className="h-sec flex-1">{t('Объекты')}</h2><button data-testid="new-project" className="chip !bg-white" onClick={()=>setAdd(true)}><Plus size={18}/>{t('Новый')}</button></div>
      {data.projects.length>4&&<label className="relative block"><Search size={18} className="absolute left-4 top-[17px] text-mute"/><input className="field !bg-white pl-11" placeholder={t('Поиск')} value={s} onChange={e=>setS(e.target.value)}/></label>}
      {!data.projects.length&&<Empty icon={<Building2 size={30}/>} title="Пока нет объектов" text="Создайте первый объект или сразу добавьте замер." action={<button className="btn btn-p" onClick={()=>setAdd(true)}>{t('Создать объект')}</button>}/>}
      {list.map(p=>{const rooms=data.rooms.filter(r=>r.projectId===p.id);const dr=data.drawings.find(d=>d.projectId===p.id&&d.model.walls.length>2);const area=rooms.reduce((a,r)=>{const m=computeRoom(r);return a+(m.ok?m.floorArea:0);},0);const polys=rooms.filter(r=>computeRoom(r).ok).map(roomPolygon);const h=rooms[0]?.height||2.7;
        return <button key={p.id} data-testid="project-card" className="card w-full text-left p-4 block active:bg-soft" onClick={()=>nav(`/objects/${p.id}`)}>
          <div className="flex items-start gap-3"><div className="flex-1 min-w-0"><div className="text-[18px] font-medium truncate">{p.name}</div><div className="text-[14px] text-ink2 truncate mt-0.5">{t(p.type)}{p.address?` · ${p.address}`:''}</div></div><span className="iconbtn-soft"><ArrowUpRight size={20}/></span></div>
          {(dr||polys.length>0)&&<IsoView className="w-full h-[150px] mt-2" walls={dr?.model.walls} floors={polys} height={dr?dr.model.defaultHeight/1000:h}/>}
          <div className="flex flex-wrap gap-2 mt-3 text-[13px] text-ink2"><span className="inline-flex items-center gap-1.5 bg-soft rounded-full px-3 h-8"><Layers size={14}/>{q(area)} {t('м²')}</span><span className="inline-flex items-center gap-1.5 bg-soft rounded-full px-3 h-8"><span className="w-2.5 h-2.5 rounded-full border-[3px] border-acc"/>{t(p.status)}</span>{p.startDate&&<span className="inline-flex items-center gap-1.5 bg-soft rounded-full px-3 h-8"><Calendar size={14}/>{p.startDate.split('-').reverse().join('.')}</span>}</div>
        </button>;})}
    </div>
    <QuickMeasure open={quick} onClose={()=>setQuick(false)}/>
    <Sheet open={add} onClose={()=>setAdd(false)} title={t('Новый объект')}><ProjectForm onDone={p=>{setAdd(false);nav(`/objects/${p.id}`);}}/></Sheet>
  </div>;
}
