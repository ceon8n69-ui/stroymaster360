import {Kop,roundKop} from './money';
import {MetricKey} from './room';
import type {Surf,WorkMode} from './works';
export interface HistoryEntry{field:string;from:string|number;to:string|number;at:number;note?:string}
export interface EstimateItem{
  id:string;section:string;name:string;unit:string;qty:number;price:Kop;comment:string;
  kind:'work'|'material';isExtra:boolean;doneQty:number;costPrice:Kop; // себестоимость за единицу: только внутренняя смета
  basePrice:Kop;coef:number;priceItemId?:string;calcRunId?:string;
  source?:{roomIds:string[];metric:MetricKey;factor:number;
    /** строка из фронта работ помещения: поверхность и способ счёта */ surf?:{surf:Surf;mode:WorkMode;thick?:number;workId:string}};manualQty:boolean;history:HistoryEntry[];
}
export interface Adjustment{id:string;name:string;type:'discount'|'markup'|'tax';mode:'percent'|'amount';value:number}
export interface PlanCosts{purchases:Kop;helpers:Kop;transport:Kop;other:Kop}
export interface TotalsLine{key:string;name:string;amount:Kop}
export interface Totals{works:Kop;materials:Kop;extras:Kop;subtotal:Kop;lines:TotalsLine[];total:Kop}
export type Rounding=0|100|1000|10000;
export interface EstimateLike{items:EstimateItem[];adjustments:Adjustment[];rounding:Rounding;includeMaterials:boolean;minCharge:Kop}
/** Стоимость = Количество × Цена за единицу */
export const itemCost=(i:{qty:number;price:Kop}):Kop=>(i.qty>0&&i.price>0)?roundKop(i.qty*i.price):0;
export function computeTotals(e:EstimateLike):Totals{
  let works=0,materials=0,extras=0;
  for(const i of e.items){ const c=itemCost(i);
    if(i.kind==='material'){ if(e.includeMaterials) materials+=c; continue; }
    if(i.isExtra) extras+=c; else works+=c; }
  const subtotal=works+materials+extras; const lines:TotalsLine[]=[]; let run=subtotal;
  const order={discount:0,markup:1,tax:2} as const;
  for(const a of [...e.adjustments].sort((x,y)=>order[x.type]-order[y.type])){
    if(!(a.value>0)) continue;
    let amt=a.mode==='percent'?roundKop(run*a.value/100):a.value;
    if(a.type==='discount'){ amt=-Math.min(amt,run); }
    lines.push({key:a.id,name:a.name,amount:amt}); run+=amt;
  }
  if(e.minCharge>0&&run>0&&run<e.minCharge){ lines.push({key:'min',name:'Доплата до минимальной стоимости',amount:e.minCharge-run}); run=e.minCharge; }
  if(e.rounding>0){ const r=Math.round(run/e.rounding)*e.rounding; if(r!==run){ lines.push({key:'round',name:'Округление',amount:r-run}); run=r; } }
  return{works,materials,extras,subtotal,lines,total:run};
}
const FIELD:Record<string,string>={qty:'Количество',price:'Цена',name:'Наименование',unit:'Единица'};
/** Изменение строки вручную с записью в историю. */
export function editItem(i:EstimateItem,patch:Partial<EstimateItem>,at:number):EstimateItem{
  const h=[...i.history]; const n={...i,...patch};
  for(const k of Object.keys(FIELD) as (keyof EstimateItem)[]){
    if(k in patch&&patch[k]!==i[k]) h.push({field:k,from:i[k] as any,to:patch[k] as any,at});
  }
  if('qty' in patch&&patch.qty!==i.qty) n.manualQty=true;
  if('price' in patch&&patch.price!==i.price){ n.basePrice=patch.price!; n.coef=1; }
  n.history=h; return n;
}
export const FIELD_LABEL=FIELD;
export function applyCoef(i:EstimateItem,coef:number,at:number):EstimateItem{
  const c=coef>0?coef:1; const price=roundKop(i.basePrice*c);
  return{...i,coef:c,price,history:price!==i.price?[...i.history,{field:'price',from:i.price,to:price,at,note:`k=${c}`}]:i.history};
}
/** Внутренняя экономика сметы — не передаётся в клиентский документ. */
export function internalSummary(e:EstimateLike&{planCosts:PlanCosts}){
  const t=computeTotals(e);
  const lineCost=e.items.reduce((s,i)=>s+(i.costPrice>0&&i.qty>0?roundKop(i.costPrice*i.qty):0),0);
  const pc=e.planCosts; const costs=lineCost+pc.purchases+pc.helpers+pc.transport+pc.other;
  return{revenue:t.total,lineCost,costs,profit:t.total-costs};
}
