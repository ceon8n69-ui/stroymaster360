import React,{useMemo,useRef,useState} from 'react';
import {useParams,useNavigate,useSearchParams} from 'react-router-dom';
import {useLiveQuery} from 'dexie-react-hooks';
import {MoreHorizontal,Plus,ArrowUpRight,Trash2,DoorOpen,PencilRuler,ReceiptText,Package,CheckCircle2,Wallet,FileText,Camera,Share2,Eye,Pencil,Calculator,Move,Box} from 'lucide-react';
import {open3D} from './open3d';
import {db,emptyRoom,saveRoom,newEstimate,base,trashProject,getSettings,nextDocNumber,now,newEstimateItem} from '../data/db';
import {Room,Tx,Photo,DocRecord,PhotoMark} from '../data/types';
import {computeRoom,roomPolygon} from '../core/room';
import {projectFinance,TX_LABEL,TxType} from '../core/finance';
import {computeTotals,itemCost} from '../core/estimate';
import {money,toKop,fromKop} from '../core/money';
import {uid} from '../core/drawing';
import {t,tr} from '../ui/i18n';
import {Header,Sheet,NumField,TextField,Select,Empty,Ring,Stat,Notice,confirmDlg,q,toast,today,fmtDate} from '../ui/kit';
import {IsoView} from '../ui/Iso';
import {ProjectForm,QuickMeasure} from './Objects';
import {DrawingList,NewDrawingSheet} from './Drawings';
import {EstimateList} from './Estimates';
import {DOC_LABEL,DocType} from '../docs/labels';
import {saveFile,openBlob} from '../ui/platform';
const TABS:[string,string,any][]=[['rooms','Помещения',DoorOpen],['drawings','Чертежи',PencilRuler],['estimates','Сметы',ReceiptText],['materials','Материалы',Package],['works','Работы',CheckCircle2],['finance','Финансы',Wallet],['docs','Документы',FileText],['photos','Фото',Camera]];
export function ProjectScreen(){
  const{id,tab='rooms'}=useParams();const nav=useNavigate();const[more,setMore]=useState(false);const[edit,setEdit]=useState(false);
  const p=useLiveQuery(()=>db.projects.get(id!),[id]);const rooms=useLiveQuery(()=>db.rooms.where('projectId').equals(id!).toArray().then(a=>a.filter(r=>!r.deletedAt).sort((x,y)=>x.createdAt-y.createdAt)),[id])??[];
  const dr=useLiveQuery(()=>db.drawings.where('projectId').equals(id!).toArray().then(a=>a.filter(d=>!d.deletedAt&&d.model.walls.length>2)[0]),[id]);
  if(p===undefined) return null;if(!p) return <div className="p-6"><Header back="/" title={t('Объект не найден')}/></div>;
  const polys=rooms.filter(r=>computeRoom(r).ok).map(roomPolygon);
  return <div className="tabbar-space min-h-full">
   <div className="hero-soft pb-1"><Header back="/" title={p.name} right={<button aria-label={t('Ещё')} data-testid="p-more" className="iconbtn" onClick={()=>setMore(true)}><MoreHorizontal size={20}/></button>}/>
    <div className="px-4 flex gap-2 overflow-x-auto noscroll"><span className="chip"><span className="w-2.5 h-2.5 rounded-full bg-ink"/>{t(p.type)}</span><span className="chip"><span className="w-2.5 h-2.5 rounded-full border-[3px] border-acc"/>{t(p.status)}</span>{p.phone&&<a className="chip" href={`tel:${p.phone}`}>{p.client||p.phone}</a>}{(dr||polys.length>0)&&<button data-testid="p-3d" className="chip !bg-ink !text-white" onClick={()=>open3D(id!,nav)}><Box size={17}/>{t('3D-обход')}</button>}</div>
    {(dr||polys.length>0)&&<IsoView className="w-full h-[190px] mt-1 px-4" walls={dr?.model.walls} floors={polys} height={dr?dr.model.defaultHeight/1000:(rooms[0]?.height||2.7)}/>}
    <div className="flex gap-2 overflow-x-auto noscroll px-4 mt-3 pb-2">{TABS.map(([k,l,I])=><button key={k} data-testid={`ptab-${k}`} onClick={()=>nav(`/objects/${id}/${k}`,{replace:true})} className={`chip shrink-0 ${tab===k?'chip-on':''}`}><I size={17}/>{t(l)}</button>)}</div>
   </div>
   <div className="px-4 mt-2 space-y-3 max-w-[640px] mx-auto">
    {tab==='rooms'&&<RoomsTab projectId={id!} rooms={rooms}/>}{tab==='drawings'&&<DrawingsTab projectId={id!} rooms={rooms}/>}{tab==='estimates'&&<EstimatesTab projectId={id!}/>}{tab==='materials'&&<MaterialsTab projectId={id!}/>}{tab==='works'&&<WorksTab projectId={id!}/>}{tab==='finance'&&<FinanceTab projectId={id!}/>}{tab==='docs'&&<DocsTab projectId={id!}/>}{tab==='photos'&&<PhotosTab projectId={id!} rooms={rooms}/>}
   </div>
   <Sheet open={more} onClose={()=>setMore(false)} title={p.name}><div className="space-y-2">
     <button className="btn btn-s w-full" onClick={()=>{setMore(false);setEdit(true);}}><Pencil size={18}/>{t('Редактировать объект')}</button>
     {p.notes&&<div className="bg-soft rounded-[16px] p-3 text-[14px] whitespace-pre-line">{p.notes}</div>}
     <button data-testid="p-del" className="btn btn-d w-full" onClick={async()=>{if(await confirmDlg('Удалить объект?',`«${p.name}» ${t('попадёт в корзину. Восстановить можно в настройках.')}`)){await trashProject(p.id);nav('/',{replace:true});}}}><Trash2 size={18}/>{t('Удалить объект')}</button>
   </div></Sheet>
   <Sheet open={edit} onClose={()=>setEdit(false)} title={t('Объект')}><ProjectForm init={p} onDone={()=>setEdit(false)}/></Sheet>
  </div>;
}
function RoomsTab({projectId,rooms}:{projectId:string;rooms:Room[]}){
  const nav=useNavigate();const[add,setAdd]=useState(false);const[name,setName]=useState('');const[floor,setFloor]=useState('');const[quick,setQuick]=useState(false);
  const floors=[...new Set(rooms.map(r=>r.floor||''))];const tot=rooms.reduce((a,r)=>{const m=computeRoom(r);return{f:a.f+(m.ok?m.floorArea:0),w:a.w+(m.ok?m.wallNet:0)};},{f:0,w:0});
  return <>
   <button data-testid="room-add" className="btn btn-p w-full" onClick={()=>setAdd(true)}><Plus size={20}/>{t('Добавить помещение')}</button>
   {rooms.length>0&&<div className="card p-4 grid grid-cols-2 gap-3"><Stat label="Всего пола" value={`${q(tot.f)} ${t('м²')}`}/><Stat label="Всего стен чисто" value={`${q(tot.w)} ${t('м²')}`}/></div>}
   {!rooms.length&&<Empty icon={<DoorOpen size={30}/>} title="Помещений пока нет" text="Добавьте кухню, ванную, этаж или зону."/>}
   {floors.map(f=><div key={f} className="space-y-2.5">{floors.length>1&&<div className="text-[14px] text-ink2 pl-1 pt-1">{f||t('Без этажа')}</div>}
    {rooms.filter(r=>(r.floor||'')===f).map(r=>{const m=computeRoom(r);return <button key={r.id} data-testid="room-card" className="card w-full text-left p-4 flex items-center gap-3 active:bg-soft" onClick={()=>nav(`/objects/${projectId}/rooms/${r.id}`)}>
      <div className="flex-1 min-w-0"><div className="text-[17px] truncate">{r.name}</div>{m.ok?<div className="text-[14px] text-ink2 num mt-0.5">{t('Пол')} {q(m.floorArea)} · {t('Стены')} {q(m.wallNet)} {t('м²')}</div>:<div className="text-[14px] text-bad mt-0.5">{t('Размеры не заполнены')}</div>}</div>
      {r.faceKey&&<PencilRuler size={16} className="text-acc shrink-0" aria-label={t('С чертежа')}/>}<span className="iconbtn-soft"><ArrowUpRight size={20}/></span></button>;})}</div>)}
   <Sheet open={add} onClose={()=>setAdd(false)} title={t('Новое помещение')}><div className="space-y-3"><TextField testid="room-new-name" label="Название" value={name} onChange={setName} placeholder={t('Кухня')}/><TextField label="Этаж / зона" value={floor} onChange={setFloor} placeholder={t('Этаж 1')}/><button data-testid="room-create" className="btn btn-p w-full" disabled={!name.trim()} onClick={async()=>{const r=emptyRoom(projectId,name.trim(),floor.trim());await saveRoom(r);setAdd(false);setName('');nav(`/objects/${projectId}/rooms/${r.id}`);}}>{t('Создать')}</button></div></Sheet>
   <QuickMeasure open={quick} onClose={()=>setQuick(false)} projectId={projectId}/>
  </>;
}
function DrawingsTab({projectId,rooms}:{projectId:string;rooms:Room[]}){const[open,setOpen]=useState(false);return <><button data-testid="drawing-add" className="btn btn-p w-full" onClick={()=>setOpen(true)}><Plus size={20}/>{t('Новый чертёж')}</button><DrawingList projectId={projectId}/><NewDrawingSheet open={open} onClose={()=>setOpen(false)} projectId={projectId} rooms={rooms}/></>;}
function EstimatesTab({projectId}:{projectId:string}){const nav=useNavigate();const[sp]=useSearchParams();const room=sp.get('room');
  return <><button data-testid="est-add" className="btn btn-p w-full" onClick={async()=>{const n=await db.estimates.where('projectId').equals(projectId).count();const e=await newEstimate(projectId,n?`${t('Смета')} ${n+1}`:t('Смета'));nav(`/estimates/${e.id}${room?`?room=${room}`:''}`);}}><Plus size={20}/>{t('Новая смета')}</button><EstimateList projectId={projectId} roomParam={room}/></>;}
function MaterialsTab({projectId}:{projectId:string}){
  const nav=useNavigate();const runs=useLiveQuery(()=>db.calcRuns.where('projectId').equals(projectId).toArray().then(a=>a.filter(r=>!r.deletedAt).sort((x,y)=>y.createdAt-x.createdAt)),[projectId])??[];const est=useLiveQuery(()=>db.estimates.where('projectId').equals(projectId).toArray().then(a=>a.filter(e=>!e.deletedAt&&e.status==='draft')),[projectId])??[];const[addTo,setAddTo]=useState(false);
  const agg=useMemo(()=>{const m=new Map<string,{name:string;unit:string;qty:number}>();for(const r of runs) for(const x of r.result.materials){const k=x.name+'|'+x.unit;const c=m.get(k);if(c) c.qty+=x.qty;else m.set(k,{name:x.name,unit:x.unit,qty:x.qty});}return[...m.values()];},[runs]);
  const pdf=async()=>{const{buildPdf,materialsDoc}=await import('../docs/pdf');const p=(await db.projects.get(projectId))!;const s=await getSettings();const number=await nextDocNumber();const b=await buildPdf(materialsDoc(agg,p,s.profile,number,fmtDate(Date.now())));await db.docs.add({...base(),projectId,type:'materials',number,title:tr('Ведомость материалов'),date:today(),blob:new Blob([b as BlobPart],{type:'application/pdf'})});toast(t('Документ сохранён'));nav(`/objects/${projectId}/docs`,{replace:true});};
  return <>
   <button data-testid="calc-open" className="btn btn-p w-full" onClick={()=>nav(`/price?tab=calc&project=${projectId}`)}><Calculator size={20}/>{t('Рассчитать материалы')}</button>
   {!runs.length&&<Empty icon={<Package size={30}/>} title="Материалы ещё не рассчитаны" text="Откройте калькулятор: объёмы подтянутся из замеров."/>}
   {agg.length>0&&<div className="card p-4"><div className="flex items-center gap-2 mb-2"><h3 className="h-sec flex-1">{t('Ведомость')}</h3></div><div data-testid="mat-agg">{agg.map(a=><div key={a.name+a.unit} className="flex justify-between gap-3 py-2 border-t border-line first:border-0 text-[15px]"><span className="min-w-0">{t(a.name)}</span><span className="num shrink-0">{q(a.qty)} {t(a.unit)}</span></div>)}</div>
     <div className="grid grid-cols-2 gap-2 mt-3"><button data-testid="mat-pdf" className="btn btn-s" onClick={pdf}><FileText size={18}/>PDF</button><button data-testid="mat-to-est" className="btn btn-s" onClick={()=>setAddTo(true)}><ReceiptText size={18}/>{t('В смету')}</button></div></div>}
   {runs.map(r=><div key={r.id} className="card p-4"><div className="flex items-center gap-2"><div className="flex-1 min-w-0"><div className="text-[16px] truncate">{t(r.title)}</div><div className="text-[13px] text-mute">{fmtDate(r.createdAt)}</div></div><button aria-label={t('Открыть')} className="iconbtn-soft" onClick={()=>nav(`/calc/${r.calcId}?project=${projectId}&run=${r.id}`)}><ArrowUpRight size={20}/></button><button aria-label={t('Удалить')} className="iconbtn-soft" onClick={async()=>{if(await confirmDlg('Удалить расчёт?')) await db.calcRuns.update(r.id,{deletedAt:now()});}}><Trash2 size={18}/></button></div></div>)}
   <Sheet open={addTo} onClose={()=>setAddTo(false)} title={t('Добавить материалы в смету')}><div className="space-y-2">{!est.length&&<Notice>{t('Нет сметы-черновика. Создайте смету на вкладке «Сметы».')}</Notice>}{est.map(e=><button key={e.id} data-testid="mat-est-pick" className="btn btn-s w-full" onClick={async()=>{const prices=await db.priceItems.toArray();const ex=new Set(e.items.filter(i=>i.kind==='material').map(i=>i.name+'|'+i.unit));const add=agg.filter(a=>!ex.has(a.name+'|'+a.unit)).map(a=>{const pr=prices.find(p=>p.kind==='material'&&p.name===a.name&&p.unit===a.unit);return newEstimateItem({section:'Материалы',kind:'material',name:a.name,unit:a.unit,qty:Math.round(a.qty*1000)/1000,price:pr?.price??0,basePrice:pr?.price??0,priceItemId:pr?.id,manualQty:true});});await db.estimates.put({...e,items:[...e.items,...add],updatedAt:now()});setAddTo(false);toast(`${t('Добавлено позиций')}: ${add.length}`);nav(`/estimates/${e.id}`);}}>{e.name} · {e.number}</button>)}</div></Sheet>
  </>;
}
function WorksTab({projectId}:{projectId:string}){
  const est=useLiveQuery(()=>db.estimates.where('projectId').equals(projectId).toArray().then(a=>a.filter(e=>!e.deletedAt)),[projectId])??[];
  const setDone=async(eid:string,iid:string,v:number)=>{const e=est.find(x=>x.id===eid)!;await db.estimates.put({...e,items:e.items.map(i=>i.id===iid?{...i,doneQty:Math.min(v,i.qty)}:i),updatedAt:now()});};
  const works=est.flatMap(e=>e.items.filter(i=>i.kind==='work').map(i=>({e,i})));
  if(!works.length) return <Empty icon={<CheckCircle2 size={30}/>} title="Нет работ для учёта" text="Работы появятся здесь после добавления в смету."/>;
  const cost=(i:any)=>itemCost(i);const tot=works.reduce((a,{i})=>a+cost(i),0),done=works.reduce((a,{i})=>a+itemCost({qty:i.doneQty,price:i.price}),0);
  return <><div className="card p-4 flex items-center gap-4"><Ring pct={tot?done/tot*100:0} size={76}/><div><div className="text-[13px] text-mute">{t('Выполнено по стоимости')}</div><div className="text-[19px] num">{money(done)}</div><div className="text-[13px] text-ink2 num">{t('из')} {money(tot)}</div></div></div>
   {works.map(({e,i})=><div key={i.id} className="card p-4 flex items-center gap-3"><div className="flex-1 min-w-0"><div className="text-[16px]">{t(i.name)}</div><div className="text-[13px] text-mute truncate">{e.name}{i.isExtra?` · ${t('доп. работа')}`:''}</div><div className="grid grid-cols-[1fr_auto] gap-2 items-center mt-2"><NumField testid="done-qty" value={i.doneQty} onChange={v=>setDone(e.id,i.id,v)}/><button className="btn btn-s !min-h-[52px] !px-3 text-[14px]" onClick={()=>setDone(e.id,i.id,i.qty)}>{t('Всё')} {q(i.qty)} {t(i.unit)}</button></div></div><Ring pct={i.qty>0?i.doneQty/i.qty*100:0}/></div>)}</>;
}
function FinanceTab({projectId}:{projectId:string}){
  const est=useLiveQuery(()=>db.estimates.where('projectId').equals(projectId).toArray().then(a=>a.filter(e=>!e.deletedAt)),[projectId])??[];const txs=useLiveQuery(()=>db.txs.where('projectId').equals(projectId).toArray().then(a=>a.filter(x=>!x.deletedAt).sort((x,y)=>y.date.localeCompare(x.date)||y.createdAt-x.createdAt)),[projectId])??[];
  const[open,setOpen]=useState(false);const[f,setF]=useState<{type:TxType;amount:number;date:string;note:string;id?:string}>({type:'advance',amount:0,date:today(),note:''});
  const s=projectFinance(est,txs);const anyApproved=est.some(e=>e.status==='approved');
  return <>
   {!anyApproved&&<Notice kind="info">{t('Согласованная сумма появится после утверждения сметы.')}</Notice>}
   <div className="card p-4"><div className="flex items-center gap-4"><Ring pct={s.paidPct} size={76}/><div className="min-w-0"><div className="text-[13px] text-mute">{t('Остаток оплаты')}</div><div className="text-[24px] num truncate" data-testid="fin-remaining">{money(s.remaining)}</div></div></div></div>
   <div className="card p-4"><h3 className="text-[13px] text-mute mb-2">{t('Выручка')}</h3><div className="grid grid-cols-2 gap-3"><Stat label="Согласованная смета" value={money(s.agreed)}/><Stat label="Дополнительные работы" value={money(s.extras)}/><Stat label="Получено" value={money(s.received)}/></div></div>
   <div className="card p-4"><h3 className="text-[13px] text-mute mb-2">{t('Затраты')}</h3><div className="grid grid-cols-2 gap-3"><Stat label="Материалы" value={money(s.materials)}/><Stat label="Оплата помощникам" value={money(s.helpers)}/><Stat label="Транспорт" value={money(s.transport)}/><Stat label="Прочие расходы" value={money(s.other)}/></div></div>
   <div className="card p-4"><h3 className="text-[13px] text-mute mb-2">{t('Прибыль')}</h3><div className="grid grid-cols-2 gap-3"><Stat label="Фактическая (получено − затраты)" value={money(s.actualProfit)} tone={s.actualProfit<0?'bad':'ok'}/><Stat label="Ожидаемая (договор − затраты)" value={money(s.expectedProfit)} tone={s.expectedProfit<0?'bad':undefined}/></div></div>
   <button data-testid="tx-add" className="btn btn-p w-full" onClick={()=>{setF({type:'advance',amount:0,date:today(),note:''});setOpen(true);}}><Plus size={20}/>{t('Добавить операцию')}</button>
   {txs.map(x=><button key={x.id} className="card w-full text-left p-4 flex gap-3 items-center" onClick={()=>{setF({type:x.type,amount:fromKop(x.amount),date:x.date,note:x.note,id:x.id});setOpen(true);}}><div className="flex-1 min-w-0"><div className="text-[16px]">{t(TX_LABEL[x.type])}</div><div className="text-[13px] text-mute truncate">{fmtDate(x.date)}{x.note?` · ${x.note}`:''}</div></div><div className={`num text-[16px] ${x.type==='advance'?'text-[#3f9a3d]':''}`}>{x.type==='advance'?'+':'−'}{money(x.amount)}</div></button>)}
   <Sheet open={open} onClose={()=>setOpen(false)} title={t('Операция')}><div className="space-y-3"><Select testid="tx-type" label="Тип" value={f.type} onChange={v=>setF({...f,type:v as TxType})} options={Object.entries(TX_LABEL).map(([value,label])=>({value,label}))}/><NumField testid="tx-amount" label="Сумма" unit="₴" value={f.amount} onChange={v=>setF({...f,amount:v})}/><TextField label="Дата" type="date" value={f.date} onChange={v=>setF({...f,date:v})}/><TextField label="Примечание" value={f.note} onChange={v=>setF({...f,note:v})}/>
     <button data-testid="tx-save" className="btn btn-p w-full" disabled={!(f.amount>0)} onClick={async()=>{const b=f.id?(await db.txs.get(f.id))!:{...base()};await db.txs.put({...b,projectId,type:f.type,amount:toKop(f.amount),date:f.date,note:f.note,updatedAt:now()} as Tx);setOpen(false);}}>{t('Сохранить')}</button>
     {f.id&&<button className="btn btn-d w-full" onClick={async()=>{if(await confirmDlg('Удалить операцию?')){await db.txs.update(f.id!,{deletedAt:now()});setOpen(false);}}}>{t('Удалить')}</button>}</div></Sheet>
  </>;
}
function DocsTab({projectId}:{projectId:string}){
  const docs=useLiveQuery(()=>db.docs.where('projectId').equals(projectId).toArray().then(a=>a.filter(d=>!d.deletedAt).sort((x,y)=>y.createdAt-x.createdAt)),[projectId])??[];const est=useLiveQuery(()=>db.estimates.where('projectId').equals(projectId).toArray().then(a=>a.filter(e=>!e.deletedAt)),[projectId])??[];
  const[open,setOpen]=useState(false);const[eid,setEid]=useState('');const[type,setType]=useState<DocType>('prelim');const[busy,setBusy]=useState(false);
  const cur=eid||est[0]?.id||'';
  const gen=async()=>{setBusy(true);try{const d=await generateDoc(cur,type);setOpen(false);openBlob(d.blob);}catch(e:any){toast(String(e.message??e),'err');}setBusy(false);};
  const[open2]=useState(0);void open2;
  return <>
   <button data-testid="doc-add" className="btn btn-p w-full" disabled={!est.length} onClick={()=>setOpen(true)}><Plus size={20}/>{t('Сформировать документ')}</button>
   {!est.length&&<Notice kind="info">{t('Документы формируются из сметы. Сначала создайте смету.')}</Notice>}
   {docs.map(d=><DocRow key={d.id} d={d}/>)}
   <Sheet open={open} onClose={()=>setOpen(false)} title={t('Новый документ')}><div className="space-y-3"><Select label="Смета" value={cur} onChange={setEid} options={est.map(e=>({value:e.id,label:`${e.name} · ${e.number}`}))}/><Select testid="doc-type" label="Тип документа" value={type} onChange={v=>setType(v as DocType)} options={Object.entries(DOC_LABEL).map(([value,label])=>({value,label}))}/><button data-testid="doc-gen" className="btn btn-p w-full" disabled={busy} onClick={gen}>{busy?t('Формирую…'):t('Сформировать PDF')}</button><Notice kind="info">{t('В документ заказчика не попадают себестоимость, закупки и прибыль.')}</Notice></div></Sheet>
  </>;
}
export async function generateDoc(estimateId:string,type:DocType):Promise<DocRecord>{
  const{buildPdf,estimateDoc}=await import('../docs/pdf');const e=(await db.estimates.get(estimateId))!;const p=(await db.projects.get(e.projectId))!;const s=await getSettings();const number=await nextDocNumber();const b=await buildPdf(estimateDoc(type,e,p,s.profile,number,fmtDate(Date.now())));
  const d:DocRecord={...base(),projectId:e.projectId,type,number,title:tr(DOC_LABEL[type]),date:today(),blob:new Blob([b as BlobPart],{type:'application/pdf'}),estimateId};await db.docs.add(d);return d;
}
function DocRow({d}:{d:DocRecord}){const name=`${d.title} ${d.number}.pdf`.replace(/[\\/:*?"<>|]/g,'-');return <div className="card p-4 flex items-center gap-2" data-testid="doc-row"><div className="flex-1 min-w-0"><div className="text-[16px] truncate">{d.title}</div><div className="text-[13px] text-mute">№ {d.number} · {fmtDate(d.date)}</div></div><button aria-label={t('Открыть')} className="iconbtn-soft" onClick={()=>openBlob(d.blob)}><Eye size={18}/></button><button aria-label={t('Отправить')} data-testid="doc-share" className="iconbtn-soft" onClick={()=>saveFile(d.blob,name,'application/pdf',true)}><Share2 size={18}/></button><button aria-label={t('Удалить')} className="iconbtn-soft" onClick={async()=>{if(await confirmDlg('Удалить документ?',d.title)) await db.docs.update(d.id,{deletedAt:now()});}}><Trash2 size={18}/></button></div>;}
const STAGES:[Photo['stage'],string][]=[['before','До начала работ'],['process','Процесс'],['result','Результат'],['problem','Проблемные участки']];
async function shrink(f:File):Promise<Blob>{try{const b=await createImageBitmap(f);const k=Math.min(1,2000/Math.max(b.width,b.height));const c=document.createElement('canvas');c.width=b.width*k;c.height=b.height*k;c.getContext('2d')!.drawImage(b,0,0,c.width,c.height);return await new Promise<Blob>(r=>c.toBlob(x=>r(x??f),'image/jpeg',.85));}catch{return f;}}
function PhotosTab({projectId,rooms}:{projectId:string;rooms:Room[]}){
  const photos=useLiveQuery(()=>db.photos.where('projectId').equals(projectId).toArray().then(a=>a.filter(x=>!x.deletedAt)),[projectId])??[];const notes=useLiveQuery(()=>db.notes.where('projectId').equals(projectId).toArray().then(a=>a.filter(x=>!x.deletedAt).sort((x,y)=>y.createdAt-x.createdAt)),[projectId])??[];
  const[stage,setStage]=useState<Photo['stage']>('before');const inp=useRef<HTMLInputElement>(null);const[view,setView]=useState<Photo|null>(null);const[nt,setNt]=useState('');void rooms;
  const urls=useMemo(()=>new Map(photos.map(p=>[p.id,URL.createObjectURL(p.blob)])),[photos.map(p=>p.id).join()]);
  return <>
   <div className="flex gap-2 overflow-x-auto noscroll">{STAGES.map(([k,l])=><button key={k} onClick={()=>setStage(k)} className={`chip shrink-0 ${stage===k?'chip-on':''}`}>{t(l)}</button>)}</div>
   <input ref={inp} data-testid="photo-input" type="file" accept="image/*" multiple className="hidden" onChange={async e=>{for(const f of Array.from(e.target.files??[])) await db.photos.add({...base(),projectId,stage,note:'',blob:await shrink(f),marks:[],calibrated:false});e.target.value='';}}/>
   <button data-testid="photo-add" className="btn btn-p w-full" onClick={()=>inp.current?.click()}><Camera size={20}/>{t('Добавить фото')}</button>
   <div className="grid grid-cols-3 gap-2">{photos.filter(p=>p.stage===stage).map(p=><button key={p.id} data-testid="photo-thumb" className="relative aspect-square rounded-[16px] overflow-hidden bg-line" onClick={()=>setView(p)}><img src={urls.get(p.id)} alt="" className="w-full h-full object-cover"/>{p.marks.length>0&&<span className="absolute right-1.5 bottom-1.5 bg-acc text-white rounded-full px-2 text-[12px] num">{p.marks.length}</span>}</button>)}</div>
   <div className="card p-4 space-y-2"><h3 className="h-sec">{t('Заметки')}</h3><TextField testid="note-text" area value={nt} onChange={setNt} placeholder={t('Текст заметки')}/><button data-testid="note-add" className="btn btn-s w-full" disabled={!nt.trim()} onClick={async()=>{await db.notes.add({...base(),projectId,text:nt.trim()});setNt('');}}>{t('Добавить заметку')}</button>{notes.map(n=><div key={n.id} className="flex gap-2 items-start border-t border-line pt-2"><div className="flex-1 min-w-0 text-[15px] whitespace-pre-line">{n.text}<div className="text-[12px] text-mute mt-0.5">{fmtDate(n.createdAt)}</div></div><button aria-label={t('Удалить')} className="iconbtn-soft" onClick={async()=>{if(await confirmDlg('Удалить заметку?')) await db.notes.update(n.id,{deletedAt:now()});}}><Trash2 size={17}/></button></div>)}</div>
   {view&&<PhotoView key={view.id} photo={view} url={urls.get(view.id)!} onClose={()=>setView(null)}/>}
  </>;
}
/** Размерные подписи и стрелки хранятся векторно поверх фото. Это пометки, а не измерение. */
function PhotoView({photo,url,onClose}:{photo:Photo;url:string;onClose:()=>void}){
  const[marks,setMarks]=useState<PhotoMark[]>(photo.marks);const[draft,setDraft]=useState<PhotoMark|null>(null);const box=useRef<HTMLDivElement>(null);const[label,setLabel]=useState('');const[note,setNote]=useState(photo.note);const[sel,setSel]=useState<string|null>(null);
  const rel=(e:React.PointerEvent)=>{const r=box.current!.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};};
  const save=(m:PhotoMark[])=>{setMarks(m);db.photos.update(photo.id,{marks:m,updatedAt:now()});};
  return <Sheet open onClose={()=>{db.photos.update(photo.id,{note,updatedAt:now()});onClose();}} title={t('Пометки на фото')}><div className="space-y-3">
   <div className="text-[13px] text-ink2 flex items-center gap-1.5"><Move size={15}/>{t('Проведите пальцем: появится стрелка с подписью размера.')}</div>
   <div ref={box} data-testid="photo-canvas" className="relative rounded-[16px] overflow-hidden select-none" style={{touchAction:'none'}} onPointerDown={e=>{(e.target as Element).setPointerCapture?.(e.pointerId);const p=rel(e);setDraft({id:uid(),x1:p.x,y1:p.y,x2:p.x,y2:p.y,label:''});}} onPointerMove={e=>{if(draft){const p=rel(e);setDraft({...draft,x2:p.x,y2:p.y});}}} onPointerUp={()=>{if(draft&&Math.hypot(draft.x2-draft.x1,draft.y2-draft.y1)>.03){save([...marks,draft]);setSel(draft.id);setLabel('');}setDraft(null);}}>
    <img src={url} alt="" className="w-full block pointer-events-none" draggable={false}/>
    <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">{[...marks,...(draft?[draft]:[])].map(m=><line key={m.id} x1={m.x1*100} y1={m.y1*100} x2={m.x2*100} y2={m.y2*100} stroke={m.id===sel?'#F7C744':'#F4660F'} strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>)}</svg>
    {[...marks,...(draft?[draft]:[])].flatMap(m=>[[m.x1,m.y1],[m.x2,m.y2]].map(([x,y],i)=><span key={m.id+i} className="absolute w-3 h-3 -ml-1.5 -mt-1.5 rounded-full bg-acc border-2 border-white pointer-events-none" style={{left:`${x*100}%`,top:`${y*100}%`}}/>))}
    {marks.filter(m=>m.label).map(m=><span key={m.id} className="absolute -translate-x-1/2 -translate-y-1/2 bg-white text-ink text-[13px] num px-2 py-0.5 rounded-full shadow pointer-events-none" style={{left:`${(m.x1+m.x2)*50}%`,top:`${(m.y1+m.y2)*50}%`}}>{m.label}</span>)}
   </div>
   {sel&&marks.some(m=>m.id===sel)&&<div className="grid grid-cols-[1fr_auto] gap-2"><TextField testid="mark-label" value={label} onChange={v=>{setLabel(v);save(marks.map(m=>m.id===sel?{...m,label:v}:m));}} placeholder={t('Подпись, например 1,25 м')}/><button aria-label={t('Удалить')} className="iconbtn-soft !h-[52px] !w-[52px]" onClick={()=>{save(marks.filter(m=>m.id!==sel));setSel(null);}}><Trash2 size={18}/></button></div>}
   <Notice>{t('Подписи вводятся вручную: по фото без калибровки и проверки размеры не считаются точными.')}</Notice>
   <TextField label="Примечание" area value={note} onChange={setNote}/>
   <button className="btn btn-d w-full" onClick={async()=>{if(await confirmDlg('Удалить фото?')){await db.photos.update(photo.id,{deletedAt:now()});onClose();}}}><Trash2 size={18}/>{t('Удалить фото')}</button>
  </div></Sheet>;
}
void computeTotals;
