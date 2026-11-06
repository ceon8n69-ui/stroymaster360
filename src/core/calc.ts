// Расчётное ядро калькуляторов. Каждая цифра результата сопровождается формулой.
// Нормы — стартовые типовые значения, все редактируются пользователем; цен в ядре нет.
import {fmt} from './units';
export interface InputDef{key:string;label:string;unit?:string;def:number|string;min?:number;max?:number;options?:{value:string;label:string}[];when?:(i:Inputs)=>boolean;zeroOk?:boolean;metric?:string;rows?:RowCol[]}
export interface RowCol{key:string;label:string;def:number|string;options?:{value:string;label:string}[];unit?:string}
export interface NormDef{key:string;label:string;unit:string;def:number;when?:(i:Inputs)=>boolean}
export type Inputs=Record<string,any>;export type Norms=Record<string,number>;
export interface Step{label:string;formula:string;value:number;unit:string;d?:number}
export interface MaterialLine{name:string;qty:number;unit:string;note?:string}
export type Prim={k:'line';a:[number,number];b:[number,number];w?:number}|{k:'circle';c:[number,number];r:number}|{k:'text';p:[number,number];t:string;s?:number};
export interface Figure{title:string;prims:Prim[]}
export interface CalcResult{steps:Step[];materials:MaterialLine[];warnings:string[];figures?:Figure[];cost?:number}
export interface CalcDef{id:string;group:string;title:string;inputs:InputDef[];norms:NormDef[];compute:(i:Inputs,n:Norms)=>CalcResult;note?:string}
export const RES:InputDef={key:'reserve',label:'Запас материалов',unit:'%',def:10,zeroOk:true};
const w=(q:number,r:number)=>q*(1+r/100);
const up=Math.ceil;const round2=(v:number)=>Math.round(v*100)/100;
function pack(name:string,kg:number,bag:number,unit='кг',packName='уп.'):MaterialLine{
  return{name,qty:round2(kg),unit,note:bag>0?`${up(round2(kg)/bag-1e-9)} ${packName} по ${fmt(bag)} ${unit}`:undefined};
}
export const S=(label:string,formula:string,value:number,unit:string,d=3):Step=>({label,formula,value,unit,d});
const f=(v:number,d=3)=>fmt(v,d);
export const CALCS:CalcDef[]=[
{id:'concrete',group:'Материалы',title:'Бетон',
 inputs:[{key:'l',label:'Длина',unit:'м',def:5},{key:'w',label:'Ширина',unit:'м',def:4},{key:'h',label:'Толщина',unit:'см',def:15},RES],
 norms:[{key:'cement',label:'Цемент на 1 м³',unit:'кг',def:300},{key:'sand',label:'Песок на 1 м³',unit:'м³',def:0.5},{key:'gravel',label:'Щебень на 1 м³',unit:'м³',def:0.8},{key:'water',label:'Вода на 1 м³',unit:'л',def:180},{key:'bag',label:'Мешок цемента',unit:'кг',def:25}],
 compute(i,n){const V=i.l*i.w*i.h/100,Vr=w(V,i.reserve);return{warnings:[],steps:[S('Объём','Д × Ш × Т',V,'м³'),S('С запасом',`${f(V)} × (1 + ${i.reserve}%)`,Vr,'м³')],
  materials:[{name:'Бетон',qty:round2(Vr),unit:'м³'},pack('Цемент',Vr*n.cement,n.bag,'кг','меш.'),{name:'Песок',qty:round2(Vr*n.sand),unit:'м³'},{name:'Щебень',qty:round2(Vr*n.gravel),unit:'м³'},{name:'Вода',qty:round2(Vr*n.water),unit:'л'}]};}},
{id:'screed',group:'Материалы',title:'Стяжка',
 inputs:[{key:'area',label:'Площадь',unit:'м²',def:25,metric:'floorArea'},{key:'t',label:'Толщина',unit:'см',def:6},{key:'mix',label:'Состав смеси',def:'recipe',options:[{value:'recipe',label:'Цемент + песок'},{value:'dry',label:'Готовая сухая смесь'}]},RES],
 norms:[{key:'cement',label:'Цемент на 1 м³ раствора',unit:'кг',def:400,when:i=>i.mix==='recipe'},{key:'sand',label:'Песок на 1 м³ раствора',unit:'м³',def:1.15,when:i=>i.mix==='recipe'},{key:'cbag',label:'Мешок цемента',unit:'кг',def:25,when:i=>i.mix==='recipe'},
  {key:'dry',label:'Расход смеси на 1 м² при слое 10 мм',unit:'кг',def:20,when:i=>i.mix==='dry'},{key:'dbag',label:'Мешок смеси',unit:'кг',def:25,when:i=>i.mix==='dry'}],
 compute(i,n){const V=i.area*i.t/100,Vr=w(V,i.reserve);const steps=[S('Объём','Площадь × Толщина',V,'м³'),S('С запасом',`${f(V)} × (1 + ${i.reserve}%)`,Vr,'м³')];
  if(i.mix==='dry'){const kg=w(i.area*i.t*n.dry,i.reserve);steps.push(S('Сухая смесь',`${f(i.area)} м² × ${i.t*10} мм / 10 × ${n.dry} кг × запас`,kg,'кг',1));return{steps,warnings:[],materials:[pack('Сухая смесь для стяжки',kg,n.dbag,'кг','меш.')]};}
  return{steps,warnings:[],materials:[{name:'Раствор',qty:round2(Vr),unit:'м³'},pack('Цемент',Vr*n.cement,n.cbag,'кг','меш.'),{name:'Песок',qty:round2(Vr*n.sand),unit:'м³'}]};}},
{id:'mortar',group:'Материалы',title:'Цементно-песчаный раствор',
 inputs:[{key:'v',label:'Нужный объём раствора',unit:'м³',def:1},{key:'ratio',label:'Песка на 1 часть цемента',unit:'ч.',def:3},RES],
 norms:[{key:'dry',label:'Коэффициент на сухой объём',unit:'',def:1.3},{key:'rho',label:'Насыпная плотность цемента',unit:'кг/м³',def:1300},{key:'bag',label:'Мешок цемента',unit:'кг',def:25}],
 compute(i,n){const Vd=w(i.v,i.reserve)*n.dry,c=Vd/(1+i.ratio),s=Vd-c;return{warnings:[],steps:[S('Сухой объём',`${f(i.v)} × запас × ${n.dry}`,Vd,'м³'),S('Цемент по объёму',`${f(Vd)} / (1 + ${i.ratio})`,c,'м³'),S('Песок по объёму',`${f(Vd)} − ${f(c)}`,s,'м³')],
  materials:[pack('Цемент',c*n.rho,n.bag,'кг','меш.'),{name:'Песок',qty:round2(s),unit:'м³'}]};}},
{id:'plaster',group:'Материалы',title:'Штукатурка',
 inputs:[{key:'area',label:'Площадь',unit:'м²',def:40,metric:'wallNet'},{key:'t',label:'Средняя толщина слоя',unit:'мм',def:15},RES],
 norms:[{key:'rate',label:'Расход на 1 м² при слое 1 мм',unit:'кг',def:0.9},{key:'bag',label:'Мешок',unit:'кг',def:30}],
 compute(i,n){const kg=i.area*i.t*n.rate,r=w(kg,i.reserve);return{warnings:[],steps:[S('Расход','Площадь × Толщина × Норма',kg,'кг',1),S('С запасом',`${f(kg,1)} × (1 + ${i.reserve}%)`,r,'кг',1),S('Объём слоя','Площадь × Толщина / 1000',i.area*i.t/1000,'м³')],materials:[pack('Штукатурная смесь',r,n.bag,'кг','меш.')]};}},
{id:'putty',group:'Материалы',title:'Шпаклёвка',
 inputs:[{key:'area',label:'Площадь',unit:'м²',def:40,metric:'wallNet'},{key:'t',label:'Суммарная толщина',unit:'мм',def:2},RES],
 norms:[{key:'rate',label:'Расход на 1 м² при слое 1 мм',unit:'кг',def:1.1},{key:'bag',label:'Мешок',unit:'кг',def:25}],
 compute(i,n){const r=w(i.area*i.t*n.rate,i.reserve);return{warnings:[],steps:[S('Расход','Площадь × Толщина × Норма × запас',r,'кг',1)],materials:[pack('Шпаклёвка',r,n.bag,'кг','меш.')]};}},
{id:'paint',group:'Материалы',title:'Краска',
 inputs:[{key:'area',label:'Площадь',unit:'м²',def:40,metric:'wallNet'},{key:'layers',label:'Количество слоёв',unit:'шт',def:2},RES],
 norms:[{key:'rate',label:'Расход на 1 м² за слой',unit:'л',def:0.12},{key:'can',label:'Ведро',unit:'л',def:10}],
 compute(i,n){const r=w(i.area*i.layers*n.rate,i.reserve);return{warnings:[],steps:[S('Расход','Площадь × Слои × Норма × запас',r,'л',2)],materials:[pack('Краска',r,n.can,'л','вед.')]};}},
{id:'tile',group:'Материалы',title:'Плитка',
 inputs:[{key:'area',label:'Площадь',unit:'м²',def:12,metric:'floorArea'},{key:'a',label:'Длина плитки',unit:'мм',def:600},{key:'b',label:'Ширина плитки',unit:'мм',def:300},{key:'j',label:'Шов',unit:'мм',def:2,zeroOk:true},{key:'gt',label:'Толщина плитки',unit:'мм',def:9},RES],
 norms:[{key:'box',label:'Плиток в коробке',unit:'шт',def:8},{key:'rho',label:'Плотность затирки',unit:'кг/дм³',def:1.6},{key:'gbag',label:'Упаковка затирки',unit:'кг',def:2}],
 compute(i,n){const pitch=(i.a+i.j)*(i.b+i.j)/1e6,cnt=up(w(i.area,i.reserve)/pitch-1e-9);
  const gr=i.j>0?w(i.area*(i.a+i.b)/(i.a*i.b)*i.gt*i.j*n.rho,i.reserve):0;
  return{warnings:[],steps:[S('Шаг укладки (плитка + шов)','(Д + шов) × (Ш + шов)',pitch,'м²',4),S('Плиток','Площадь × запас / шаг, вверх до целого',cnt,'шт',0),S('Коробок',`${cnt} / ${n.box}`,up(cnt/n.box),'шт',0),S('Затирка','Площадь × (Д+Ш)/(Д×Ш) × толщина × шов × плотность × запас',gr,'кг',2)],
  materials:[{name:`Плитка ${i.a}×${i.b}`,qty:cnt,unit:'шт',note:`${up(cnt/n.box)} кор. по ${n.box} шт`},...(gr>0?[pack('Затирка',gr,n.gbag,'кг')]:[])]};}},
{id:'glue',group:'Материалы',title:'Клей для плитки',
 inputs:[{key:'area',label:'Площадь',unit:'м²',def:12,metric:'floorArea'},{key:'t',label:'Толщина слоя',unit:'мм',def:5},RES],
 norms:[{key:'rate',label:'Расход на 1 м² при слое 1 мм',unit:'кг',def:1.4},{key:'bag',label:'Мешок',unit:'кг',def:25}],
 compute(i,n){const r=w(i.area*i.t*n.rate,i.reserve);return{warnings:[],steps:[S('Расход','Площадь × Толщина × Норма × запас',r,'кг',1)],materials:[pack('Клей для плитки',r,n.bag,'кг','меш.')]};}},
{id:'brick',group:'Материалы',title:'Кирпич',
 inputs:[{key:'l',label:'Длина стен',unit:'м',def:10},{key:'h',label:'Высота',unit:'м',def:2.7},{key:'op',label:'Площадь проёмов',unit:'м²',def:2,zeroOk:true},{key:'t',label:'Толщина стены',unit:'мм',def:250},RES],
 norms:[{key:'bl',label:'Длина кирпича',unit:'мм',def:250},{key:'bw',label:'Ширина кирпича',unit:'мм',def:120},{key:'bh',label:'Высота кирпича',unit:'мм',def:65},{key:'j',label:'Шов',unit:'мм',def:10},{key:'cement',label:'Цемент на 1 м³ раствора',unit:'кг',def:300},{key:'sand',label:'Песок на 1 м³ раствора',unit:'м³',def:1.15}],
 compute(i,n){const A=i.l*i.h-i.op,warnings:string[]=[];if(A<=0) return{steps:[],materials:[],warnings:['Площадь проёмов больше площади стены']};
  const V=A*i.t/1000,one=(n.bl+n.j)*(n.bw+n.j)*(n.bh+n.j)/1e9,br=V/one,cnt=up(w(br,i.reserve)-1e-9),bv=n.bl*n.bw*n.bh/1e9,mor=Math.max(0,V-br*bv);
  return{warnings,steps:[S('Площадь кладки','Д × В − проёмы',A,'м²'),S('Объём кладки','Площадь × Толщина',V,'м³'),S('Кирпичей на 1 м³','1 / ((Д+шов)(Ш+шов)(В+шов))',1/one,'шт',0),S('Кирпичей','Объём × на 1 м³ × запас',cnt,'шт',0),S('Раствор','Объём кладки − объём кирпича',mor,'м³')],
  materials:[{name:'Кирпич',qty:cnt,unit:'шт'},{name:'Цемент',qty:round2(w(mor,i.reserve)*n.cement),unit:'кг'},{name:'Песок',qty:round2(w(mor,i.reserve)*n.sand),unit:'м³'}]};}},
{id:'gasblock',group:'Материалы',title:'Газоблок',
 inputs:[{key:'l',label:'Длина стен',unit:'м',def:10},{key:'h',label:'Высота',unit:'м',def:2.7},{key:'op',label:'Площадь проёмов',unit:'м²',def:2,zeroOk:true},{key:'t',label:'Толщина стены (блока)',unit:'мм',def:300},RES],
 norms:[{key:'bl',label:'Длина блока',unit:'мм',def:600},{key:'bh',label:'Высота блока',unit:'мм',def:200},{key:'j',label:'Клеевой шов',unit:'мм',def:2},{key:'glue',label:'Клей на 1 м³ кладки',unit:'кг',def:25},{key:'bag',label:'Мешок клея',unit:'кг',def:25}],
 compute(i,n){const A=i.l*i.h-i.op;if(A<=0) return{steps:[],materials:[],warnings:['Площадь проёмов больше площади стены']};
  const V=A*i.t/1000,face=(n.bl+n.j)*(n.bh+n.j)/1e6,cnt=up(w(A/face,i.reserve)-1e-9);
  return{warnings:[],steps:[S('Площадь кладки','Д × В − проёмы',A,'м²'),S('Объём кладки','Площадь × Толщина',V,'м³'),S('Блоков','Площадь / ((Д+шов)(В+шов)) × запас',cnt,'шт',0)],materials:[{name:`Газоблок ${n.bl}×${i.t}×${n.bh}`,qty:cnt,unit:'шт',note:`${f(cnt*n.bl*i.t*n.bh/1e9,2)} м³`},pack('Клей для газоблока',w(V,i.reserve)*n.glue,n.bag,'кг','меш.')]};}},
{id:'drywall',group:'Материалы',title:'Гипсокартон',
 inputs:[{key:'area',label:'Площадь',unit:'м²',def:30,metric:'ceilingArea'},{key:'layers',label:'Слоёв',unit:'шт',def:1},RES],
 norms:[{key:'sw',label:'Ширина листа',unit:'м',def:1.2},{key:'sl',label:'Длина листа',unit:'м',def:2.5},{key:'screw',label:'Саморезы на 1 м² слоя',unit:'шт',def:30},{key:'tape',label:'Лента на 1 м² слоя',unit:'м',def:1.2}],
 compute(i,n){const A=w(i.area*i.layers,i.reserve),s=n.sw*n.sl,c=up(A/s-1e-9);return{warnings:[],steps:[S('Площадь с запасом','Площадь × Слои × запас',A,'м²'),S('Листов',`${f(A)} / ${f(s)}, вверх до целого`,c,'шт',0)],materials:[{name:`Гипсокартон ${n.sw}×${n.sl} м`,qty:c,unit:'шт'},{name:'Саморезы',qty:up(i.area*i.layers*n.screw),unit:'шт'},{name:'Лента для швов',qty:round2(i.area*i.layers*n.tape),unit:'м'}]};}},
{id:'profile',group:'Материалы',title:'Металлопрофиль',
 inputs:[{key:'mode',label:'Конструкция',def:'wall',options:[{value:'wall',label:'Перегородка'},{value:'ceil',label:'Потолок'}]},{key:'a',label:'Длина',unit:'м',def:5},{key:'b',label:'Высота / ширина',unit:'м',def:2.7},{key:'step',label:'Шаг',unit:'мм',def:600},RES],
 norms:[{key:'stick',label:'Длина профиля',unit:'м',def:3},{key:'hang',label:'Шаг подвесов',unit:'м',def:0.8,when:i=>i.mode==='ceil'}],
 compute(i,n){const rows=up(i.a*1000/i.step-1e-9)+1;
  if(i.mode==='wall'){const ud=w(2*i.a,i.reserve),cw=w(rows*i.b,i.reserve);return{warnings:[],steps:[S('Стоек',`Д / шаг + 1`,rows,'шт',0),S('Направляющие','2 × Д × запас',ud,'м'),S('Стоечный профиль','Стоек × В × запас',cw,'м')],materials:[{name:'Направляющий профиль',qty:round2(ud),unit:'м',note:`${up(ud/n.stick-1e-9)} шт по ${n.stick} м`},{name:'Стоечный профиль',qty:round2(cw),unit:'м',note:`${up(cw/n.stick-1e-9)} шт по ${n.stick} м`}]};}
  const r=up(i.b*1000/i.step-1e-9)+1,cd=w(r*i.a,i.reserve),ud=w(2*(i.a+i.b),i.reserve),h=up(r*i.a/n.hang-1e-9);
  return{warnings:[],steps:[S('Рядов','Ш / шаг + 1',r,'шт',0),S('Потолочный профиль','Рядов × Д × запас',cd,'м'),S('Направляющий по периметру','2 × (Д + Ш) × запас',ud,'м'),S('Подвесов','Рядов × Д / шаг подвесов',h,'шт',0)],materials:[{name:'Потолочный профиль',qty:round2(cd),unit:'м',note:`${up(cd/n.stick-1e-9)} шт по ${n.stick} м`},{name:'Направляющий профиль',qty:round2(ud),unit:'м',note:`${up(ud/n.stick-1e-9)} шт по ${n.stick} м`},{name:'Подвесы',qty:h,unit:'шт'}]};}},
{id:'rebar',group:'Материалы',title:'Арматура',
 inputs:[{key:'a',label:'Длина плиты/сетки',unit:'м',def:6},{key:'b',label:'Ширина',unit:'м',def:4},{key:'step',label:'Шаг',unit:'мм',def:200},{key:'layers',label:'Сеток',unit:'шт',def:2},{key:'d',label:'Диаметр',unit:'мм',def:12},RES],
 norms:[{key:'lap',label:'Нахлёст',unit:'%',def:5},{key:'rho',label:'Плотность стали',unit:'кг/м³',def:7850},{key:'bar',label:'Длина прутка',unit:'м',def:11.7}],
 compute(i,n){const nx=up(i.b*1000/i.step-1e-9)+1,ny=up(i.a*1000/i.step-1e-9)+1,L=(nx*i.a+ny*i.b)*i.layers*(1+n.lap/100),Lr=w(L,i.reserve),kgm=Math.PI*(i.d/1000)**2/4*n.rho;
  return{warnings:['Предварительная ведомость. Армирование определяется расчётом конструкции.'],steps:[S('Стержней вдоль','Ш / шаг + 1',nx,'шт',0),S('Стержней поперёк','Д / шаг + 1',ny,'шт',0),S('Длина','(n₁×Д + n₂×Ш) × сетки × нахлёст',L,'м',1),S('Масса 1 м','π×d²/4 × плотность',kgm,'кг/м'),S('Масса с запасом','Длина × запас × кг/м',Lr*kgm,'кг',1)],materials:[{name:`Арматура ⌀${i.d}`,qty:round2(Lr),unit:'м',note:`${f(Lr*kgm,1)} кг, ${up(Lr/n.bar-1e-9)} прутков по ${n.bar} м`}]};}},
{id:'pipes',group:'Материалы',title:'Трубы',
 inputs:[{key:'l',label:'Длина трассы',unit:'м',def:20},{key:'d',label:'Внутренний диаметр',unit:'мм',def:20},{key:'fit',label:'Фитингов',unit:'шт',def:10,zeroOk:true},RES],
 norms:[{key:'stick',label:'Длина хлыста',unit:'м',def:4}],
 compute(i,n){const L=w(i.l,i.reserve),V=Math.PI*(i.d/1000)**2/4*i.l*1000;return{warnings:[],steps:[S('Длина с запасом','Длина × запас',L,'м',2),S('Объём воды в трубе','π×d²/4 × Длина',V,'л',1)],materials:[{name:`Труба ⌀${i.d}`,qty:round2(L),unit:'м',note:`${up(L/n.stick-1e-9)} шт по ${n.stick} м`},...(i.fit>0?[{name:'Фитинги',qty:i.fit,unit:'шт'}]:[])]};}},
{id:'cable',group:'Материалы',title:'Кабель',
 inputs:[{key:'l',label:'Длина кабельных трасс',unit:'м',def:50},{key:'pts',label:'Точек подключения',unit:'шт',def:12,zeroOk:true},{key:'drop',label:'Запас на точку',unit:'м',def:0.3,zeroOk:true},{key:'s',label:'Сечение',unit:'мм²',def:2.5},RES],
 norms:[{key:'reel',label:'Бухта',unit:'м',def:100}],
 compute(i,n){const L=i.l+i.pts*i.drop,Lr=w(L,i.reserve);return{warnings:['Сечение выбирается по нагрузке и защите линии — калькулятор его не проверяет.'],steps:[S('Длина','Трасса + точки × запас',L,'м',2),S('С запасом',`${f(L,2)} × (1 + ${i.reserve}%)`,Lr,'м',2)],materials:[{name:`Кабель ${i.s} мм²`,qty:round2(Lr),unit:'м',note:`${up(Lr/n.reel-1e-9)} бух. по ${n.reel} м`}]};}},
{id:'insulation',group:'Материалы',title:'Утеплитель',
 inputs:[{key:'area',label:'Площадь',unit:'м²',def:50},{key:'t',label:'Толщина',unit:'мм',def:100},RES],
 norms:[{key:'pack',label:'Площадь в упаковке',unit:'м²',def:6},{key:'dowel',label:'Дюбелей на 1 м²',unit:'шт',def:6}],
 compute(i,n){const A=w(i.area,i.reserve);return{warnings:[],steps:[S('Площадь с запасом','Площадь × запас',A,'м²',2),S('Объём','Площадь × Толщина',A*i.t/1000,'м³'),S('Упаковок',`${f(A,2)} / ${n.pack}`,up(A/n.pack-1e-9),'шт',0)],materials:[{name:`Утеплитель ${i.t} мм`,qty:round2(A),unit:'м²',note:`${up(A/n.pack-1e-9)} уп., ${f(A*i.t/1000,2)} м³`},{name:'Дюбели',qty:up(i.area*n.dowel),unit:'шт'}]};}},
{id:'roofing',group:'Материалы',title:'Кровельные покрытия',
 inputs:[{key:'area',label:'Площадь кровли',unit:'м²',def:100},{key:'sw',label:'Полезная ширина листа',unit:'м',def:1.1},{key:'sl',label:'Полезная длина листа',unit:'м',def:3},RES],
 norms:[{key:'fast',label:'Крепежа на 1 м²',unit:'шт',def:8}],
 compute(i,n){const A=w(i.area,i.reserve),s=i.sw*i.sl,c=up(A/s-1e-9);return{warnings:[],steps:[S('Площадь с запасом','Площадь × запас',A,'м²',2),S('Листов',`${f(A,2)} / ${f(s,2)}`,c,'шт',0)],materials:[{name:'Лист кровельный',qty:c,unit:'шт',note:`${f(c*s,2)} м² полезной площади`},{name:'Кровельный крепёж',qty:up(i.area*n.fast),unit:'шт'}]};}},
{id:'lumber',group:'Материалы',title:'Пиломатериалы',
 inputs:[{key:'cnt',label:'Количество',unit:'шт',def:20},{key:'a',label:'Толщина',unit:'мм',def:50},{key:'b',label:'Ширина',unit:'мм',def:150},{key:'l',label:'Длина',unit:'м',def:6},RES],
 norms:[{key:'rho',label:'Плотность',unit:'кг/м³',def:500}],
 compute(i,n){const cnt=up(w(i.cnt,i.reserve)-1e-9),V=cnt*i.a*i.b*i.l/1e6;return{warnings:[],steps:[S('Штук с запасом','Количество × запас',cnt,'шт',0),S('Объём','Шт × Т × Ш × Д',V,'м³'),S('Масса','Объём × плотность',V*n.rho,'кг',0)],materials:[{name:`Доска/брус ${i.a}×${i.b}×${f(i.l,2)} м`,qty:cnt,unit:'шт',note:`${f(V)} м³`}]};}},
{id:'steel',group:'Материалы',title:'Металлопрокат',
 inputs:[{key:'type',label:'Профиль',def:'rect',options:[{value:'rect',label:'Профильная труба'},{value:'round',label:'Круглая труба'},{value:'angle',label:'Уголок'},{value:'sheet',label:'Лист'}]},{key:'a',label:'Размер A / диаметр',unit:'мм',def:40},{key:'b',label:'Размер B / ширина листа',unit:'мм',def:40,when:i=>i.type!=='round'},{key:'t',label:'Толщина стенки',unit:'мм',def:2},{key:'l',label:'Общая длина',unit:'м',def:30},RES],
 norms:[{key:'rho',label:'Плотность стали',unit:'кг/м³',def:7850}],
 compute(i,n){const p=profileProps(i.type,i.a,i.b,i.t);if(!p) return{steps:[],materials:[],warnings:['Толщина стенки слишком большая для этого сечения']};const L=w(i.l,i.reserve),m=p.area/1e6*n.rho;
  return{warnings:[],steps:[S('Площадь сечения','по размерам профиля',p.area,'мм²',1),S('Масса 1 м','Сечение × плотность',m,'кг/м'),S('Длина с запасом','Длина × запас',L,'м',2),S('Масса','Длина × кг/м',L*m,'кг',1),S('Площадь окраски','Длина × наружный периметр',L*p.perim/1000,'м²',2)],materials:[{name:`Прокат ${i.a}×${i.type==='round'?i.t:i.b}×${i.t}`,qty:round2(L),unit:'м',note:`${f(L*m,1)} кг`}]};}},
];
export function profileProps(type:string,a:number,b:number,t:number){
  if(type==='rect'){ if(2*t>=Math.min(a,b)) return null; return{area:2*t*(a+b-2*t),perim:2*(a+b)}; }
  if(type==='round'){ if(2*t>=a) return null; return{area:Math.PI*t*(a-t),perim:Math.PI*a}; }
  if(type==='angle'){ if(t>=Math.min(a,b)) return null; return{area:t*(a+b-t),perim:2*(a+b)}; }
  if(type==='sheet'){ return{area:b*t,perim:2*b}; }
  return null;
}
export function defaults(d:CalcDef):{inputs:Inputs;norms:Norms}{
  const inputs:Inputs={};d.inputs.forEach(x=>inputs[x.key]=x.rows?[]:x.def);const norms:Norms={};d.norms.forEach(x=>norms[x.key]=x.def);return{inputs,norms};
}
/** Проверка ввода: отрицательные, нулевые и нечисловые значения до расчёта не доходят. */
export function validate(d:CalcDef,i:Inputs,n:Norms):string[]{
  const e:string[]=[];
  for(const x of d.inputs){ if(x.when&&!x.when(i)||x.options||x.rows) continue; const v=i[x.key];
    if(typeof v!=='number'||!Number.isFinite(v)) e.push(`${x.label}: введите число`);
    else if(v<0) e.push(`${x.label}: значение не может быть отрицательным`);
    else if(v===0&&!x.zeroOk) e.push(`${x.label}: значение должно быть больше нуля`);
  }
  for(const x of d.norms){ if(x.when&&!x.when(i)) continue; const v=n[x.key];
    if(typeof v!=='number'||!Number.isFinite(v)||v<=0) e.push(`${x.label}: норма должна быть больше нуля`); }
  return e;
}
export function runCalc(d:CalcDef,i:Inputs,n:Norms):{errors:string[];result:CalcResult|null}{
  const errors=validate(d,i,n);if(errors.length) return{errors,result:null};
  const result=d.compute(i,n);
  const bad=result.steps.some(s=>!Number.isFinite(s.value)||s.value<0)||result.materials.some(m=>!Number.isFinite(m.qty)||m.qty<0);
  if(bad) return{errors:['Расчёт дал некорректный результат — проверьте исходные данные'],result:null};
  return{errors:[],result};
}
