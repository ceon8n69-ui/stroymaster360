import React,{useEffect,useRef,useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {Download,Upload,ShieldCheck,RotateCcw,Trash2,Languages} from 'lucide-react';
import {db,getSettings,patchSettings,restoreProject,purgeProject,integrityReport,now} from '../data/db';
import {exportBackup,previewBackup,applyBackup,BackupPreview} from '../data/backup';
import {Settings} from '../data/types';
import {t,setLang} from '../ui/i18n';
import {Header,Sheet,NumField,TextField,Notice,confirmDlg,toast,fmtDate} from '../ui/kit';
import {saveFile,isIOS,isNative,isStandalone} from '../ui/platform';
import {fromKop,toKop} from '../core/money';
export function SettingsScreen(){
  const[s,setS]=useState<Settings|null>(null);useEffect(()=>{getSettings().then(setS);},[]);const fi=useRef<HTMLInputElement>(null);const lg=useRef<HTMLInputElement>(null);const[pv,setPv]=useState<BackupPreview|null>(null);const[busy,setBusy]=useState(false);const[issues,setIssues]=useState<string[]|null>(null);const[usage,setUsage]=useState<string>('');
  const trash=useLiveQuery(()=>db.projects.toArray().then(a=>a.filter(p=>p.deletedAt)),[])??[];
  useEffect(()=>{navigator.storage?.estimate?.().then(e=>{if(e.usage!=null) setUsage(`${(e.usage/1048576).toFixed(1)} ${t('МБ')}`);}).catch(()=>{});},[]);
  if(!s) return null;
  const pr=(p:Partial<Settings['profile']>)=>{const n={...s,profile:{...s.profile,...p}};setS(n);patchSettings({profile:n.profile});};
  const iosWeb=isIOS()&&!isNative();
  const doExport=async()=>{setBusy(true);try{const z=await exportBackup();const d=new Date().toISOString().slice(0,10);await saveFile(z,`stroymaster360-backup-${d}.zip`,'application/zip',true);const n=await getSettings();setS(n);toast(t('Резервная копия создана'));}catch(e:any){toast(String(e.message??e),'err');}setBusy(false);};
  return <div className="tabbar-space min-h-full"><div className="hero-soft"><Header back="/" title={t('Настройки')}/></div>
   <div className="px-4 space-y-3 max-w-[640px] mx-auto">
    <div className="card p-4 space-y-3"><h3 className="h-sec">{t('Для документов')}</h3><TextField testid="s-name" label="Ваше имя или название" value={s.profile.name} onChange={v=>pr({name:v})}/><div className="grid grid-cols-2 gap-3"><TextField label="Телефон" type="tel" value={s.profile.phone} onChange={v=>pr({phone:v})}/><TextField label="Эл. почта" type="email" value={s.profile.email} onChange={v=>pr({email:v})}/></div>
     <div className="flex items-center gap-3">{s.profile.logo&&<img src={s.profile.logo} alt="" className="w-14 h-14 rounded-[14px] object-contain bg-soft"/>}<button className="btn btn-s flex-1" onClick={()=>lg.current?.click()}>{s.profile.logo?t('Заменить логотип'):t('Добавить логотип')}</button>{s.profile.logo&&<button aria-label={t('Удалить')} className="iconbtn-soft !h-[52px] !w-[52px]" onClick={()=>pr({logo:null})}><Trash2 size={18}/></button>}</div>
     <input ref={lg} type="file" accept="image/png,image/jpeg" className="hidden" onChange={e=>{const f=e.target.files?.[0];if(!f) return;if(f.size>1.5e6){toast(t('Логотип больше 1,5 МБ'),'err');return;}const r=new FileReader();r.onload=()=>pr({logo:String(r.result)});r.readAsDataURL(f);e.target.value='';}}/>
     <TextField label="Условия по умолчанию" area value={s.profile.terms} onChange={v=>pr({terms:v})} placeholder={t('Срок действия сметы, порядок оплаты…')}/><NumField label="Минимальная стоимость работы или выезда" unit="₴" value={fromKop(s.profile.minCharge)} onChange={v=>pr({minCharge:toKop(v)})}/></div>
    <div className="card p-4"><h3 className="h-sec mb-2 flex items-center gap-2"><Languages size={19}/>{t('Язык')}</h3><div className="grid grid-cols-2 gap-2">{([['ru','Русский'],['uk','Українська']] as const).map(([k,l])=><button key={k} data-testid={`lang-${k}`} className={`btn ${s.lang===k?'bg-ink text-white':'btn-s'}`} onClick={async()=>{setLang(k);document.documentElement.lang=k;const n={...s,lang:k};setS(n);await patchSettings({lang:k});window.dispatchEvent(new Event('langchange'));}}>{l}</button>)}</div></div>
    <div className="card p-4 space-y-3"><h3 className="h-sec">{t('Резервная копия')}</h3>
     {iosWeb&&<Notice kind="bad">{t('На iPhone браузер может удалить данные сайта, если приложением долго не пользоваться или мало памяти. Регулярно сохраняйте копию в «Файлы» или iCloud.')}{!isStandalone()&&<div className="mt-1">{t('Добавьте приложение на домашний экран: так данные хранятся надёжнее.')}</div>}</Notice>}
     <div className="text-[14px] text-ink2">{t('Последняя копия')}: <span data-testid="last-backup">{s.lastBackupAt?fmtDate(s.lastBackupAt):t('ещё не создавалась')}</span>{usage&&<> · {t('занято')} {usage}</>}</div>
     <div className="grid grid-cols-2 gap-2"><button data-testid="backup-export" className="btn btn-p !px-2" disabled={busy} onClick={doExport}><Download size={18}/>{t('Создать')}</button><button data-testid="backup-import" className="btn btn-s !px-2" onClick={()=>fi.current?.click()}><Upload size={18}/>{t('Восстановить')}</button></div>
     <input ref={fi} data-testid="backup-file" type="file" accept=".zip,application/zip" className="hidden" onChange={async e=>{const f=e.target.files?.[0];e.target.value='';if(!f) return;setPv(await previewBackup(new Uint8Array(await f.arrayBuffer())));}}/>
     <button data-testid="integrity" className="btn btn-s w-full" onClick={async()=>setIssues(await integrityReport())}><ShieldCheck size={18}/>{t('Проверить целостность данных')}</button>
     {issues&&(issues.length?<Notice kind="bad">{issues.slice(0,8).map(x=><div key={x}>{x}</div>)}</Notice>:<Notice kind="info"><span data-testid="integrity-ok">{t('Ошибок не найдено')}</span></Notice>)}
    </div>
    {trash.length>0&&<div className="card p-4"><h3 className="h-sec mb-1">{t('Корзина')}</h3>{trash.map(p=><div key={p.id} data-testid="trash-row" className="flex items-center gap-2 py-2 border-t border-line first-of-type:border-0"><span className="flex-1 min-w-0 truncate text-[15px]">{p.name}</span><button aria-label={t('Восстановить')} data-testid="trash-restore" className="iconbtn-soft" onClick={()=>restoreProject(p.id)}><RotateCcw size={18}/></button><button aria-label={t('Удалить навсегда')} className="iconbtn-soft" onClick={async()=>{if(await confirmDlg('Удалить навсегда?',`«${p.name}» ${t('и всё содержимое будут удалены без возможности восстановления.')}`,'Удалить навсегда')) await purgeProject(p.id);}}><Trash2 size={18}/></button></div>)}</div>}
    <div className="text-center text-[13px] text-mute py-2">{t('СТРОЙМАСТЕР 360')} · 1.0.0<br/>{t('Данные хранятся только на этом устройстве')}</div>
   </div>
   <Sheet open={!!pv} onClose={()=>setPv(null)} title={t('Проверка копии')} testid="restore-sheet">{pv&&(pv.ok?<div className="space-y-3"><div className="text-[15px]">{t('Копия от')} {fmtDate(pv.exportedAt!)}. {t('Объектов')}: <span className="num">{pv.counts?.projects??0}</span>, {t('помещений')}: <span className="num">{pv.counts?.rooms??0}</span>, {t('смет')}: <span className="num">{pv.counts?.estimates??0}</span>, {t('фото')}: <span className="num">{pv.counts?.photos??0}</span></div>
     {pv.newProjects.length>0&&<Notice kind="info">{t('Новые объекты')}: {pv.newProjects.join(', ')}</Notice>}{pv.conflicts.length>0&&<Notice>{t('Отличаются от текущих')}: {pv.conflicts.map(c=>c.name).join(', ')}</Notice>}
     <button data-testid="restore-merge" className="btn btn-p w-full" onClick={async()=>{await applyBackup(pv,'merge');setPv(null);toast(t('Данные добавлены. Существующие объекты не изменены.'));}}>{t('Добавить к текущим данным')}</button>
     <div className="text-[13px] text-ink2">{t('Существующие объекты останутся без изменений, отличающиеся добавятся копиями.')}</div>
     <button data-testid="restore-replace" className="btn btn-d w-full" onClick={async()=>{if(await confirmDlg('Заменить все данные?','Текущие данные будут заменены данными из копии. Перед заменой приложение сохранит снимок.','Заменить')){await applyBackup(pv,'replace');setPv(null);const n=await getSettings();setLang(n.lang);setS(n);window.dispatchEvent(new Event('langchange'));toast(t('Данные восстановлены'));}}}>{t('Заменить все данные')}</button>
     <SnapshotInfo/></div>:<Notice kind="bad"><span data-testid="restore-err">{t(pv.error??'Ошибка')}</span></Notice>)}</Sheet>
  </div>;
}
function SnapshotInfo(){const n=useLiveQuery(()=>db.snapshots.count(),[])??0;return n?<div className="text-[13px] text-mute">{t('Сохранено снимков перед импортом')}: {n}</div>:null;}
void now;
