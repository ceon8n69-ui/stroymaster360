// Фронт работ помещения: работа привязана к поверхности и считается по м², пог. м, шт или м³.
import {RoomMetrics,MetricKey} from './room';
import {Kop,roundKop} from './money';
export type SurfKind='floor'|'ceiling'|'walls'|'wall'|'slopes'|'openings';
export type WorkMode='m2'|'pm'|'pcs'|'m3';
export interface Surf{kind:SurfKind;wall?:number}
export interface RoomWork{
  id:string;surf:Surf;name:string;mode:WorkMode;price:Kop;kind:'work'|'material';
  /** ручной объём; null — берётся из замера */ qty:number|null;
  /** множитель: слои, запас, две стороны */ factor:number;
  /** толщина слоя, мм — для м³ */ thick?:number;priceItemId?:string|null;
}
export const MODE_UNIT:Record<WorkMode,string>={m2:'м²',pm:'пог. м',pcs:'шт',m3:'м³'};
export const SURF_KINDS:{kind:SurfKind;label:string;modes:WorkMode[]}[]=[
  {kind:'floor',label:'Пол',modes:['m2','pm','m3','pcs']},{kind:'ceiling',label:'Потолок',modes:['m2','pm','pcs']},
  {kind:'walls',label:'Все стены',modes:['m2','pm','m3','pcs']},{kind:'wall',label:'Стена',modes:['m2','pm','pcs']},
  {kind:'slopes',label:'Откосы',modes:['m2','pm','pcs']},{kind:'openings',label:'Проёмы',modes:['pcs','pm','m2']},
];
export const surfKey=(s:Surf)=>s.kind==='wall'?`wall:${s.wall??0}`:s.kind;
export const sameSurf=(a:Surf,b:Surf)=>surfKey(a)===surfKey(b);
export function surfLabel(s:Surf,t:(x:string)=>string=x=>x):string{
  if(s.kind==='wall') return`${t('Стена')} ${(s.wall??0)+1}`;return t(SURF_KINDS.find(k=>k.kind===s.kind)!.label);
}
/** Что означает погонный метр для поверхности: подсказка пользователю. */
export const PM_HINT:Record<SurfKind,string>={floor:'плинтус: периметр без дверей',ceiling:'периметр: багет, молдинг',walls:'периметр помещения',wall:'длина стены',slopes:'периметр откосов',openings:'периметр проёмов'};
/** Объём из замера для поверхности. null — замер неполный или такой стены нет. */
export function surfQty(m:RoomMetrics,s:Surf,mode:WorkMode,thickMm=0):number|null{
  if(!m.ok) return null;
  const wall=s.kind==='wall'?s.wall??0:-1;if(s.kind==='wall'&&!(wall>=0&&wall<m.wallLengths.length)) return null;
  const area=():number=>{switch(s.kind){case'floor':return m.floorArea;case'ceiling':return m.ceilingArea;case'walls':return m.wallNet;case'wall':return m.wallNets[wall];case'slopes':return m.slopesArea;case'openings':return m.openingsArea;}};
  const pm=():number=>{switch(s.kind){case'floor':return m.plinth;case'ceiling':case'walls':return m.perimeter;case'wall':return m.wallLengths[wall];case'slopes':case'openings':return m.openingsPerimeter;}};
  switch(mode){
    case'm2':return area();case'pm':return pm();case'm3':return area()*Math.max(thickMm,0)/1000;
    case'pcs':return s.kind==='openings'?m.doors+m.windows:1;
  }
}
const r3=(v:number)=>Math.round(v*1000)/1000;
export function workQty(m:RoomMetrics,w:RoomWork):number{
  if(w.qty!=null) return w.qty;const q=surfQty(m,w.surf,w.mode,w.thick);return q==null?0:r3(q*(w.factor>0?w.factor:1));
}
export const workCost=(m:RoomMetrics,w:RoomWork):Kop=>{const q=workQty(m,w);return q>0&&w.price>0?roundKop(q*w.price):0;};
/** Режим по единице из прайса: «м²» → м², «м»/«пог. м» → пог. м, «м³» → м³, иначе штуки. */
export function modeFromUnit(u:string):WorkMode{const x=u.trim().toLowerCase();if(x.includes('м²')||x==='м2') return'm2';if(x.includes('м³')||x==='м3') return'm3';if(/^(м|п\.?м\.?|м\.?п\.?|пм)$/.test(x)||x.includes('пог')) return'pm';return'pcs';}
/** Режим по метрике прайса: какая поверхность ей соответствует. */
export function surfFromMetric(k:MetricKey|null|undefined):Surf|null{
  switch(k){case'floorArea':return{kind:'floor'};case'ceilingArea':return{kind:'ceiling'};case'wallNet':case'wallGross':return{kind:'walls'};case'slopesArea':return{kind:'slopes'};case'plinth':return{kind:'floor'};case'openingsPerimeter':case'doors':case'windows':case'openingsArea':return{kind:'openings'};default:return null;}
}
/** Ближайшая метрика помещения для строки сметы — для подписи и старых версий. */
export function metricFor(s:Surf,mode:WorkMode):MetricKey{
  if(mode==='pm') return s.kind==='floor'?'plinth':s.kind==='slopes'||s.kind==='openings'?'openingsPerimeter':'perimeter';
  if(mode==='pcs') return s.kind==='openings'?'doors':'floorArea';
  switch(s.kind){case'floor':return'floorArea';case'ceiling':return'ceilingArea';case'slopes':return'slopesArea';case'openings':return'openingsArea';default:return'wallNet';}
}
export function roomWorksTotal(m:RoomMetrics,ws:RoomWork[]):Kop{return ws.reduce((s,w)=>s+workCost(m,w),0);}
