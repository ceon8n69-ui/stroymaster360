import React,{useEffect,useState,lazy,Suspense} from 'react';
import {HashRouter,MemoryRouter,Routes,Route,NavLink,useLocation,Navigate} from 'react-router-dom';
const Router:any=import.meta.env.VITE_SINGLE?MemoryRouter:HashRouter;
import {Home,ReceiptText,PencilRuler,Tags} from 'lucide-react';
import {ensureSeed,getSettings,db} from './data/db';
import {setLang,t} from './ui/i18n';
import {Overlays,toast} from './ui/kit';
import {ObjectsScreen} from './screens/Objects';
import {ProjectScreen} from './screens/Project';
import {RoomScreen} from './screens/Room';
import {EstimatesScreen,EstimateScreen} from './screens/Estimates';
import {PriceScreen} from './screens/Price';
import {CalcScreen} from './screens/Calc';
import {SettingsScreen} from './screens/Settings';
import {DrawingsScreen} from './screens/Drawings';
const Plan3D=lazy(()=>import('./screens/Plan3D').then(m=>({default:m.Plan3D})));
const DrawingEditor=lazy(()=>import('./screens/DrawingEditor').then(m=>({default:m.DrawingEditor})));
function Tabs(){
  const{pathname}=useLocation();if(/^\/drawings\/[^/]+/.test(pathname)) return null;
  const items=[['/','Объекты',Home],['/estimates','Сметы',ReceiptText],['/drawings','Чертежи',PencilRuler],['/price','Прайс',Tags]] as const;
  return <nav className="tabbar fixed left-0 right-0 z-40 flex justify-center px-3 pointer-events-none" style={{bottom:'calc(var(--sab) + 10px)'}}><div className="glass pointer-events-auto rounded-[24px] shadow-bar flex w-full max-w-[520px] p-1.5 gap-1">
    {items.map(([to,label,I])=><NavLink key={to} to={to} end={to==='/'} className={({isActive})=>`flex-1 h-[60px] rounded-[18px] flex flex-col items-center justify-center gap-0.5 text-[12px] ${isActive?'text-white':'text-ink'}`} style={({isActive})=>isActive?{background:'linear-gradient(160deg,#F4660F,#F9A24A)'}:undefined} data-testid={`tab-${to}`}><I size={22}/><span>{t(label)}</span></NavLink>)}
  </div></nav>;
}
export function App(){
  const[ready,setReady]=useState(false);const[,force]=useState(0);const[err,setErr]=useState<string|null>(null);
  useEffect(()=>{(async()=>{try{await ensureSeed();if(import.meta.env.VITE_SINGLE){const{seedDemo}=await import('./data/demo');await seedDemo();}const s=await getSettings();setLang(s.lang);document.documentElement.lang=s.lang;
      try{await navigator.storage?.persist?.();}catch{}
      setReady(true);}catch(e:any){setErr(String(e?.message??e));}})();
    const onI=(e:Event)=>{const el=e.target as HTMLElement;if(/INPUT|TEXTAREA|SELECT/.test(el.tagName)) document.body.classList.add('kbd-open');};
    const onO=()=>{setTimeout(()=>{const a=document.activeElement as HTMLElement|null;if(!a||!/INPUT|TEXTAREA|SELECT/.test(a.tagName)) document.body.classList.remove('kbd-open');},60);};
    const onK=(e:KeyboardEvent)=>{const el=e.target as HTMLElement;if(e.key==='Enter'&&el.tagName==='INPUT') el.blur();};document.addEventListener('keydown',onK);document.addEventListener('focusin',onI);document.addEventListener('focusout',onO);
    if((window as any).Capacitor?.isNativePlatform?.()){import('@capacitor/app').then(({App:A})=>{A.addListener('backButton',({canGoBack})=>{if(canGoBack) window.history.back();else A.minimizeApp();});});}
    const lc=()=>force(x=>x+1);window.addEventListener('langchange',lc);
    // обновление PWA: файлы подменяются только по согласию, данные в IndexedDB не затрагиваются
    (async()=>{try{if('serviceWorker' in navigator&&import.meta.env.PROD&&!import.meta.env.VITE_SINGLE&&!(window as any).Capacitor?.isNativePlatform?.()){const{registerSW}=await import('virtual:pwa-register');const up=registerSW({onNeedRefresh(){toast(t('Загружена новая версия — обновится при следующем запуске'));},onOfflineReady(){}});void up;}}catch{}})();
    return()=>{document.removeEventListener('keydown',onK);document.removeEventListener('focusin',onI);document.removeEventListener('focusout',onO);window.removeEventListener('langchange',lc);};
  },[]);
  if(err) return <div className="p-6"><div className="text-[18px] font-medium">{t('Хранилище недоступно')}</div><div className="text-[14px] text-ink2 mt-2">{err}</div><div className="text-[14px] text-ink2 mt-2">{t('Приватный режим браузера может блокировать базу данных.')}</div></div>;
  if(!ready) return null;
  void db;
  return <Router><Routes>
    <Route path="/" element={<ObjectsScreen/>}/>
    <Route path="/objects/:id" element={<ProjectScreen/>}/><Route path="/objects/:id/:tab" element={<ProjectScreen/>}/>
    <Route path="/objects/:id/rooms/:rid" element={<RoomScreen/>}/>
    <Route path="/estimates" element={<EstimatesScreen/>}/><Route path="/estimates/:id" element={<EstimateScreen/>}/>
    <Route path="/drawings" element={<DrawingsScreen/>}/><Route path="/drawings/:id" element={<Suspense fallback={null}><DrawingEditor/></Suspense>}/><Route path="/drawings/:id/3d" element={<Suspense fallback={<div className="fixed inset-0 bg-[#EEF0F3]"/>}><Plan3D/></Suspense>}/>
    <Route path="/price" element={<PriceScreen/>}/><Route path="/calc/:id" element={<CalcScreen/>}/>
    <Route path="/settings" element={<SettingsScreen/>}/><Route path="*" element={<Navigate to="/"/>}/>
  </Routes><Tabs/><Overlays/></Router>;
}
