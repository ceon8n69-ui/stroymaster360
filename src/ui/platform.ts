// Сохранение и отправка файлов. На Android — через Filesystem и Share, в браузере — скачивание/Web Share.
import {Capacitor} from '@capacitor/core';
import {downloadBlob} from './kit';
const toB64=(u:Uint8Array)=>{let s='';const c=0x8000;for(let i=0;i<u.length;i+=c) s+=String.fromCharCode(...u.subarray(i,i+c));return btoa(s);};
export const isNative=()=>Capacitor.isNativePlatform();
export const isIOS=()=>/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
export const isStandalone=()=>(navigator as any).standalone===true||window.matchMedia?.('(display-mode: standalone)').matches;
export async function saveFile(data:Uint8Array|Blob,name:string,mime:string,share=false){
  const blob=data instanceof Blob?data:new Blob([data as BlobPart],{type:mime});
  if(isNative()){
    const[{Filesystem,Directory},{Share}]=await Promise.all([import('@capacitor/filesystem'),import('@capacitor/share')]);
    const u=new Uint8Array(await blob.arrayBuffer());const r=await Filesystem.writeFile({path:name,data:toB64(u),directory:Directory.Documents,recursive:true});
    if(share) await Share.share({title:name,url:r.uri,dialogTitle:name});return'native';
  }
  const file=new File([blob],name,{type:mime});
  if((share||isIOS())&&(navigator as any).canShare?.({files:[file]})){
    try{await navigator.share({files:[file],title:name});return'shared';}catch(e:any){if(e?.name==='AbortError') return'cancel';}
  }
  downloadBlob(blob,name);return'download';
}
export function openBlob(blob:Blob){const u=URL.createObjectURL(blob);const w=window.open(u,'_blank');if(!w){const a=document.createElement('a');a.href=u;a.target='_blank';a.click();}setTimeout(()=>URL.revokeObjectURL(u),120000);}
