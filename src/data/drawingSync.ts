// Сохранение чертежа и передача контуров в связанные помещения. Общая для 2D-редактора и 3D.
import {db,saveRoom,now} from './db';
import {Drawing,Room} from './types';
import * as D from '../core/drawing';
import type {Opening} from '../core/room';
/** Проёмы грани → проёмы помещения. Id и ручные поля (откос, название) переносятся с прежних по порядку. */
export function faceOpenings(f:D.Face,prev:Opening[]):Opening[]{
  const old=prev.filter(x=>x.fromDrawing);
  return f.openings.map((o,i)=>{const p=old[i];return{id:p?.id??`${f.key.slice(0,8)}-${i}`,type:o.type,width:o.width/1000,height:o.height/1000,count:1,fromDrawing:true as const,wall:o.wall??null,sill:o.sill!=null?o.sill/1000:undefined,depth:p?.depth,name:p?.name};});
}
const sig=(o:Opening[])=>JSON.stringify(o.filter(x=>x.fromDrawing).map(x=>[x.type,x.width,x.height,x.wall??null,x.sill??null]));
/** Записывает модель и обновляет помещения, привязанные к граням. true — помещения изменились. */
export async function saveDrawingModel(doc:Drawing,model:D.DrawingModel):Promise<{doc:Drawing;roomsChanged:boolean}>{
  const d={...doc,model,updatedAt:now()};await db.drawings.put(d);let changed=false;
  if(d.projectId){const faces=D.findFaces(model);const linked=(await db.rooms.where('projectId').equals(d.projectId).toArray()).filter(r=>r.drawingId===d.id&&!r.deletedAt);
    for(const r of linked){const f=faces.find(x=>x.key===r.faceKey);if(!f) continue;const v=D.faceToVertices(f);const ops=faceOpenings(f,r.openings);const manual=r.openings.filter(x=>!x.fromDrawing);
      if(JSON.stringify(v)!==JSON.stringify(r.vertices)||sig(ops)!==sig(r.openings)){await saveRoom({...r,shape:'poly',polyMode:'vertices',vertices:v,openings:[...ops,...manual]});changed=true;}}}
  return{doc:d,roomsChanged:changed};
}
export async function projectRooms(projectId:string|null):Promise<Room[]>{if(!projectId) return[];return(await db.rooms.where('projectId').equals(projectId).toArray()).filter(r=>!r.deletedAt);}
/** Привязать грань к помещению (новому или существующему). */
export async function linkFace(doc:Drawing,model:D.DrawingModel,f:D.Face,r:Room){
  await saveRoom({...r,shape:'poly',polyMode:'vertices',vertices:D.faceToVertices(f),height:r.height||model.defaultHeight/1000,drawingId:doc.id,faceKey:f.key,openings:[...faceOpenings(f,[]),...r.openings.filter(o=>!o.fromDrawing)]});
}
