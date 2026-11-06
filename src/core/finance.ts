import {Kop} from './money';
import {computeTotals,EstimateLike} from './estimate';
export type TxType='advance'|'material'|'helper'|'transport'|'other';
export interface TxLike{type:TxType;amount:Kop}
export const TX_LABEL:Record<TxType,string>={advance:'Платёж заказчика',material:'Материалы',helper:'Оплата помощникам',transport:'Транспорт',other:'Прочие расходы'};
export function projectFinance(estimates:(EstimateLike&{status:string})[],txs:TxLike[]){
  // Согласованная сумма = утверждённые сметы без доп. работ. Доп. работы показываются отдельно.
  let agreed=0,extras=0;
  for(const e of estimates){ if(e.status!=='approved') continue; const t=computeTotals(e); extras+=t.extras; agreed+=t.total-t.extras; }
  const sum=(k:TxType)=>txs.filter(t=>t.type===k).reduce((s,t)=>s+t.amount,0);
  const received=sum('advance'),materials=sum('material'),helpers=sum('helper'),transport=sum('transport'),other=sum('other');
  const costs=materials+helpers+transport+other; const contract=agreed+extras;
  return{agreed,extras,contract,received,remaining:contract-received,materials,helpers,transport,other,costs,
    actualProfit:received-costs,expectedProfit:contract-costs,paidPct:contract>0?received/contract*100:0};
}
