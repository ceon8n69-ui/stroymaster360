// Специальные калькуляторы: лестницы, кровля, фундамент, штробы и демонтаж, металлоконструкции, траншеи.
import {CalcDef,CALCS,RES,Prim,S,profileProps,MaterialLine} from './calcShared';
import {fmt} from './units';
const f=(v:number,d=2)=>fmt(v,d);const up=Math.ceil;const r2=(v:number)=>Math.round(v*100)/100;
const line=(a:[number,number],b:[number,number],w?:number):Prim=>({k:'line',a,b,w});
const rect=(x:number,y:number,w:number,h:number):Prim[]=>[line([x,y],[x+w,y]),line([x+w,y],[x+w,y+h]),line([x+w,y+h],[x,y+h]),line([x,y+h],[x,y])];
const txt=(p:[number,number],t:string,s=120):Prim=>({k:'text',p,t,s});
const STAIR_NOTE='Геометрический расчёт для предварительной оценки. Не подтверждает безопасность конструкции: проверьте по действующим ДБН и выполните конструктивный расчёт перед изготовлением.';
export interface StairGeom{n:number;h:number;g:number;treads:number;angle:number;blondel:number;run:number;stringer:number;headroom:number|null;footprintX:number;footprintY:number;turnsDeg?:number;inner?:number;outer?:number;walk?:number;warnings:string[];plan:Prim[];side:Prim[]}
export function stairGeometry(i:any):StairGeom|{error:string}{
  const H=i.H,B=i.B,type=i.type;const n=Math.max(2,Math.round(H/i.h0));const h=H/n;let g=i.g0;const warnings:string[]=[];
  if(!(H>0&&g>0)||(type!=='spiral'&&!(B>0))) return{error:'Проверьте размеры лестницы'};
  const plan:Prim[]=[],side:Prim[]=[];let treads=n-1,run=(n-1)*g,X=0,Y=0,head:number|null=null,walk:number|undefined,inner:number|undefined,outer:number|undefined,turns:number|undefined;
  const sign=i.dir==='ccw'?-1:1;
  if(type==='straight'){ X=run;Y=B;
    for(let k=0;k<=treads;k++) plan.push(line([k*g,0],[k*g,B]));plan.push(line([0,0],[run,0]),line([0,B],[run,B]),line([0,B/2],[run,B/2],0.5));
    const x=run-i.openL; if(i.openL>0){ if(x<=0) head=H-i.slab; else head=H-i.slab-h*(Math.floor(x/g)+1); }
  }else if(type==='L'||type==='winder'){
    const win=type==='winder';const rest=win?n-4:n-1;// обычная: площадка считается ступенью; забежная: 3 забега + верхний подъём
    if(rest<2) return{error:'Слишком мало подъёмов для поворота'};
    const t1=Math.ceil((win?rest:rest-1)/2),t2=(win?rest:rest-1)-t1;treads=win?t1+t2+3:t1+t2;
    run=(t1+t2)*g+(win?Math.PI/2*B/2:B);X=t1*g+B;Y=B+t2*g;
    for(let k=0;k<=t1;k++) plan.push(line([k*g,0],[k*g,B]));
    for(let k=0;k<=t2;k++) plan.push(line([t1*g,B+k*g],[t1*g+B,B+k*g]));
    plan.push(line([0,0],[t1*g+B,0]),line([0,B],[t1*g,B]),line([t1*g+B,0],[t1*g+B,B+t2*g]),line([t1*g,B],[t1*g,B+t2*g]));
    if(win){ walk=Math.PI/2*(B/2)/3; const c:[number,number]=[t1*g,B]; for(const a of[0,30,60,90]){const q=a*Math.PI/180;const L=a%90===0?B:B/Math.cos(Math.min(q,Math.PI/2-q));plan.push(line(c,[c[0]+L*Math.sin(q),c[1]-L*Math.cos(q)]));}
      if(walk<i.g0*0.8) warnings.push(`Проступь забежных ступеней по линии хода ${f(walk,0)} мм — меньше обычной. Увеличьте ширину марша или радиус.`); }
  }else if(type==='U'){
    const t=n-2;if(t<2) return{error:'Слишком мало подъёмов для поворота'};const gap=i.gap??100,t1=Math.ceil(t/2),t2=t-t1;treads=t;run=t*g+B*2;X=Math.max(t1,t2)*g+B;Y=2*B+gap;
    for(let k=0;k<=t1;k++) plan.push(line([k*g,0],[k*g,B]));for(let k=0;k<=t2;k++) plan.push(line([k*g,B+gap],[k*g,2*B+gap]));
    plan.push(...rect(0,0,X,Y),line([t1*g,0],[t1*g,B]),line([0,B],[Math.max(t1,t2)*g,B]),line([0,B+gap],[Math.max(t1,t2)*g,B+gap]));
  }else if(type==='spiral'){
    const D=i.D,d=i.col,R=D/2,r=d/2;if(!(D>0&&d>0&&r<R)) return{error:'Диаметр лестницы должен быть больше диаметра опоры'};
    const wr=r+(R-r)*2/3;const a=g/wr;const total=a*(n-1);treads=n-1;walk=g;outer=a*R;inner=a*r;turns=total*180/Math.PI;X=D;Y=D;run=total*wr;
    plan.push({k:'circle',c:[R,R],r:R},{k:'circle',c:[R,R],r});
    for(let k=0;k<n;k++){const q=sign*k*a;plan.push(line([R+r*Math.cos(q),R+r*Math.sin(q)],[R+R*Math.cos(q),R+R*Math.sin(q)]));}
    const pitch=h*(2*Math.PI/a);head=pitch-i.slab;
    if(R-r<600) warnings.push(`Ширина ступени ${f(R-r,0)} мм — узкий проход.`);if(inner>0&&inner<80) warnings.push(`Проступь у опоры ${f(inner,0)} мм — очень мала.`);
    const hRun=run;side.push(line([0,0],[hRun,0]));for(let k=0;k<n;k++){const y=k*h;side.push(line([k*g,y],[k*g,y+h]),line([k*g,y+h],[(k+1)*g,y+h]));}
    side.push(line([0,H+2000],[hRun,H+2000],0.5));
  }else return{error:'Неизвестный тип лестницы'};
  if(type!=='spiral'){ // вид сбоку развёрнут по линии хода
    let x=0;for(let k=0;k<n;k++){side.push(line([x,k*h],[x,(k+1)*h]));if(k<n-1){side.push(line([x,(k+1)*h],[x+run/(n-1),(k+1)*h]));x+=run/(n-1);}}
    side.push(line([0,0],[run,0]),line([run,0],[run,H]));
  }
  side.push(txt([0,-260],`H=${f(H,0)}  h=${f(h,1)}  n=${n}`));
  plan.push(txt([0,-260],`${f(X,0)} × ${f(Y,0)} мм`));
  const angle=type==='spiral'?Math.atan(h/g)*180/Math.PI:Math.atan(h/g)*180/Math.PI;const blondel=2*h+g;
  if(h<150||h>200) warnings.push(`Высота подъёма ${f(h,0)} мм вне диапазона 150–200 мм.`);
  if(g<250) warnings.push(`Проступь ${f(g,0)} мм меньше 250 мм.`);
  if(blondel<600||blondel>660) warnings.push(`Шаг 2h + g = ${f(blondel,0)} мм вне диапазона 600–660 мм.`);
  if(angle>45) warnings.push(`Угол подъёма ${f(angle,1)}° больше 45°.`);
  if(head!==null&&head<2000) warnings.push(`Высота прохода ${f(head,0)} мм меньше 2000 мм — увеличьте проём.`);
  if(i.openL>0&&type==='straight'&&i.openL>run) warnings.push('Проём длиннее марша.');
  return{n,h,g,treads,angle,blondel,run,stringer:Math.hypot(run,H),headroom:head,footprintX:X,footprintY:Y,turnsDeg:turns,inner,outer,walk,warnings,plan,side};
}
const STAIR_OPTS=[{value:'straight',label:'Прямая'},{value:'L',label:'Г-образная'},{value:'U',label:'П-образная'},{value:'spiral',label:'Винтовая'},{value:'winder',label:'С забежными ступенями'}];
export const SPECIAL:CalcDef[]=[
{id:'stairs',group:'Конструкции',title:'Лестница',
 inputs:[{key:'type',label:'Вид',def:'straight',options:STAIR_OPTS},{key:'H',label:'Высота между этажами',unit:'мм',def:2800},{key:'B',label:'Ширина марша',unit:'мм',def:900,when:i=>i.type!=='spiral'},
  {key:'h0',label:'Желаемая высота ступени',unit:'мм',def:175},{key:'g0',label:'Глубина проступи',unit:'мм',def:280},{key:'openL',label:'Длина проёма',unit:'мм',def:3000,zeroOk:true,when:i=>i.type==='straight'},{key:'slab',label:'Толщина перекрытия',unit:'мм',def:250,zeroOk:true},
  {key:'gap',label:'Зазор между маршами',unit:'мм',def:100,zeroOk:true,when:i=>i.type==='U'},{key:'D',label:'Диаметр лестницы',unit:'мм',def:1800,when:i=>i.type==='spiral'},{key:'col',label:'Диаметр центральной опоры',unit:'мм',def:100,when:i=>i.type==='spiral'},
  {key:'dir',label:'Направление подъёма',def:'cw',options:[{value:'cw',label:'По часовой'},{value:'ccw',label:'Против часовой'}],when:i=>i.type==='spiral'},{key:'head',label:'Минимальная высота прохода',unit:'мм',def:2000}],
 norms:[{key:'tt',label:'Толщина проступи',unit:'мм',def:40},{key:'overhang',label:'Свес проступи',unit:'мм',def:20,}],
 note:STAIR_NOTE,
 compute(i,n){const G=stairGeometry({...i,B:i.type==='spiral'?(i.D-i.col)/2:i.B});if('error' in G) return{steps:[],materials:[],warnings:[G.error]};
  const B=i.type==='spiral'?(i.D-i.col)/2:i.B;const warnings=[...G.warnings];if(G.headroom!==null&&G.headroom<i.head&&i.head!==2000) warnings.push(`Высота прохода ${f(G.headroom,0)} мм меньше заданной ${f(i.head,0)} мм.`);
  warnings.push(STAIR_NOTE);
  const steps=[S('Количество подъёмов','H / h, округлено',G.n,'шт',0),S('Высота подъёма',`${f(i.H,0)} / ${G.n}`,G.h,'мм',1),S('Проступей','по типу лестницы',G.treads,'шт',0),S('Проступь по линии хода','задана',G.walk??G.g,'мм',0),S('Угол подъёма','atan(h / g)',G.angle,'°',1),S('Шаг 2h + g','2 × h + g',G.blondel,'мм',0),S('Развёрнутая длина хода','по линии хода',G.run,'мм',0),S('Длина тетивы','√(ход² + H²)',G.stringer,'мм',0),S('Габарит X','по плану',G.footprintX,'мм',0),S('Габарит Y','по плану',G.footprintY,'мм',0)];
  if(G.headroom!==null) steps.push(S('Высота прохода','по проёму',G.headroom,'мм',0));
  if(G.turnsDeg!==undefined){steps.push(S('Угол поворота','(n−1) × α',G.turnsDeg,'°',0),S('Проступь у опоры','α × r',G.inner!,'мм',0),S('Проступь снаружи','α × R',G.outer!,'мм',0));}
  const tl=B+0; const materials:MaterialLine[]=[{name:'Проступи',qty:G.treads,unit:'шт',note:`${f(tl,0)} × ${f(G.g+n.overhang,0)} × ${n.tt} мм`},{name:'Подступенки',qty:G.n,unit:'шт',note:`${f(tl,0)} × ${f(G.h-n.tt,0)} мм`}];
  if(i.type==='spiral') materials.push({name:'Центральная опора',qty:r2((i.H+1000)/1000),unit:'м',note:`⌀${i.col} мм`});else materials.push({name:'Тетива / косоур',qty:r2(2*G.stringer/1000),unit:'м',note:'2 шт по длине хода'});
  materials.push({name:'Ограждение (пог. м)',qty:r2(G.stringer/1000),unit:'м'});
  return{steps,materials,warnings,figures:[{title:'Вид сверху',prims:G.plan},{title:'Вид сбоку (развёрнуто)',prims:G.side}]};}},
{id:'roof',group:'Конструкции',title:'Кровля',
 inputs:[{key:'type',label:'Форма',def:'gable',options:[{value:'shed',label:'Односкатная'},{value:'gable',label:'Двускатная'},{value:'hip',label:'Вальмовая'},{value:'mansard',label:'Мансардная'},{value:'complex',label:'Сложная многоскатная'}]},
  {key:'L',label:'Длина здания',unit:'м',def:10,when:i=>i.type!=='complex'},{key:'W',label:'Ширина здания',unit:'м',def:8,when:i=>i.type!=='complex'},{key:'o',label:'Свес карниза',unit:'м',def:0.5,zeroOk:true,when:i=>i.type!=='complex'},{key:'og',label:'Свес фронтона',unit:'м',def:0.3,zeroOk:true,when:i=>i.type==='gable'||i.type==='shed'||i.type==='mansard'},
  {key:'a',label:'Угол ската',unit:'°',def:30},{key:'r1',label:'Заложение нижнего ската',unit:'м',def:1.5,when:i=>i.type==='mansard'},{key:'a2',label:'Угол верхнего ската',unit:'°',def:20,when:i=>i.type==='mansard'},
  {key:'plan',label:'Площадь кровли в плане',unit:'м²',def:120,when:i=>i.type==='complex'},{key:'ridge',label:'Длина конька',unit:'м',def:12,zeroOk:true,when:i=>i.type==='complex'},{key:'valley',label:'Длина ендов',unit:'м',def:6,zeroOk:true,when:i=>i.type==='complex'},{key:'hips',label:'Длина рёбер',unit:'м',def:10,zeroOk:true,when:i=>i.type==='complex'},{key:'eave',label:'Длина карнизов',unit:'м',def:44,zeroOk:true,when:i=>i.type==='complex'},
  {key:'ins',label:'Толщина утеплителя',unit:'мм',def:150,zeroOk:true},RES],
 norms:[{key:'sheet',label:'Полезная площадь листа',unit:'м²',def:3.3},{key:'trim',label:'Полезная длина доборного элемента',unit:'м',def:1.9},{key:'rstep',label:'Шаг стропил',unit:'м',def:0.6,when:i=>i.type!=='complex'}],
 compute(i,n){const c=(d:number)=>Math.cos(d*Math.PI/180);if(i.a>=85) return{steps:[],materials:[],warnings:['Угол ската должен быть меньше 85°']};
  const res=i.reserve;let area=0,ridge=0,hips=0,valley=0,eave=0,gable=0,slope=0,rise=0,rafters=0;const steps:any[]=[];
  if(i.type==='complex'){area=i.plan/c(i.a);ridge=i.ridge;hips=i.hips;valley=i.valley;eave=i.eave;steps.push(S('Площадь кровли','Площадь в плане / cos(угла)',area,'м²',2));}
  else{const Lo=i.L+2*(i.og||0);const Wo=i.W+2*i.o;
   if(i.type==='shed'){slope=(i.W+2*i.o)/c(i.a);area=slope*Lo;rise=i.W*Math.tan(i.a*Math.PI/180);eave=2*Lo;gable=2*slope;rafters=up(Lo/n.rstep-1e-9)+1;steps.push(S('Длина ската','(Ш + 2×свес) / cos(угла)',slope,'м'),S('Площадь','Скат × (Д + 2×свес)',area,'м²',2),S('Перепад высот','Ш × tg(угла)',rise,'м'));}
   if(i.type==='gable'){slope=(i.W/2+i.o)/c(i.a);area=2*slope*Lo;rise=i.W/2*Math.tan(i.a*Math.PI/180);ridge=Lo;eave=2*Lo;gable=4*slope;rafters=2*(up(Lo/n.rstep-1e-9)+1);steps.push(S('Длина ската','(Ш/2 + свес) / cos(угла)',slope,'м'),S('Площадь','2 × Скат × (Д + 2×свес)',area,'м²',2),S('Высота конька','Ш/2 × tg(угла)',rise,'м'),S('Конёк','Д + 2×свес',ridge,'м',2));}
   if(i.type==='hip'){const L=i.L+2*i.o;if(L<Wo) return{steps:[],materials:[],warnings:['Для вальмовой кровли длина должна быть не меньше ширины']};slope=(Wo/2)/c(i.a);area=L*Wo/c(i.a);rise=Wo/2*Math.tan(i.a*Math.PI/180);ridge=L-Wo;hips=4*Math.sqrt(2*(Wo/2)**2+rise**2);eave=2*(L+Wo);rafters=2*(up(L/n.rstep-1e-9)+1);steps.push(S('Длина ската','(Ш/2) / cos(угла)',slope,'м'),S('Площадь','Площадь в плане / cos(угла)',area,'м²',2),S('Конёк','Д − Ш',ridge,'м',2),S('Рёбра','4 × √(2×(Ш/2)² + h²)',hips,'м',2));}
   if(i.type==='mansard'){if(i.a2>=85) return{steps:[],materials:[],warnings:['Угол ската должен быть меньше 85°']};const half=Wo/2;if(i.r1>=half) return{steps:[],materials:[],warnings:['Заложение нижнего ската больше половины ширины']};const s1=i.r1/c(i.a),s2=(half-i.r1)/c(i.a2);slope=s1+s2;area=2*Lo*(s1+s2);rise=i.r1*Math.tan(i.a*Math.PI/180)+(half-i.r1)*Math.tan(i.a2*Math.PI/180);ridge=Lo;eave=2*Lo;gable=4*(s1+s2);rafters=2*(up(Lo/n.rstep-1e-9)+1);steps.push(S('Нижний скат','Заложение / cos(α₁)',s1,'м'),S('Верхний скат','(Ш/2 − заложение) / cos(α₂)',s2,'м'),S('Площадь','2 × Д × (s₁ + s₂)',area,'м²',2),S('Высота кровли','r₁×tg α₁ + r₂×tg α₂',rise,'м'));}
  }
  const R=(q:number)=>q*(1+res/100);const tr=(q:number)=>up(R(q)/n.trim-1e-9);const m:MaterialLine[]=[{name:'Кровельное покрытие',qty:r2(R(area)),unit:'м²',note:`${up(R(area)/n.sheet-1e-9)} листов`},{name:'Подкровельная мембрана',qty:r2(R(area)),unit:'м²'}];
  if(i.ins>0) m.push({name:`Утеплитель ${i.ins} мм`,qty:r2(R(area)),unit:'м²',note:`${f(R(area)*i.ins/1000,2)} м³`});
  if(ridge>0) m.push({name:'Коньковый элемент',qty:tr(ridge),unit:'шт',note:`${f(ridge)} м`});if(hips>0) m.push({name:'Элемент рёбер',qty:tr(hips),unit:'шт',note:`${f(hips)} м`});if(valley>0) m.push({name:'Ендова',qty:tr(valley),unit:'шт',note:`${f(valley)} м`});if(eave>0) m.push({name:'Карнизная планка',qty:tr(eave),unit:'шт',note:`${f(eave)} м`});if(gable>0) m.push({name:'Торцевая планка',qty:tr(gable),unit:'шт',note:`${f(gable)} м`});
  if(rafters>0) m.push({name:'Стропила',qty:rafters,unit:'шт',note:`длина ${f(slope)} м`});
  return{steps,materials:m,warnings:['Расчёт площадей и количества. Сечение стропил и нагрузки не рассчитываются.']};}},
{id:'foundation',group:'Конструкции',title:'Фундамент',
 inputs:[{key:'type',label:'Тип',def:'strip',options:[{value:'strip',label:'Лента'},{value:'slab',label:'Плита'},{value:'piers',label:'Столбы'}]},
  {key:'L',label:'Длина здания (наружн.)',unit:'м',def:10,when:i=>i.type!=='piers'},{key:'W',label:'Ширина здания (наружн.)',unit:'м',def:8,when:i=>i.type!=='piers'},{key:'inner',label:'Длина внутренних лент',unit:'м',def:8,zeroOk:true,when:i=>i.type==='strip'},{key:'b',label:'Ширина ленты',unit:'м',def:0.4,when:i=>i.type==='strip'},{key:'h',label:'Высота / толщина',unit:'м',def:1},
  {key:'cnt',label:'Количество столбов',unit:'шт',def:12,when:i=>i.type==='piers'},{key:'d',label:'Диаметр столба',unit:'м',def:0.3,when:i=>i.type==='piers'},
  {key:'rows',label:'Продольных стержней в ленте',unit:'шт',def:6,when:i=>i.type==='strip'},{key:'ds',label:'Диаметр продольной арматуры',unit:'мм',def:12},{key:'rstep',label:'Шаг сетки плиты / хомутов',unit:'мм',def:200},{key:'cover',label:'Защитный слой',unit:'мм',def:50},RES],
 norms:[{key:'lap',label:'Нахлёст',unit:'%',def:5},{key:'rho',label:'Плотность стали',unit:'кг/м³',def:7850},{key:'dst',label:'Диаметр хомутов',unit:'мм',def:8}],
 note:'Геометрический объём и предварительная ведомость. Несущая способность, грунты и армирование здесь не рассчитываются — нужен инженерный расчёт и нормативная проверка.',
 compute(i,n){const warn=['Несущая способность, грунты и армирование не рассчитываются. Требуется инженерный расчёт и нормативная проверка.'];const kgm=(d:number)=>Math.PI*(d/1000)**2/4*n.rho;const R=(q:number)=>q*(1+i.reserve/100);let V=0,form=0,rebar=0,stir=0;const steps:any[]=[];
  if(i.type==='strip'){if(2*i.b>=Math.min(i.L,i.W)) return{steps:[],materials:[],warnings:['Ширина ленты слишком большая для здания']};const center=2*(i.L+i.W)-4*i.b+i.inner;V=center*i.b*i.h;const outer=2*(i.L+i.W),innerP=2*(i.L+i.W)-8*i.b;form=(outer+innerP+2*i.inner)*i.h;rebar=center*i.rows*(1+n.lap/100);const sl=2*(i.b+i.h-4*i.cover/1000)+0.2;const sc=up(center*1000/i.rstep-1e-9)+1;stir=sc*sl;steps.push(S('Длина ленты по оси','2×(Д+Ш) − 4×b + внутр.',center,'м',2),S('Объём бетона','Длина × b × h',V,'м³'),S('Площадь опалубки','(нар.P + вн.P + 2×внутр.) × h',form,'м²',2),S('Продольная арматура','Длина × стержней × нахлёст',rebar,'м',1),S('Хомуты',`${sc} шт × ${f(sl)} м`,stir,'м',1));}
  if(i.type==='slab'){V=i.L*i.W*i.h;form=2*(i.L+i.W)*i.h;const nx=up(i.W*1000/i.rstep-1e-9)+1,ny=up(i.L*1000/i.rstep-1e-9)+1;rebar=(nx*i.L+ny*i.W)*2*(1+n.lap/100);steps.push(S('Объём бетона','Д × Ш × Т',V,'м³'),S('Площадь опалубки','Периметр × Т',form,'м²',2),S('Арматура, 2 сетки','(n₁×Д + n₂×Ш) × 2 × нахлёст',rebar,'м',1));}
  if(i.type==='piers'){V=i.cnt*Math.PI*i.d**2/4*i.h;form=i.cnt*Math.PI*i.d*i.h;rebar=i.cnt*4*i.h*(1+n.lap/100);steps.push(S('Объём бетона','n × π×d²/4 × h',V,'м³'),S('Площадь опалубки','n × π×d × h',form,'м²',2),S('Арматура (4 стержня)','n × 4 × h × нахлёст',rebar,'м',1));}
  const m:MaterialLine[]=[{name:'Бетон',qty:r2(R(V)),unit:'м³'},{name:`Арматура ⌀${i.ds}`,qty:r2(R(rebar)),unit:'м',note:`${f(R(rebar)*kgm(i.ds),1)} кг`},{name:'Опалубка',qty:r2(form),unit:'м²'}];if(stir>0) m.push({name:`Арматура ⌀${n.dst} (хомуты)`,qty:r2(R(stir)),unit:'м',note:`${f(R(stir)*kgm(n.dst),1)} кг`});
  return{steps,materials:m,warnings:warn};}},
{id:'chase',group:'Конструкции',title:'Штробы и демонтаж',
 inputs:[{key:'mode',label:'Операция',def:'chase',options:[{value:'chase',label:'Штроба'},{value:'demo',label:'Демонтаж слоя'}]},{key:'len',label:'Длина штробы',unit:'м',def:20,when:i=>i.mode==='chase'},{key:'wd',label:'Ширина',unit:'мм',def:30,when:i=>i.mode==='chase'},{key:'dp',label:'Глубина',unit:'мм',def:30,when:i=>i.mode==='chase'},
  {key:'area',label:'Площадь демонтажа',unit:'м²',def:20,when:i=>i.mode==='demo'},{key:'th',label:'Толщина слоя',unit:'мм',def:20,when:i=>i.mode==='demo'},
  {key:'base',label:'Тип основания',def:'brick',options:[{value:'concrete',label:'Бетон'},{value:'brick',label:'Кирпич'},{value:'plaster',label:'Штукатурка'},{value:'aerated',label:'Газоблок'}]},{key:'price',label:'Ваша цена за м / м²',unit:'₴',def:0,zeroOk:true}],
 norms:[{key:'k_concrete',label:'Коэффициент цены: бетон',unit:'',def:1},{key:'k_brick',label:'Коэффициент цены: кирпич',unit:'',def:1},{key:'k_plaster',label:'Коэффициент цены: штукатурка',unit:'',def:1},{key:'k_aerated',label:'Коэффициент цены: газоблок',unit:'',def:1},{key:'d_concrete',label:'Плотность: бетон',unit:'кг/м³',def:2400},{key:'d_brick',label:'Плотность: кирпич',unit:'кг/м³',def:1800},{key:'d_plaster',label:'Плотность: штукатурка',unit:'кг/м³',def:1700},{key:'d_aerated',label:'Плотность: газоблок',unit:'кг/м³',def:500},{key:'bag',label:'Мешок мусора',unit:'кг',def:30}],
 note:'Коэффициенты цены по основанию стоят на 1 — задайте свои: разница между бетоном и кирпичом зависит от ваших расценок.',
 compute(i,n){const V=i.mode==='chase'?i.len*i.wd*i.dp/1e6:i.area*i.th/1000,q=i.mode==='chase'?i.len:i.area;const rho=n['d_'+i.base],k=n['k_'+i.base],kg=V*rho,cost=q*i.price*k;
  return{warnings:[],cost,steps:[S('Объём удаляемого материала',i.mode==='chase'?'Д × Ш × Г':'Площадь × Толщина',V,'м³',4),S('Масса мусора','Объём × плотность',kg,'кг',1),S('Мешков',`${f(kg,1)} / ${n.bag}`,up(kg/n.bag-1e-9),'шт',0),S('Стоимость',`${f(q)} × ${f(i.price)} ₴ × k ${k}`,cost,'₴',2)],materials:[{name:'Строительный мусор',qty:r2(kg),unit:'кг',note:`${up(kg/n.bag-1e-9)} меш.`}]};}},
{id:'trench',group:'Конструкции',title:'Траншея',
 inputs:[{key:'l',label:'Длина',unit:'м',def:20},{key:'w',label:'Ширина',unit:'м',def:0.5},{key:'d',label:'Глубина',unit:'м',def:0.8},{key:'k',label:'Коэффициент разрыхления',def:1.2}],norms:[],
 compute(i){const V=i.l*i.w*i.d;return{warnings:[],steps:[S('Объём траншеи','Д × Ш × Г',V,'м³'),S('Объём вывоза','Объём × коэффициент разрыхления',V*i.k,'м³')],materials:[{name:'Грунт к вывозу',qty:r2(V*i.k),unit:'м³'}]};}},
{id:'metal',group:'Конструкции',title:'Сварка и металлоконструкции',
 inputs:[{key:'parts',label:'Ведомость деталей',def:'',rows:[{key:'name',label:'Деталь',def:'Стойка'},{key:'type',label:'Профиль',def:'rect',options:[{value:'rect',label:'Профильная труба'},{value:'round',label:'Круглая труба'},{value:'angle',label:'Уголок'},{value:'sheet',label:'Лист'}]},{key:'a',label:'A, мм',def:40},{key:'b',label:'B, мм',def:40},{key:'t',label:'Стенка, мм',def:2},{key:'l',label:'Длина, м',def:3},{key:'q',label:'Кол-во',def:4},{key:'welds',label:'Швов на деталь',def:2}]},
  {key:'pricekg',label:'Цена изготовления за кг',unit:'₴',def:0,zeroOk:true},{key:'paint',label:'Слоёв краски',unit:'шт',def:2,zeroOk:true},RES],
 norms:[{key:'rho',label:'Плотность стали',unit:'кг/м³',def:7850},{key:'elect',label:'Электроды на 1 м шва',unit:'кг',def:0.1},{key:'prate',label:'Расход краски на 1 м² за слой',unit:'л',def:0.12}],
 compute(i,n){const rows=i.parts||[];if(!rows.length) return{steps:[],materials:[],warnings:['Добавьте хотя бы одну деталь']};let L=0,kg=0,A=0,W=0;const m:MaterialLine[]=[];
  for(const p of rows){const pr=profileProps(p.type,+p.a,+p.b,+p.t);if(!pr||!(+p.l>0)||!(+p.q>0)) return{steps:[],materials:[],warnings:[`Проверьте размеры детали «${p.name}»`]};const len=+p.l*+p.q,mass=len*pr.area/1e6*n.rho;L+=len;kg+=mass;A+=len*pr.perim/1000;W+=+p.q*(+p.welds||0)*pr.perim/1000;m.push({name:`${p.name} ${p.a}×${p.b}×${p.t}`,qty:r2(len*(1+i.reserve/100)),unit:'м',note:`${p.q} шт по ${p.l} м, ${f(mass,1)} кг`});}
  const cost=kg*i.pricekg;m.push({name:'Электроды',qty:r2(W*n.elect),unit:'кг'});if(i.paint>0) m.push({name:'Краска по металлу',qty:r2(A*i.paint*n.prate*(1+i.reserve/100)),unit:'л'});
  return{cost,warnings:[],steps:[S('Общая длина профиля','Σ длина × кол-во',L,'м',2),S('Масса металла','Σ длина × сечение × плотность',kg,'кг',1),S('Площадь окраски','Σ длина × периметр',A,'м²',2),S('Длина сварных швов','Σ кол-во × швов × периметр',W,'м',2),S('Стоимость изготовления',`${f(kg,1)} кг × ${f(i.pricekg)} ₴`,cost,'₴',2)],materials:m};}},
];
export const ALL_CALCS:CalcDef[]=[...CALCS,...SPECIAL];
export const calcById=(id:string)=>ALL_CALCS.find(c=>c.id===id);
