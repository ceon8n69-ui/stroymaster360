import React,{useEffect,useRef,useState} from 'react';
import {ChevronLeft,X,Check,AlertTriangle,Info} from 'lucide-react';
import {useNavigate} from 'react-router-dom';
import {parseExpr,isExpr,fmt} from '../core/units';
import {t} from './i18n';
/**
 * Числовое поле: принимает запятую и выражения («2,4+0,6», «250 см»), не теряет ввод и фокус, подсвечивает ошибку.
 * onChange вызывается только с корректным числом. Пока поле стёрто, значение в модели не трогаем:
 * экран не перестраивается под пальцем. После ухода из пустого поля: required — вернуть прежнее значение, иначе 0.
 */
export function NumField({label,value,onChange,unit,err,min=0,placeholder,testid,allowEmpty,required,hint}:{label?:string;value:number|null|undefined;onChange:(v:number)=>void;unit?:string;err?:string|boolean;min?:number;placeholder?:string;testid?:string;allowEmpty?:boolean;required?:boolean;hint?:string}){
  const show=(v:number|null|undefined)=>v==null?'':String(v).replace('.',',');
  const[txt,setTxt]=useState(show(value));const[focused,setFocused]=useState(false);const focus=useRef(false);
  useEffect(()=>{if(!focus.current){const cur=parseExpr(txt,unit);if(cur!==(value??null)) setTxt(show(value));}},[value]);
  const n=parseExpr(txt,unit);const invalid=txt!==''&&(n==null||n<min);const expr=focused&&txt!==''&&n!=null&&isExpr(txt);
  return <label className="block min-w-0">{label&&<span className="lbl">{t(label)}{unit?`, ${t(unit)}`:''}</span>}
    <input data-testid={testid} inputMode="decimal" enterKeyHint="next" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={placeholder??'0'} className={`field num ${invalid||err?'field-err':''}`} value={txt}
      onFocus={e=>{focus.current=true;setFocused(true);const el=e.currentTarget;setTimeout(()=>{if(document.activeElement===el) el.scrollIntoView({block:'center',behavior:'auto'});},250);}}
      onBlur={()=>{focus.current=false;setFocused(false);
        if(txt.trim()===''){if(required||allowEmpty===false) setTxt(show(value));else if((value??0)!==0) onChange(0);return;}
        const p=parseExpr(txt,unit);if(p!=null&&p>=min){setTxt(show(p));if(p!==value) onChange(p);}}}
      onChange={e=>{const v=e.target.value;setTxt(v);if(v.trim()===''){if(allowEmpty) onChange(0);return;}const p=parseExpr(v,unit);if(p!=null&&p>=min&&p!==value) onChange(p);}}/>
    {expr?<span className="block text-[13px] text-acc mt-1 num">= {fmt(n!,3)}{unit?` ${t(unit)}`:''}</span>:invalid?<span className="block text-[13px] text-bad mt-1">{t('Введите число')}{min===0?` ${t('не меньше нуля')}`:''}</span>:hint?<span className="block text-[12px] text-mute mt-1">{t(hint)}</span>:null}
  </label>;
}
export function TextField({label,value,onChange,area,type,placeholder,testid}:{label?:string;value:string;onChange:(v:string)=>void;area?:boolean;type?:string;placeholder?:string;testid?:string}){
  const sc=(e:any)=>{const el=e.currentTarget;setTimeout(()=>el.scrollIntoView({block:'center'}),250);};
  return <label className="block min-w-0">{label&&<span className="lbl">{t(label)}</span>}
   {area?<textarea data-testid={testid} rows={3} className="field h-auto py-3" value={value} placeholder={placeholder} onFocus={sc} onChange={e=>onChange(e.target.value)}/>:<input data-testid={testid} type={type??'text'} className="field" value={value} placeholder={placeholder} onFocus={sc} onChange={e=>onChange(e.target.value)}/>}
  </label>;
}
export function Select({label,value,onChange,options,testid}:{label?:string;value:string;onChange:(v:string)=>void;options:{value:string;label:string}[];testid?:string}){
  return <label className="block min-w-0">{label&&<span className="lbl">{t(label)}</span>}<select data-testid={testid} className="field appearance-none" value={value} onChange={e=>onChange(e.target.value)}>{options.map(o=><option key={o.value} value={o.value}>{t(o.label)}</option>)}</select></label>;
}
export function Header({title,back,right,sub}:{title:string;back?:boolean|string;right?:React.ReactNode;sub?:React.ReactNode}){
  const nav=useNavigate();
  return <div className="safe-top px-4 pb-3">
    <div className="flex items-center gap-3 min-h-[48px]">
      {back?<button aria-label={t('Назад')} className="iconbtn" onClick={()=>typeof back==='string'?nav(back,{replace:true}):nav(-1)}><ChevronLeft size={22}/></button>:null}
      <h1 className={`flex-1 min-w-0 truncate text-[20px] font-medium ${back?'text-center':''}`}>{title}</h1>
      {right??(back?<span className="w-12"/>:null)}
    </div>{sub&&<div className="mt-3">{sub}</div>}
  </div>;
}
export function Sheet({open,onClose,title,children,testid}:{open:boolean;onClose:()=>void;title?:string;children:React.ReactNode;testid?:string}){
  useEffect(()=>{if(open){document.body.style.overflow='hidden';return()=>{document.body.style.overflow='';};}},[open]);
  if(!open) return null;
  return <div className="fixed inset-0 z-50 flex flex-col justify-end" data-testid={testid}>
    <div className="absolute inset-0 bg-ink/35" onClick={onClose}/>
    <div className="relative sheet-enter bg-white rounded-t-[28px] max-h-[92dvh] flex flex-col w-full max-w-[640px] mx-auto">
      <div className="flex items-center gap-3 px-5 pt-4 pb-2"><div className="flex-1 min-w-0 text-[19px] font-medium truncate">{title}</div><button aria-label={t('Закрыть')} className="iconbtn-soft" onClick={onClose}><X size={20}/></button></div>
      <div className="overflow-y-auto px-5 pb-[calc(var(--sab)+20px)] pt-1">{children}</div>
    </div></div>;
}
type Conf={title:string;text?:string;ok:string;danger?:boolean;resolve:(v:boolean)=>void};
let setConf:((c:Conf|null)=>void)|null=null;
export const confirmDlg=(title:string,text?:string,ok='Удалить',danger=true)=>new Promise<boolean>(res=>{setConf?.({title,text,ok,danger,resolve:res});});
type Toast={text:string;kind?:'ok'|'err'};let setToastF:((t:Toast|null)=>void)|null=null;
export const toast=(text:string,kind:'ok'|'err'='ok')=>{setToastF?.({text,kind});};
export function Overlays(){
  const[c,sc]=useState<Conf|null>(null);const[to,st]=useState<Toast|null>(null);setConf=sc;setToastF=st;
  useEffect(()=>{if(to){const h=setTimeout(()=>st(null),3200);return()=>clearTimeout(h);}},[to]);
  return <>{c&&<div className="fixed inset-0 z-[70] flex items-center justify-center p-5" data-testid="confirm"><div className="absolute inset-0 bg-ink/40"/><div className="relative bg-white rounded-[24px] p-5 w-full max-w-[400px]"><div className="text-[18px] font-medium">{t(c.title)}</div>{c.text&&<div className="text-[15px] text-ink2 mt-2 whitespace-pre-line">{c.text}</div>}
    <div className="grid grid-cols-2 gap-3 mt-5"><button className="btn btn-s" onClick={()=>{c.resolve(false);sc(null);}}>{t('Отмена')}</button><button data-testid="confirm-ok" className={`btn ${c.danger?'btn-d':'btn-p'}`} onClick={()=>{c.resolve(true);sc(null);}}>{t(c.ok)}</button></div></div></div>}
    {to&&<div role="status" className="fixed left-4 right-4 z-[80] flex justify-center pointer-events-none" style={{top:'calc(var(--sat) + 70px)'}}><div className={`px-4 py-3 rounded-[16px] text-[15px] text-white max-w-[480px] flex gap-2 items-start ${to.kind==='err'?'bg-bad':'bg-ink'}`}>{to.kind==='err'?<AlertTriangle size={18} className="shrink-0 mt-0.5"/>:<Check size={18} className="shrink-0 mt-0.5"/>}<span>{to.text}</span></div></div>}</>;
}
export const Notice=({kind='warn',children}:{kind?:'warn'|'bad'|'info';children:React.ReactNode})=><div className={`flex gap-2.5 rounded-[16px] p-3 text-[14px] leading-snug ${kind==='bad'?'bg-badbg text-bad':kind==='warn'?'bg-warnbg text-warn':'bg-soft text-ink2'}`}>{kind==='info'?<Info size={18} className="shrink-0 mt-0.5"/>:<AlertTriangle size={18} className="shrink-0 mt-0.5"/>}<div className="min-w-0">{children}</div></div>;
export const Ring=({pct,size=64,stroke=6,color='#6CBF6A',label}:{pct:number;size?:number;stroke?:number;color?:string;label?:string})=>{const r=(size-stroke)/2,c=2*Math.PI*r,p=Math.max(0,Math.min(100,pct));
  return <div className="relative shrink-0" style={{width:size,height:size}} role="img" aria-label={`${Math.round(p)}%`}><svg className="static" width={size} height={size}><circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#ECEAE4" strokeWidth={stroke}/><circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c*p/100} ${c}`} transform={`rotate(-90 ${size/2} ${size/2})`}/></svg><div className="absolute inset-0 flex items-center justify-center text-[12px] num">{label??`${Math.round(p)}%`}</div></div>;};
export const Stat=({label,value,tone}:{label:string;value:React.ReactNode;tone?:'bad'|'ok'})=><div className="min-w-0"><div className="text-[13px] text-mute">{t(label)}</div><div className={`text-[17px] num mt-0.5 ${tone==='bad'?'text-bad':tone==='ok'?'text-[#3f9a3d]':''}`}>{value}</div></div>;
export const Empty=({icon,title,text,action}:{icon?:React.ReactNode;title:string;text?:string;action?:React.ReactNode})=><div className="card p-6 text-center"><div className="flex justify-center text-acc mb-2">{icon}</div><div className="text-[17px] font-medium">{t(title)}</div>{text&&<div className="text-[14px] text-ink2 mt-1">{t(text)}</div>}{action&&<div className="mt-4">{action}</div>}</div>;
export const q=(v:number,d=2)=>fmt(v,d);
export function downloadBlob(blob:Blob,name:string){const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);}
export const fmtDate=(s:string|number)=>{const d=new Date(s);if(isNaN(+d)) return String(s);return`${String(d.getDate()).padStart(2,'0')}.${String(d.getMonth()+1).padStart(2,'0')}.${d.getFullYear()}`;};
export const today=()=>{const d=new Date();return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
