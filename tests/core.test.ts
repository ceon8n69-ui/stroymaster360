import {describe,it,expect} from 'vitest';
import {convert,parseNum,UnitError,fmt} from '../src/core/units';
import {polygonArea,perimeter,templatePoints,walkToPoints,triangleFromSides,isSelfIntersecting,offsetPolygon} from '../src/core/geometry';
import {computeRoom,RoomShape} from '../src/core/room';
import {computeTotals,itemCost,editItem,applyCoef,internalSummary,EstimateItem} from '../src/core/estimate';
import {projectFinance} from '../src/core/finance';
import {toKop,money} from '../src/core/money';
import {ALL_CALCS,calcById} from '../src/core/special';
import {defaults,runCalc,validate} from '../src/core/calc';
const room=(p:Partial<RoomShape>):RoomShape=>({shape:'rect',length:5,width:4,height:2.7,vertices:[],ceiling:{kind:'flat'},levels:[],openings:[],...p});
const op=(type:'window'|'door',w:number,h:number,count=1)=>({id:type+w,type,width:w,height:h,count});
const item=(p:Partial<EstimateItem>):EstimateItem=>({id:'i',section:'',name:'x',unit:'м²',qty:1,price:10000,comment:'',kind:'work',isExtra:false,doneQty:0,costPrice:0,basePrice:p.price??10000,coef:1,manualQty:false,history:[],...p});
const est=(items:EstimateItem[],o:any={})=>({items,adjustments:[],rounding:0 as const,includeMaterials:true,minCharge:0,...o});
describe('1. Площади',()=>{
 it('прямоугольник',()=>{const m=computeRoom(room({}));expect(m.floorArea).toBe(20);expect(m.ceilingArea).toBe(20);expect(m.perimeter).toBe(18);expect(m.wallGross).toBeCloseTo(48.6);expect(m.volume).toBeCloseTo(54);});
 it('Г-образное',()=>{const v=templatePoints('L',{a:5,b:4,c:2,d:1.5})!;expect(polygonArea(v)).toBeCloseTo(17);expect(perimeter(v)).toBeCloseTo(18);expect(computeRoom(room({shape:'poly',vertices:v})).floorArea).toBeCloseTo(17);});
 it('П-образное',()=>{const v=templatePoints('U',{a:6,b:4,c:2,d:2,e:2})!;expect(polygonArea(v)).toBeCloseTo(24-4);});
 it('трапеция',()=>expect(polygonArea(templatePoints('trapezoid',{a:5,b:3,h:3,s:1})!)).toBeCloseTo(12));
 it('треугольник 3-4-5',()=>expect(polygonArea(triangleFromSides(3,4,5)!)).toBeCloseTo(6));
 it('несуществующий треугольник отклоняется',()=>expect(triangleFromSides(1,1,5)).toBeNull());
 it('ниша и выступ',()=>{expect(polygonArea(templatePoints('niche',{a:5,b:4,w:1.2,d:.6,o:1.5})!)).toBeCloseTo(20.72);expect(polygonArea(templatePoints('bump',{a:5,b:4,w:.8,d:.4,o:1.5})!)).toBeCloseTo(19.68);});
 it('обход длина + угол и невязка',()=>{const a=walkToPoints([{len:4,turn:90},{len:3,turn:90},{len:4,turn:90},{len:3,turn:90}]);expect(a.closure).toBeLessThan(1e-9);expect(polygonArea(a.pts)).toBeCloseTo(12);
   const b=walkToPoints([{len:4,turn:90},{len:3,turn:90},{len:4,turn:90},{len:2.9,turn:90}]);expect(b.closure).toBeCloseTo(0.1,3);});
 it('самопересечение — ошибка, а не площадь',()=>{const v=[{x:0,y:0},{x:2,y:2},{x:2,y:0},{x:0,y:2}];expect(isSelfIntersecting(v)).toBe(true);expect(computeRoom(room({shape:'poly',vertices:v})).ok).toBe(false);});
 it('скошенный потолок: стены-трапеции, объём и наклонная площадь',()=>{const m=computeRoom(room({ceiling:{kind:'sloped',hLow:2,hHigh:3,axis:'x'}}));
   expect(m.wallGross).toBeCloseTo(4*2+4*3+5*2.5*2);expect(m.volume).toBeCloseTo(50);expect(m.ceilingArea).toBeCloseTo(20*Math.sqrt(1+.04));});
 it('несколько уровней пола',()=>{const m=computeRoom(room({levels:[{id:'l',name:'Подиум',area:4,rise:.2,edge:4}]}));expect(m.volume).toBeCloseTo(54-.8);expect(m.stepArea).toBeCloseTo(.8);});
 it('смещение контура внутрь',()=>{const c=[{x:0,y:0},{x:1000,y:0},{x:1000,y:1000},{x:0,y:1000}];expect(polygonArea(offsetPolygon(c,50))).toBeCloseTo(810000);});
});
describe('2. Проёмы',()=>{
 it('вычитание окон и дверей',()=>{const m=computeRoom(room({openings:[op('window',1.5,1.4,2),op('door',.9,2.1)]}));expect(m.openingsArea).toBeCloseTo(6.09);expect(m.wallNet).toBeCloseTo(48.6-6.09);expect(m.windows).toBe(2);expect(m.doors).toBe(1);});
 it('проёмы больше стен — ошибка, не отрицательная площадь',()=>{const m=computeRoom(room({openings:[op('window',100,10)]}));expect(m.ok).toBe(false);expect(m.wallNet).toBe(0);});
 it('нулевые и отрицательные размеры отклоняются',()=>{expect(computeRoom(room({length:0})).ok).toBe(false);expect(computeRoom(room({height:-1})).ok).toBe(false);expect(computeRoom(room({length:NaN})).ok).toBe(false);expect(computeRoom(room({openings:[op('door',0,2)]})).ok).toBe(false);});
});
describe('3. Единицы',()=>{
 it('длина, площадь, объём',()=>{expect(convert(3450,'mm','m')).toBe(3.45);expect(convert(3.45,'m','mm')).toBe(3450);expect(convert(60,'mm','cm')).toBe(6);expect(convert(1,'m2','cm2')).toBe(10000);expect(convert(1500,'l','m3')).toBe(1.5);expect(convert(12,'pm','m')).toBe(12);expect(convert(2,'t','kg')).toBe(2000);});
 it('несовместимые единицы',()=>{expect(()=>convert(1,'m','m2')).toThrow(UnitError);expect(()=>convert(NaN,'m','mm')).toThrow(UnitError);expect(()=>convert(1,'x' as any,'mm')).toThrow(UnitError);});
 it('разбор ввода',()=>{expect(parseNum('3,45')).toBe(3.45);expect(parseNum(' 1 200,5 ')).toBe(1200.5);expect(parseNum('abc')).toBeNull();expect(parseNum('')).toBeNull();expect(parseNum('1,2,3')).toBeNull();expect(parseNum('-2')).toBe(-2);});
 it('формат',()=>{expect(fmt(1234.5)).toBe('1 234,5');expect(fmt(NaN)).toBe('—');});
});
const calc=(id:string,i:any={},n:any={})=>{const d=calcById(id)!;const x=defaults(d);return runCalc(d,{...x.inputs,...i},{...x.norms,...n});};
describe('4. Объёмы бетона и стяжки',()=>{
 it('стяжка из ТЗ: 25 × 0,06 = 1,5 м³',()=>{const r=calc('screed',{area:25,t:6,reserve:0}).result!;expect(r.steps[0].value).toBeCloseTo(1.5);expect(r.materials.find(m=>m.name==='Раствор')!.qty).toBe(1.5);expect(r.materials.find(m=>m.name==='Цемент')!.qty).toBe(600);});
 it('запас учитывается отдельно',()=>{const r=calc('screed',{area:25,t:6,reserve:10}).result!;expect(r.steps[1].value).toBeCloseTo(1.65);});
 it('бетон',()=>{const r=calc('concrete',{l:5,w:4,h:15,reserve:0}).result!;expect(r.steps[0].value).toBeCloseTo(3);expect(r.materials[1].qty).toBe(900);});
 it('фундамент: лента по оси',()=>{const r=calc('foundation',{type:'strip',L:10,W:8,inner:8,b:.4,h:1,reserve:0}).result!;expect(r.steps[0].value).toBeCloseTo(36+8-1.6);expect(r.steps[1].value).toBeCloseTo(42.4*.4);});
 it('фундамент: плита и столбы',()=>{expect(calc('foundation',{type:'slab',L:10,W:8,h:.3}).result!.steps[0].value).toBeCloseTo(24);expect(calc('foundation',{type:'piers',cnt:10,d:.3,h:2}).result!.steps[0].value).toBeCloseTo(10*Math.PI*.0225*2);});
});
describe('5. Количество материалов',()=>{
 it('плитка: шаг с учётом шва, вверх до целого',()=>{const r=calc('tile',{area:12,a:600,b:300,j:0,reserve:0}).result!;expect(r.materials[0].qty).toBe(67);});
 it('кирпич: 394 шт/м³ для 250×120×65',()=>{const r=calc('brick',{l:10,h:1,op:0,t:250,reserve:0}).result!;expect(Math.round(r.steps[2].value)).toBe(394);expect(r.materials[0].qty).toBe(Math.ceil(2.5*394.477));});
 it('газоблок',()=>{const r=calc('gasblock',{l:10,h:3,op:0,t:300,reserve:0}).result!;expect(r.materials[0].qty).toBe(Math.ceil(30/(.602*.202)));});
 it('арматура: масса ⌀12 = 0,888 кг/м',()=>{expect(calc('rebar').result!.steps[3].value).toBeCloseTo(.888,3);});
 it('металлопрокат: труба 40×40×2',()=>{const r=calc('steel',{type:'rect',a:40,b:40,t:2,l:10,reserve:0}).result!;expect(r.steps[0].value).toBeCloseTo(304);expect(r.steps[1].value).toBeCloseTo(2.386,2);expect(r.steps[4].value).toBeCloseTo(1.6);});
 it('краска, штукатурка, гипсокартон',()=>{expect(calc('paint',{area:50,layers:2,reserve:0}).result!.materials[0].qty).toBeCloseTo(12);expect(calc('plaster',{area:10,t:10,reserve:0}).result!.materials[0].qty).toBe(90);expect(calc('drywall',{area:30,layers:1,reserve:0}).result!.materials[0].qty).toBe(10);});
 it('нормы меняются пользователем',()=>{expect(calc('plaster',{area:10,t:10,reserve:0},{rate:1.7}).result!.materials[0].qty).toBe(170);});
 it('все калькуляторы считают значения по умолчанию без ошибок и показывают формулы',()=>{
   for(const d of ALL_CALCS){const x=defaults(d);if(d.id==='metal') x.inputs.parts=[{name:'Стойка',type:'rect',a:40,b:40,t:2,l:3,q:4,welds:2}];const r=runCalc(d,x.inputs,x.norms);expect(r.errors,d.id).toEqual([]);expect(r.result!.steps.length,d.id).toBeGreaterThan(0);r.result!.steps.forEach(s=>{expect(s.formula,d.id).toBeTruthy();expect(s.unit,d.id).toBeTruthy();});}
 });
 it('отрицательные, нулевые и нечисловые значения не считаются',()=>{for(const d of ALL_CALCS){const x=defaults(d);const k=d.inputs.find(q=>!q.options&&!q.rows&&!q.zeroOk&&!q.when);if(!k) continue;for(const bad of[-1,0,NaN,'x']) expect(validate(d,{...x.inputs,[k.key]:bad},x.norms).length,d.id+k.key).toBeGreaterThan(0);}});
 it('нулевая норма не приводит к делению на ноль',()=>{expect(calc('tile',{},{box:0}).errors.length).toBeGreaterThan(0);expect(calc('cable',{},{reel:0}).result).toBeNull();});
});
describe('Лестницы, кровля, штробы, металл',()=>{
 it('прямая: подъёмы, угол, предупреждения',()=>{const r=calc('stairs',{type:'straight',H:2800,h0:175,g0:280,B:900,openL:3000}).result!;expect(r.steps[0].value).toBe(16);expect(r.steps[1].value).toBe(175);expect(r.steps[2].value).toBe(15);expect(r.steps[4].value).toBeCloseTo(32,0);expect(r.steps[5].value).toBe(630);expect(r.figures!.length).toBe(2);expect(r.warnings.some(w=>w.includes('Не подтверждает'))).toBe(true);});
 it('высота прохода под коротким проёмом — предупреждение',()=>{const r=calc('stairs',{type:'straight',openL:1500}).result!;expect(r.warnings.some(w=>w.includes('Высота прохода'))).toBe(true);});
 it('виды: Г, П, винтовая, забежная считаются',()=>{for(const type of['L','U','spiral','winder']){const r=calc('stairs',{type});expect(r.errors,type).toEqual([]);expect(r.result!.figures![0].prims.length,type).toBeGreaterThan(3);}});
 it('винтовая: опора больше диаметра — отказ',()=>{const r=calc('stairs',{type:'spiral',D:100,col:200}).result!;expect(r.steps.length).toBe(0);expect(r.warnings[0]).toContain('Диаметр');});
 it('двускатная кровля',()=>{const r=calc('roof',{type:'gable',L:10,W:8,o:0,og:0,a:45,reserve:0}).result!;expect(r.steps[1].value).toBeCloseTo(2*(4/Math.cos(Math.PI/4))*10);expect(r.steps[3].value).toBe(10);});
 it('вальмовая: площадь = план / cos',()=>{const r=calc('roof',{type:'hip',L:10,W:8,o:0,a:30,reserve:0}).result!;expect(r.steps[1].value).toBeCloseTo(80/Math.cos(Math.PI/6));expect(r.steps[2].value).toBe(2);});
 it('мансардная и односкатная',()=>{expect(calc('roof',{type:'mansard'}).result!.steps.length).toBeGreaterThan(2);expect(calc('roof',{type:'shed',L:10,W:5,o:0,og:0,a:30,reserve:0}).result!.steps[1].value).toBeCloseTo(5/Math.cos(Math.PI/6)*10);});
 it('штроба: объём и стоимость с коэффициентом основания',()=>{const r=calc('chase',{mode:'chase',len:10,wd:30,dp:30,base:'concrete',price:100},{k_concrete:1.5}).result!;expect(r.steps[0].value).toBeCloseTo(.009);expect(r.steps[1].value).toBeCloseTo(21.6);expect(r.cost).toBeCloseTo(1500);});
 it('металл: масса, окраска, швы',()=>{const r=calc('metal',{parts:[{name:'С',type:'rect',a:40,b:40,t:2,l:3,q:4,welds:2}],pricekg:50,reserve:0}).result!;expect(r.steps[0].value).toBe(12);expect(r.steps[1].value).toBeCloseTo(12*304/1e6*7850);expect(r.steps[2].value).toBeCloseTo(12*.16);expect(r.steps[3].value).toBeCloseTo(4*2*.16);});
});
describe('6–7. Цены, итоги, скидки, надбавки',()=>{
 it('Стоимость = Количество × Цена',()=>{expect(itemCost({qty:12.5,price:toKop(180.5)})).toBe(225625);expect(itemCost({qty:-1,price:100})).toBe(0);});
 it('копейки без двоичного шума',()=>{expect(toKop(19.99)).toBe(1999);expect(toKop(1.1)).toBe(110);expect(money(123456)).toBe('1 234,56 ₴');expect(money(-50)).toBe('−0,50 ₴');});
 it('работы, материалы и доп. работы считаются раздельно',()=>{const t=computeTotals(est([item({qty:2}),item({qty:1,kind:'material'}),item({qty:3,isExtra:true})]));expect(t.works).toBe(20000);expect(t.materials).toBe(10000);expect(t.extras).toBe(30000);expect(t.total).toBe(60000);});
 it('материалы можно исключить',()=>{expect(computeTotals(est([item({}),item({kind:'material'})],{includeMaterials:false})).total).toBe(10000);});
 it('порядок: скидка → надбавка → налог; всё отображается отдельной строкой',()=>{const t=computeTotals(est([item({qty:10})],{adjustments:[{id:'t',name:'Налог',type:'tax',mode:'percent',value:10},{id:'d',name:'Скидка',type:'discount',mode:'percent',value:10},{id:'m',name:'Надбавка',type:'markup',mode:'amount',value:10000}]}));expect(t.lines.map(l=>l.amount)).toEqual([-10000,10000,10000]);expect(t.total).toBe(110000);});
 it('скидка не даёт отрицательный итог',()=>{expect(computeTotals(est([item({})],{adjustments:[{id:'d',name:'С',type:'discount',mode:'amount',value:99999999}]})).total).toBe(0);});
 it('округление — явной строкой',()=>{const t=computeTotals(est([item({price:12345})],{rounding:100}));expect(t.total).toBe(12300);expect(t.lines[0]).toMatchObject({key:'round',amount:-45});});
 it('минимальная стоимость — явной строкой',()=>{const t=computeTotals(est([item({})],{minCharge:50000}));expect(t.total).toBe(50000);expect(t.lines[0].amount).toBe(40000);});
 it('ручная правка пишется в историю',()=>{const i=editItem(item({qty:5}),{qty:7},100);expect(i.manualQty).toBe(true);expect(i.history[0]).toMatchObject({field:'qty',from:5,to:7,at:100});});
 it('коэффициент сложности меняет цену, формула остаётся верной',()=>{const i=applyCoef(item({price:10000,basePrice:10000}),1.2,1);expect(i.price).toBe(12000);expect(itemCost({...i,qty:2})).toBe(24000);});
 it('внутренняя экономика и финансы не смешиваются',()=>{const e={...est([item({qty:10,costPrice:4000})]),planCosts:{purchases:1000,helpers:2000,transport:0,other:0},status:'approved'};const s=internalSummary(e);expect(s.costs).toBe(43000);expect(s.profit).toBe(57000);
   const f=projectFinance([{...e,items:[...e.items,item({isExtra:true})]}],[{type:'advance',amount:50000},{type:'material',amount:20000},{type:'helper',amount:5000}]);expect(f.agreed).toBe(100000);expect(f.extras).toBe(10000);expect(f.remaining).toBe(60000);expect(f.actualProfit).toBe(25000);expect(f.expectedProfit).toBe(85000);});
});
