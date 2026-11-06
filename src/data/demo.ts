// Пример данных только для сборки-просмотра. В рабочей версии не используется.
import {db,base,emptyRoom,saveRoom,newEstimate,itemFromPrice,getSettings,patchSettings} from './db';
import {planFromRooms} from '../screens/Drawings';
import {tr} from '../ui/i18n';
export async function seedDemo(){
  const s=await getSettings();if((s as any).demoSeeded) return;await patchSettings({demoSeeded:true} as any);
  const p={...base(),name:tr('Пример: квартира'),type:'Квартира',address:'',client:'',phone:'',startDate:new Date().toISOString().slice(0,10),status:'В работе',notes:''};await db.projects.add(p);
  const mk=async(n:string,l:number,w:number,ops:any[])=>{const r={...emptyRoom(p.id,n),length:l,width:w,openings:ops};await saveRoom(r);return r;};
  const a=await mk('Кухня',4.5,3.2,[{id:'o1',type:'window',width:1.5,height:1.4,count:1},{id:'o2',type:'door',width:.9,height:2.1,count:1}]);const b=await mk('Ванная',2.4,1.8,[{id:'o3',type:'door',width:.8,height:2.1,count:1}]);const c=await mk('Комната',5,3.6,[{id:'o4',type:'window',width:1.8,height:1.4,count:1},{id:'o5',type:'door',width:.9,height:2.1,count:1}]);
  await planFromRooms(p.id,[a,b,c],'План квартиры','flat');const rooms=await db.rooms.where('projectId').equals(p.id).toArray();const all=await db.priceItems.toArray();
  const price:Record<string,number>={'Штукатурка':25000,'Стяжка':18050,'Плитка на пол':60000,'Покраска':9000};for(const x of all) if(price[x.name]) await db.priceItems.update(x.id,{price:price[x.name]});
  const e=await newEstimate(p.id,tr('Смета, пример'));const pick=(n:string)=>({...all.find(x=>x.name===n)!,price:price[n]});
  const ids=rooms.map(r=>r.id);const items=[itemFromPrice(pick('Штукатурка'),{roomIds:ids,rooms}),itemFromPrice(pick('Стяжка'),{roomIds:ids,rooms}),itemFromPrice(pick('Покраска'),{roomIds:ids,rooms}),itemFromPrice(pick('Плитка на пол'),{roomIds:[b.id],rooms})].map((i,k)=>({...i,doneQty:k===0?i.qty:k===1?i.qty/2:0}));
  await db.estimates.put({...e,items,status:'approved',approvedAt:Date.now()});
  const d=(n:number)=>{const x=new Date();x.setDate(x.getDate()-n);return x.toISOString().slice(0,10);};
  for(const[t,am,n] of[['advance',1500000,18],['advance',800000,6],['material',620000,16],['helper',300000,5]] as const) await db.txs.add({...base(),projectId:p.id,type:t,amount:am,date:d(n),note:''});
}
