// Мебель, сантехника и трассы для плана и 3D. Размеры в миллиметрах; детали — коробки в локальных осях:
// x — по ширине, y — по глубине (передняя сторона — y<0), z — вверх от пола; начало — центр основания.
import type {Layer} from './drawing';
export interface Part{x:number;y:number;z:number;w:number;d:number;h:number;c:string;glass?:boolean}
export interface FurnDef{kind:string;label:string;group:string;w:number;d:number;h:number;z?:number;layer:Layer;color:string}
const W='#F4F1EA',WOOD='#C8A27A',DARK='#4A4E57',FAB='#8E9AAF',CHROME='#C9CED6',WHITE='#FFFFFF';
export const FURN:FurnDef[]=[
 {kind:'sofa',label:'Диван',group:'Гостиная',w:2000,d:900,h:850,layer:'furniture',color:FAB},
 {kind:'armchair',label:'Кресло',group:'Гостиная',w:850,d:850,h:850,layer:'furniture',color:FAB},
 {kind:'tvstand',label:'Тумба ТВ',group:'Гостиная',w:1600,d:400,h:500,layer:'furniture',color:WOOD},
 {kind:'tv',label:'Телевизор',group:'Гостиная',w:1230,d:80,h:720,z:900,layer:'furniture',color:DARK},
 {kind:'shelf',label:'Стеллаж',group:'Гостиная',w:800,d:350,h:1800,layer:'furniture',color:WOOD},
 {kind:'bed2',label:'Кровать 160',group:'Спальня',w:1600,d:2100,h:1000,layer:'furniture',color:'#D8D2C4'},
 {kind:'bed1',label:'Кровать 90',group:'Спальня',w:900,d:2000,h:900,layer:'furniture',color:'#D8D2C4'},
 {kind:'wardrobe',label:'Шкаф',group:'Спальня',w:1200,d:600,h:2200,layer:'furniture',color:W},
 {kind:'nightstand',label:'Тумбочка',group:'Спальня',w:450,d:400,h:500,layer:'furniture',color:WOOD},
 {kind:'desk',label:'Письменный стол',group:'Спальня',w:1200,d:600,h:750,layer:'furniture',color:WOOD},
 {kind:'table',label:'Обеденный стол',group:'Кухня',w:1200,d:800,h:750,layer:'furniture',color:WOOD},
 {kind:'chair',label:'Стул',group:'Кухня',w:450,d:500,h:900,layer:'furniture',color:WOOD},
 {kind:'kbase',label:'Кухонный модуль нижний',group:'Кухня',w:600,d:600,h:870,layer:'furniture',color:W},
 {kind:'kwall',label:'Кухонный модуль верхний',group:'Кухня',w:600,d:330,h:720,z:1450,layer:'furniture',color:W},
 {kind:'ksink',label:'Мойка с тумбой',group:'Кухня',w:800,d:600,h:870,layer:'plumbing',color:W},
 {kind:'stove',label:'Плита',group:'Кухня',w:600,d:600,h:870,layer:'furniture',color:CHROME},
 {kind:'fridge',label:'Холодильник',group:'Кухня',w:600,d:650,h:1850,layer:'furniture',color:CHROME},
 {kind:'hood',label:'Вытяжка',group:'Кухня',w:600,d:450,h:400,z:1600,layer:'furniture',color:CHROME},
 {kind:'bath',label:'Ванна',group:'Санузел',w:1700,d:750,h:600,layer:'plumbing',color:WHITE},
 {kind:'shower',label:'Душевая кабина',group:'Санузел',w:900,d:900,h:2000,layer:'plumbing',color:WHITE},
 {kind:'toilet',label:'Унитаз',group:'Санузел',w:380,d:650,h:780,layer:'plumbing',color:WHITE},
 {kind:'basin',label:'Умывальник с тумбой',group:'Санузел',w:600,d:460,h:850,layer:'plumbing',color:WHITE},
 {kind:'washer',label:'Стиральная машина',group:'Санузел',w:600,d:550,h:850,layer:'plumbing',color:WHITE},
 {kind:'boilerw',label:'Бойлер',group:'Санузел',w:450,d:450,h:900,z:1200,layer:'plumbing',color:WHITE},
 {kind:'radiator',label:'Радиатор',group:'Инженерия',w:800,d:100,h:500,z:150,layer:'heating',color:WHITE},
 {kind:'boiler',label:'Котёл',group:'Инженерия',w:450,d:350,h:750,z:1200,layer:'heating',color:WHITE},
 {kind:'epanel',label:'Электрощит',group:'Инженерия',w:400,d:120,h:500,z:1500,layer:'electric',color:'#E9ECEF'},
 {kind:'box',label:'Короб / блок',group:'Инженерия',w:600,d:600,h:600,layer:'furniture',color:'#CED4DA'},
];
export const furnDef=(k:string)=>FURN.find(f=>f.kind===k)??FURN[FURN.length-1];
export const FURN_GROUPS=[...new Set(FURN.map(f=>f.group))];
/** Детали предмета под его фактические размеры. */
export function furnParts(kind:string,w:number,d:number,h:number,color?:string):Part[]{
  const c=color||furnDef(kind).color;const B=(x:number,y:number,z:number,ww:number,dd:number,hh:number,cc=c,glass=false):Part=>({x,y,z,w:ww,d:dd,h:hh,c:cc,glass});
  const legs=(lh:number,t=50,cc=DARK)=>[B(-w/2+t,-d/2+t,0,t,t,lh,cc),B(w/2-t,-d/2+t,0,t,t,lh,cc),B(-w/2+t,d/2-t,0,t,t,lh,cc),B(w/2-t,d/2-t,0,t,t,lh,cc)].map(p=>({...p,x:p.x,y:p.y}));
  switch(kind){
   case'sofa':{const ar=Math.min(200,w*.12);return[B(0,0,0,w,d,h*.5),B(0,d/2-d*.12,h*.5,w-2*ar,d*.24,h*.5),B(-w/2+ar/2,0,h*.5,ar,d,h*.2),B(w/2-ar/2,0,h*.5,ar,d,h*.2),B(0,-d*.08,h*.5,w-2*ar,d*.7,h*.08,'#A3AEC2')];}
   case'armchair':{const ar=Math.min(160,w*.18);return[B(0,0,0,w,d,h*.5),B(0,d/2-d*.12,h*.5,w-2*ar,d*.24,h*.5),B(-w/2+ar/2,0,h*.5,ar,d,h*.2),B(w/2-ar/2,0,h*.5,ar,d,h*.2)];}
   case'bed2':case'bed1':return[B(0,0,0,w,d,h*.28,WOOD),B(0,0,h*.28,w-40,d-40,h*.2,c),B(0,d/2-40,0,w,80,h,WOOD),...(kind==='bed2'?[B(-w/4,d/2-260,h*.48,w/2-120,300,100,WHITE),B(w/4,d/2-260,h*.48,w/2-120,300,100,WHITE)]:[B(0,d/2-260,h*.48,w-200,300,100,WHITE)])];
   case'wardrobe':return[B(0,0,0,w,d,h),B(-w/4,-d/2-5,h*.05,w/2-20,10,h*.9,'#ECE7DC'),B(w/4,-d/2-5,h*.05,w/2-20,10,h*.9,'#ECE7DC'),B(-30,-d/2-25,h*.45,20,30,200,CHROME),B(30,-d/2-25,h*.45,20,30,200,CHROME)];
   case'table':case'desk':return[B(0,0,h-40,w,d,40),...legs(h-40)];
   case'chair':return[B(0,0,h*.48,w,d,40),B(0,d/2-25,h*.52,w,30,h*.48),...legs(h*.48,35)];
   case'nightstand':case'tvstand':return[B(0,0,60,w,d,h-60),B(0,-d/2-5,h*.5,w*.9,10,h*.38,'#E2D3BF'),...legs(60,40)];
   case'shelf':{const n=5,out:Part[]=[B(-w/2+15,0,0,30,d,h),B(w/2-15,0,0,30,d,h),B(0,d/2-5,0,w,10,h)];for(let i=0;i<n;i++) out.push(B(0,0,i*(h-25)/(n-1),w,d,25));return out;}
   case'tv':return[B(0,0,0,w,d*.6,h),B(0,-d*.3-2,h*.04,w*.96,4,h*.92,'#1E2228',true)];
   case'kbase':case'stove':case'ksink':{const top=kind==='ksink'?[B(0,0,h-40,w,d,40,'#BFB6A8'),B(0,-30,h-35,w*.6,d*.6,36,CHROME)]:kind==='stove'?[B(0,0,h-40,w,d,40,DARK)]:[B(0,0,h-40,w,d,40,'#BFB6A8')];return[B(0,10,100,w,d-20,h-140,c),B(0,0,0,w-60,d-60,100,DARK),B(0,-d/2+5,110,w-10,10,h-160,kind==='stove'?DARK:'#ECE7DC'),...top];}
   case'kwall':return[B(0,0,0,w,d,h),B(0,-d/2-5,10,w-10,10,h-20,'#ECE7DC')];
   case'hood':return[B(0,0,0,w,d,h*.25),B(0,d/2-d*.3,h*.25,w*.35,d*.35,h*.75)];
   case'fridge':return[B(0,0,0,w,d,h),B(0,-d/2-5,h*.62,w-10,10,h*.37),B(0,-d/2-5,10,w-10,10,h*.6),B(w/2-60,-d/2-25,h*.4,20,30,350,DARK)];
   case'bath':return[B(0,0,0,w,d,h),B(0,0,h-1,w-120,d-120,4,'#DCEBFA',true)];
   case'shower':return[B(0,0,0,w,d,150),B(0,0,150,w,d,h-150,'#CFE6F5',true),B(w/2-60,d/2-60,h-400,40,40,400,CHROME)];
   case'toilet':return[B(0,d/2-90,0,w*.9,180,h,c),B(0,-d*.08,0,w*.85,d*.75,h*.5,c),B(0,-d*.08,h*.5,w*.9,d*.78,30,c)];
   case'basin':return[B(0,0,0,w,d,h-150),B(0,0,h-150,w,d,150,WHITE),B(0,d/2-40,h,60,60,200,CHROME)];
   case'washer':return[B(0,0,0,w,d,h),B(0,-d/2-5,h*.25,w*.6,10,w*.6,'#9FB3C8',true)];
   case'boilerw':return[B(0,0,0,w,d,h)];
   case'radiator':{const n=Math.max(3,Math.round(w/80));const out:Part[]=[];for(let i=0;i<n;i++) out.push(B(-w/2+w/n*(i+.5),0,0,w/n-14,d,h));return out;}
   case'boiler':return[B(0,0,0,w,d,h),B(0,-d/2-5,h*.1,w*.5,10,h*.15,DARK)];
   case'epanel':return[B(0,0,0,w,d,h),B(0,-d/2-5,h*.1,w*.85,10,h*.8,'#DEE2E6')];
  }
  return[B(0,0,0,w,d,h)];
}
export type RouteKind='power'|'light'|'low'|'water'|'sewer'|'heat';
export const ROUTES:{kind:RouteKind;label:string;color:string;layer:Layer;work:string}[]=[
 {kind:'power',label:'Кабель силовой',color:'#E8590C',layer:'electric',work:'Прокладка силового кабеля'},
 {kind:'light',label:'Кабель освещения',color:'#F59F00',layer:'electric',work:'Прокладка кабеля освещения'},
 {kind:'low',label:'Слаботочка (ТВ, интернет)',color:'#7048E8',layer:'electric',work:'Прокладка слаботочного кабеля'},
 {kind:'water',label:'Водопровод',color:'#1971C2',layer:'plumbing',work:'Монтаж водопровода'},
 {kind:'sewer',label:'Канализация',color:'#5C5F66',layer:'plumbing',work:'Монтаж канализации'},
 {kind:'heat',label:'Отопление',color:'#C92A2A',layer:'heating',work:'Монтаж труб отопления'},
];
export const routeDef=(k:string)=>ROUTES.find(r=>r.kind===k)??ROUTES[0];
export interface P3{x:number;y:number;z:number}
export const routeLength=(pts:P3[])=>pts.reduce((s,p,i)=>i?s+Math.hypot(p.x-pts[i-1].x,p.y-pts[i-1].y,p.z-pts[i-1].z):0,0);
/** Стандартная высота установки по типу точки, мм от пола. */
export const DEVICE_Z:Record<string,number>={socket:300,socket2:300,switch:900,switch2:900,lowv:300,jbox:2500,panel:1600,lamp:0,spot:0,riser:0};
export const DEVICE_WORK:Record<string,string>={socket:'Установка розетки',socket2:'Установка двойной розетки',switch:'Установка выключателя',switch2:'Установка двойного выключателя',lamp:'Монтаж светильника',spot:'Монтаж точечного светильника',lowv:'Установка слаботочной розетки',jbox:'Монтаж распаечной коробки',panel:'Монтаж электрощита'};
/** Трасса между двумя точками на стенах: подъём к линии под потолком, проход, спуск. */
export function autoRoute(a:P3,b:P3,ceiling:number,gap=150):P3[]{
  const zr=Math.max(Math.min(ceiling-gap,ceiling),Math.max(a.z,b.z));
  const pts:P3[]=[a];if(Math.abs(a.z-zr)>1) pts.push({x:a.x,y:a.y,z:zr});if(Math.abs(b.z-zr)>1) pts.push({x:b.x,y:b.y,z:zr});pts.push(b);
  return pts.filter((p,i)=>!i||Math.hypot(p.x-pts[i-1].x,p.y-pts[i-1].y,p.z-pts[i-1].z)>1);
}
