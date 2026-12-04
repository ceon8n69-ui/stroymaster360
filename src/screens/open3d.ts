import {db} from '../data/db';
import {Room} from '../data/types';
import {computeRoom} from '../core/room';
import {DRAW_MODES} from '../core/drawing';
import {planFromRooms} from './Drawings';
import {t} from '../ui/i18n';
import {toast} from '../ui/kit';
/** Открыть объект в 3D: план помещения, свежий план объекта или новый план из замеров. */
export async function open3D(projectId:string,nav:(to:string)=>void,room?:Room|null){
  if(room?.drawingId&&await db.drawings.get(room.drawingId)){nav(`/drawings/${room.drawingId}/3d`);return;}
  const ds=(await db.drawings.where('projectId').equals(projectId).toArray()).filter(d=>!d.deletedAt&&d.model.walls.length>0&&DRAW_MODES.find(m=>m.key===d.mode)?.walls).sort((a,b)=>b.updatedAt-a.updatedAt);
  const rooms=(await db.rooms.where('projectId').equals(projectId).toArray()).filter(r=>!r.deletedAt);
  const free=rooms.filter(r=>!r.faceKey&&computeRoom(r).ok);
  if(free.length&&(!ds.length||room&&!room.faceKey)){const d=await planFromRooms(projectId,rooms,t('План для 3D'),'flat');toast(t('План построен из замеров. Расставить помещения можно на чертеже.'));nav(`/drawings/${d.id}/3d`);return;}
  if(ds.length){nav(`/drawings/${ds[0].id}/3d`);return;}
  toast(t('Сначала введите размеры помещения или нарисуйте план'),'err');
}
