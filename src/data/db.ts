import Dexie,{Table} from 'dexie';
import {uid} from '../core/drawing';
import {computeRoom,metricValue} from '../core/room';
import {surfQty,metricFor,MODE_UNIT,workQty,Surf} from '../core/works';
import type {EstimateItem} from '../core/estimate';
import {Project,Room,Estimate,PriceItem,Drawing,CalcRun,Tx,Photo,Note,DocRecord,Settings,SCHEMA_VERSION,Base} from './types';
import {CATALOG} from './catalog';
export class AppDB extends Dexie{
  projects!:Table<Project,string>;rooms!:Table<Room,string>;estimates!:Table<Estimate,string>;priceItems!:Table<PriceItem,string>;drawings!:Table<Drawing,string>;
  calcRuns!:Table<CalcRun,string>;txs!:Table<Tx,string>;photos!:Table<Photo,string>;notes!:Table<Note,string>;docs!:Table<DocRecord,string>;settings!:Table<Settings,string>;snapshots!:Table<{id:string;at:number;blob:Blob;reason:string},string>;
  constructor(name='stroymaster360'){super(name);
    this.version(1).stores({projects:'id,updatedAt,deletedAt',rooms:'id,projectId,updatedAt',estimates:'id,projectId,status,updatedAt',priceItems:'id,category,name',drawings:'id,projectId,updatedAt',calcRuns:'id,projectId,updatedAt',txs:'id,projectId,date',photos:'id,projectId',notes:'id,projectId',docs:'id,projectId,type',settings:'id',snapshots:'id,at'});
  }
}
export let db=new AppDB();
export function useDB(d:AppDB){db=d;}
export const DATA_TABLES=['projects','rooms','estimates','priceItems','drawings','calcRuns','txs','photos','notes','docs','settings'] as const;
export const now=()=>Date.now();
export const base=():Base=>({id:uid(),createdAt:now(),updatedAt:now(),deletedAt:null});
export const defaultSettings=():Settings=>({id:'main',lang:'ru',profile:{name:'',phone:'',email:'',logo:null,terms:'',minCharge:0},normOverrides:{},lastBackupAt:null,docCounter:0,schemaVersion:SCHEMA_VERSION,catalogSeeded:false});
export async function getSettings():Promise<Settings>{return(await db.settings.get('main'))??defaultSettings();}
export async function patchSettings(p:Partial<Settings>){const s=await getSettings();await db.settings.put({...s,...p});}
export async function ensureSeed(){
  await db.transaction('rw',db.settings,db.priceItems,async()=>{
    const s=await getSettings();
    if(!s.catalogSeeded){
      const items:PriceItem[]=[];for(const[cat,arr] of Object.entries(CATALOG)) for(const[name,unit,metric] of arr) items.push({...base(),category:cat,name,unit,price:0,kind:'work',metric:metric??null,coef:1,isExtra:false,builtin:true});
      await db.priceItems.bulkAdd(items);await db.settings.put({...s,catalogSeeded:true});
    }else if(!(await db.settings.get('main'))) await db.settings.put(s);
  });
}
export const emptyRoom=(projectId:string,name:string,floor=''):Room=>({...base(),projectId,floor,name,shape:'rect',length:0,width:0,height:2.7,vertices:[],polyMode:'template',walk:[],ceiling:{kind:'flat'},levels:[],openings:[],extras:[],drawingId:null,faceKey:null});
export async function saveRoom(r:Room){await db.rooms.put({...r,updatedAt:now()});await syncEstimates(r.projectId);}
/** Пересчитывает объёмы только в черновиках: утверждённые сметы и ручные правки не трогаем. */
export async function syncEstimates(projectId:string){
  const rooms=await db.rooms.where('projectId').equals(projectId).toArray();const live=rooms.filter(r=>!r.deletedAt);const est=await db.estimates.where('projectId').equals(projectId).toArray();
  for(const e of est){ if(e.status!=='draft'||e.deletedAt) continue;let changed=false;
    const items=e.items.map(i=>{const nq=sourceQty(i,live);if(nq==null||i.manualQty||Math.abs(nq-i.qty)<1e-9) return i;changed=true;return{...i,qty:nq,history:[...i.history,{field:'qty',from:i.qty,to:nq,at:now(),note:'замер'}]};});
    if(changed) await db.estimates.put({...e,items,updatedAt:now()});
  }
}
export function sourceQty(i:EstimateItem,rooms:Room[]):number|null{
  if(!i.source) return null;let s=0;const sf=i.source.surf;for(const id of i.source.roomIds){const r=rooms.find(x=>x.id===id);if(!r) continue;const m=computeRoom(r);if(!m.ok) continue;if(sf){const v=surfQty(m,sf.surf,sf.mode,sf.thick);if(v!=null) s+=v;}else s+=metricValue(m,i.source.metric);}
  return Math.round(s*(i.source.factor||1)*1000)/1000;
}
export const newEstimateItem=(p:Partial<EstimateItem>):EstimateItem=>({id:uid(),section:'',name:'',unit:'м²',qty:0,price:0,comment:'',kind:'work',isExtra:false,doneQty:0,costPrice:0,basePrice:p.price??0,coef:1,manualQty:false,history:[],...p});
export async function newEstimate(projectId:string,name:string):Promise<Estimate>{
  const s=await getSettings();const n=s.docCounter+1;await patchSettings({docCounter:n});const y=new Date().getFullYear();
  const e:Estimate={...base(),projectId,name,number:`${y}-${String(n).padStart(3,'0')}`,status:'draft',approvedAt:null,items:[],adjustments:[],rounding:0,includeMaterials:true,minCharge:s.profile.minCharge||0,terms:s.profile.terms||'',notes:'',planCosts:{purchases:0,helpers:0,transport:0,other:0}};
  await db.estimates.add(e);return e;
}
export async function nextDocNumber(){const s=await getSettings();const n=s.docCounter+1;await patchSettings({docCounter:n});return`${new Date().getFullYear()}-${String(n).padStart(3,'0')}`;}
/** Удаление мягкое: объект уходит в корзину и восстанавливается вместе с содержимым. */
export const trashProject=(id:string)=>db.projects.update(id,{deletedAt:now(),updatedAt:now()});
export const restoreProject=(id:string)=>db.projects.update(id,{deletedAt:null,updatedAt:now()});
export async function purgeProject(id:string){
  await db.transaction('rw',[db.projects,db.rooms,db.estimates,db.drawings,db.calcRuns,db.txs,db.photos,db.notes,db.docs],async()=>{
    await db.projects.delete(id);for(const t of[db.rooms,db.estimates,db.drawings,db.calcRuns,db.txs,db.photos,db.notes,db.docs] as Table<any,string>[]) await t.where('projectId').equals(id).delete();
  });
}
/** Копия значений прайса в смету: дальше смета живёт независимо от прайса. */
export function itemFromPrice(p:PriceItem,o:{roomIds?:string[];rooms?:Room[];section?:string}={}):EstimateItem{
  const price=Math.round(p.price*(p.coef||1));
  const src=p.metric&&o.roomIds?.length?{roomIds:o.roomIds,metric:p.metric,factor:1}:undefined;
  const it=newEstimateItem({section:o.section??p.category,name:p.name,unit:p.unit,price,basePrice:p.price,coef:p.coef||1,kind:p.kind,isExtra:p.isExtra,priceItemId:p.id,source:src});
  if(src&&o.rooms) it.qty=sourceQty(it,o.rooms)??0;return it;
}
/** Обновляет цены черновика из текущего прайса — только по явной команде. */
export async function refreshPrices(estId:string){
  const e=await db.estimates.get(estId);if(!e||e.status!=='draft') return 0;let n=0;
  const items=await Promise.all(e.items.map(async i=>{if(!i.priceItemId) return i;const p=await db.priceItems.get(i.priceItemId);if(!p) return i;const price=Math.round(p.price*(i.coef||1));if(price===i.price) return i;n++;return{...i,price,basePrice:p.price,history:[...i.history,{field:'price',from:i.price,to:price,at:now(),note:'прайс'}]};}));
  await db.estimates.put({...e,items,updatedAt:now()});return n;
}
/** Проверка целостности: висячие ссылки и некорректные числа. */
export async function integrityReport(){
  const issues:string[]=[];const projects=new Set((await db.projects.toArray()).map(p=>p.id));
  const check=async(name:string,t:Table<any,string>)=>{for(const r of await t.toArray()) if(r.projectId&&!projects.has(r.projectId)) issues.push(`${name}: запись ${r.id.slice(0,8)} ссылается на несуществующий объект`);};
  await check('Помещения',db.rooms);await check('Сметы',db.estimates);await check('Чертежи',db.drawings);await check('Платежи',db.txs);await check('Фото',db.photos);
  for(const e of await db.estimates.toArray()) for(const i of e.items) if(!Number.isFinite(i.qty)||i.qty<0||!Number.isInteger(i.price)||i.price<0) issues.push(`Смета ${e.number}: некорректная строка «${i.name}»`);
  return issues;
}
/** Фронт работ помещения → черновик сметы. Повторная отправка обновляет те же строки, а не дублирует. */
export async function worksToEstimate(estId:string,room:Room,label:(s:Surf)=>string):Promise<{added:number;updated:number}>{
  const e=await db.estimates.get(estId);if(!e||e.status!=='draft') return{added:0,updated:0};
  const m=computeRoom(room);let added=0,updated=0;const items=[...e.items];
  for(const w of room.works??[]){
    const src={roomIds:[room.id],metric:metricFor(w.surf,w.mode),factor:w.factor>0?w.factor:1,surf:{surf:w.surf,mode:w.mode,thick:w.thick,workId:w.id}};
    const qty=workQty(m,w);const unit=MODE_UNIT[w.mode];const comment=`${room.name} · ${label(w.surf)}`;
    const i=items.findIndex(x=>x.source?.surf?.workId===w.id);
    if(i>=0){const o=items[i];items[i]={...o,name:w.name,unit,price:w.price,basePrice:w.price,source:src,comment,qty:o.manualQty?o.qty:qty,manualQty:o.manualQty||w.qty!=null,history:o.qty!==qty&&!o.manualQty?[...o.history,{field:'qty',from:o.qty,to:qty,at:now(),note:'замер'}]:o.history};updated++;}
    else{items.push(newEstimateItem({section:room.name,kind:w.kind,name:w.name,unit,qty,price:w.price,basePrice:w.price,priceItemId:w.priceItemId??undefined,comment,source:src,manualQty:w.qty!=null}));added++;}
  }
  await db.estimates.put({...e,items,updatedAt:now()});return{added,updated};
}
