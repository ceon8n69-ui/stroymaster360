import {zipSync,unzipSync,strToU8,strFromU8} from 'fflate';
import {db,DATA_TABLES,now,getSettings,patchSettings} from './db';
import {SCHEMA_VERSION} from './types';
import {uid} from '../core/drawing';
const FORMAT='stroymaster360-backup';
function fnv(s:string){let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193);}return(h>>>0).toString(16);}
async function blobToU8(b:Blob):Promise<Uint8Array>{
  if(typeof b.arrayBuffer==='function') return new Uint8Array(await b.arrayBuffer());
  return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(new Uint8Array(r.result as ArrayBuffer));r.onerror=rej;r.readAsArrayBuffer(b);});
}
export async function exportBackup(touch=true):Promise<Uint8Array>{
  const data:Record<string,any[]>={};const files:Record<string,Uint8Array>={};const blobMeta:Record<string,string>={};
  for(const t of DATA_TABLES){const rows=await (db as any)[t].toArray();
    data[t]=[];for(const r of rows){ if(r.blob){const key=`blobs/${t}_${r.id}`;files[key]=await blobToU8(r.blob);blobMeta[key]=r.blob.type||'application/octet-stream';const{blob,...rest}=r;data[t].push({...rest,_blob:key});}else data[t].push(r);}
  }
  const json=JSON.stringify(data);const counts=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,v.length]));
  const manifest={format:FORMAT,schemaVersion:SCHEMA_VERSION,exportedAt:now(),counts,checksum:fnv(json),blobMeta};
  files['manifest.json']=strToU8(JSON.stringify(manifest));files['data.json']=strToU8(json);
  const zip=zipSync(files,{level:6});if(touch) await patchSettings({lastBackupAt:now()});return zip;
}
export interface BackupPreview{ok:boolean;error?:string;exportedAt?:number;schemaVersion?:number;counts?:Record<string,number>;newProjects:string[];conflicts:{id:string;name:string}[];raw?:{data:Record<string,any[]>;files:Record<string,Uint8Array>;manifest:any}}
export async function previewBackup(bytes:Uint8Array):Promise<BackupPreview>{
  const bad=(error:string):BackupPreview=>({ok:false,error,newProjects:[],conflicts:[]});
  let files:Record<string,Uint8Array>;try{files=unzipSync(bytes);}catch{return bad('Файл не является архивом резервной копии');}
  if(!files['manifest.json']||!files['data.json']) return bad('В архиве нет данных резервной копии');
  let manifest:any,data:any,json='';try{manifest=JSON.parse(strFromU8(files['manifest.json']));json=strFromU8(files['data.json']);data=JSON.parse(json);}catch{return bad('Файлы копии повреждены');}
  if(manifest.format!==FORMAT) return bad('Это резервная копия другого приложения');
  if(manifest.schemaVersion>SCHEMA_VERSION) return bad('Копия создана более новой версией приложения. Обновите приложение.');
  if(fnv(json)!==manifest.checksum) return bad('Контрольная сумма не совпадает — копия повреждена');
  for(const[k,v] of Object.entries<string>(manifest.blobMeta||{})) if(!files[k]) return bad(`В копии нет файла ${k} (${v})`);
  const newProjects:string[]=[],conflicts:{id:string;name:string}[]=[];
  for(const p of data.projects||[]){const ex=await db.projects.get(p.id);if(!ex) newProjects.push(p.name);else if(JSON.stringify(ex)!==JSON.stringify(p)) conflicts.push({id:p.id,name:p.name});}
  return{ok:true,exportedAt:manifest.exportedAt,schemaVersion:manifest.schemaVersion,counts:manifest.counts,newProjects,conflicts,raw:{data,files,manifest}};
}
function revive(rows:any[],raw:NonNullable<BackupPreview['raw']>){
  return rows.map(r=>{if(!r._blob) return r;const{_blob,...rest}=r;return{...rest,blob:new Blob([raw.files[_blob] as BlobPart],{type:raw.manifest.blobMeta[_blob]})};});
}
/** Перед любым импортом делается снимок текущей базы, чтобы можно было вернуться. */
async function snapshot(reason:string){const z=await exportBackup(false);await db.snapshots.put({id:uid(),at:now(),reason,blob:new Blob([z as BlobPart],{type:'application/zip'})});
  const all=await db.snapshots.orderBy('at').toArray();for(const s of all.slice(0,-3)) await db.snapshots.delete(s.id);}
/** merge — существующие данные не меняются; конфликтующие объекты добавляются копией. replace — заменяет всё. */
export async function applyBackup(p:BackupPreview,mode:'merge'|'replace'){
  if(!p.ok||!p.raw) throw new Error(p.error||'Копия не прошла проверку');
  await snapshot(mode==='replace'?'Перед восстановлением':'Перед объединением');const raw=p.raw;let data=raw.data;
  if(mode==='merge'&&p.conflicts.length){ // конфликтующие объекты получают новые id вместе со всем содержимым
    const child=['rooms','estimates','drawings','calcRuns','txs','photos','notes','docs'];const ids=new Map<string,string>();
    for(const c of p.conflicts){ids.set(c.id,uid());for(const t of child) for(const r of data[t]||[]) if(r.projectId===c.id) ids.set(r.id,uid());}
    let s=JSON.stringify(data);const conflictIds=new Set(p.conflicts.map(c=>c.id));
    const copied:Record<string,any[]>={};for(const t of['projects',...child]){const orig=(data[t]||[]);const pick=orig.filter((r:any)=>t==='projects'?conflictIds.has(r.id):conflictIds.has(r.projectId));
      let js=JSON.stringify(pick);ids.forEach((nw,old)=>{js=js.split(old).join(nw);});copied[t]=JSON.parse(js).map((r:any)=>t==='projects'?{...r,name:`${r.name} (из копии)`}:r);}
    data={...JSON.parse(s)};for(const t of Object.keys(copied)){const orig=(data[t]||[]).filter((r:any)=>t==='projects'?!conflictIds.has(r.id):!conflictIds.has(r.projectId));data[t]=[...orig,...copied[t]];}
  }
  const tables=DATA_TABLES.map(t=>(db as any)[t]);
  await db.transaction('rw',tables,async()=>{
    if(mode==='replace') for(const t of tables) await t.clear();
    for(const t of DATA_TABLES){ if(t==='settings'&&mode==='merge') continue;const rows=revive(data[t]||[],raw);
      if(mode==='replace') await (db as any)[t].bulkPut(rows);
      else for(const r of rows){if(t==='priceItems'&&(await db.priceItems.get(r.id))) continue;if(!(await (db as any)[t].get(r.id))) await (db as any)[t].add(r);}
    }
  });
  if(mode==='replace'){const s=await getSettings();await db.settings.put(s);}
}
