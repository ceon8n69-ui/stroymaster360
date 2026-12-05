import {describe,it,expect} from 'vitest';
import {parseExpr,isExpr} from '../src/core/units';
import {computeRoom,RoomShape} from '../src/core/room';
import {closeWalk,walkToPoints} from '../src/core/geometry';
import {surfQty,workQty,workCost,modeFromUnit,RoomWork} from '../src/core/works';
import {furnParts,FURN,autoRoute,routeLength} from '../src/core/furniture';
import * as D from '../src/core/drawing';
const rect=(p:Partial<RoomShape>={}):RoomShape=>({shape:'rect',length:4,width:3,height:2.5,vertices:[],ceiling:{kind:'flat'},levels:[],openings:[],...p});
describe('Выражения в полях',()=>{
 it('арифметика и запятая',()=>{expect(parseExpr('2,4+0,6')).toBe(3);expect(parseExpr('3×2,7')).toBeCloseTo(8.1);expect(parseExpr('(4,5+3,2)*2')).toBeCloseTo(15.4);expect(parseExpr('10/4')).toBe(2.5);expect(parseExpr('-2+5')).toBe(3);});
 it('единицы переводятся в единицы поля',()=>{expect(parseExpr('250см','м')).toBe(2.5);expect(parseExpr('1200 мм','м')).toBe(1.2);expect(parseExpr('2,5м','мм')).toBe(2500);expect(parseExpr('3м+20см','м')).toBeCloseTo(3.2);});
 it('мусор не принимается',()=>{for(const s of['2+','abc','1//2','5/0','()','250см']) expect(parseExpr(s)).toBeNull();expect(parseExpr('')).toBeNull();});
 it('простое число — не выражение',()=>{expect(isExpr('3,45')).toBe(false);expect(isExpr('-2')).toBe(false);expect(isExpr('2+1')).toBe(true);expect(isExpr('250см')).toBe(true);});
});
describe('Замеры: стены, откосы, плинтус, поправки',()=>{
 it('проём со стеной вычитается из этой стены',()=>{const m=computeRoom(rect({openings:[{id:'d',type:'door',width:.9,height:2,count:1,wall:1,depth:.12},{id:'w',type:'window',width:1.2,height:1.4,count:1,depth:.25}]}));
   expect(m.ok).toBe(true);expect(m.wallGrossList).toEqual([10,7.5,10,7.5]);expect(m.wallNets[1]).toBeCloseTo(7.5-1.8);expect(m.wallNets[0]).toBe(10);expect(m.unassignedArea).toBeCloseTo(1.68);
   expect(m.plinth).toBeCloseTo(14-.9);expect(m.slopesArea).toBeCloseTo((2*2+.9)*.12+(2*1.4+1.2)*.25);});
 it('поправки площади',()=>{const m=computeRoom(rect({adjust:[{id:'a',name:'Короб',surface:'walls',sign:1,w:.3,h:2.5,count:2,wall:0},{id:'b',name:'Ванна',surface:'floor',sign:-1,w:1.7,h:.7,count:1}]}));
   expect(m.wallNet).toBeCloseTo(35+1.5);expect(m.wallNets[0]).toBeCloseTo(11.5);expect(m.floorArea).toBeCloseTo(12-1.19);});
 it('углы: Г-образное помещение — 5 внутренних и 1 внешний',()=>{const m=computeRoom({...rect(),shape:'poly',vertices:[{x:0,y:0},{x:5,y:0},{x:5,y:2},{x:3,y:2},{x:3,y:4},{x:0,y:4}]});expect(m.cornersIn).toBe(5);expect(m.cornersOut).toBe(1);});
 it('замкнуть обход',()=>{const w=closeWalk([{len:4,turn:90},{len:3,turn:90},{len:4,turn:90},{len:2.5,turn:90}])!;expect(walkToPoints(w).closure).toBeLessThan(1e-6);expect(w[3].len).toBeCloseTo(3);});
});
describe('Фронт работ',()=>{
 const m=computeRoom(rect({openings:[{id:'d',type:'door',width:.9,height:2,count:1,wall:1}]}));
 const W=(p:Partial<RoomWork>):RoomWork=>({id:'x',surf:{kind:'walls'},name:'',mode:'m2',price:10000,kind:'work',qty:null,factor:1,...p});
 it('м² и пог. м по поверхности',()=>{expect(surfQty(m,{kind:'floor'},'m2')).toBe(12);expect(surfQty(m,{kind:'floor'},'pm')).toBeCloseTo(13.1);expect(surfQty(m,{kind:'wall',wall:1},'m2')).toBeCloseTo(5.7);expect(surfQty(m,{kind:'wall',wall:1},'pm')).toBe(3);expect(surfQty(m,{kind:'ceiling'},'pm')).toBe(14);expect(surfQty(m,{kind:'wall',wall:9},'m2')).toBeNull();});
 it('м³ — площадь на толщину слоя; коэффициент; ручной объём',()=>{expect(workQty(m,W({surf:{kind:'floor'},mode:'m3',thick:50}))).toBeCloseTo(.6);expect(workQty(m,W({factor:2}))).toBeCloseTo(2*(35-1.8));expect(workQty(m,W({qty:7}))).toBe(7);expect(workCost(m,W({surf:{kind:'floor'}}))).toBe(120000);});
 it('единица прайса → способ счёта',()=>{expect(modeFromUnit('м²')).toBe('m2');expect(modeFromUnit('м')).toBe('pm');expect(modeFromUnit('пог. м')).toBe('pm');expect(modeFromUnit('м³')).toBe('m3');expect(modeFromUnit('точка')).toBe('pcs');});
});
describe('3D: мебель и трассы',()=>{
 it('детали каждого предмета не выходят за габарит',()=>{for(const f of FURN){const ps=furnParts(f.kind,f.w,f.d,f.h);expect(ps.length).toBeGreaterThan(0);for(const p of ps){expect(Math.abs(p.x)+p.w/2).toBeLessThanOrEqual(f.w/2+1);expect(p.z+p.h).toBeLessThanOrEqual(f.h+201);}}});
 it('авто-трасса: подъём под потолок, проход, спуск',()=>{const r=autoRoute({x:0,y:0,z:300},{x:3000,y:0,z:300},2700);expect(r.map(p=>p.z)).toEqual([300,2550,2550,300]);expect(routeLength(r)).toBe(2250*2+3000);});
 it('мебель и трасса на плане: выбор, сдвиг, границы',()=>{let m=D.emptyModel();m={...m,items:[{id:'f',type:'furn',p:{x:1000,y:1000},kind:'sofa',w:2000,d:900,h:850,z:0,rot:90,layer:'furniture'},{id:'r',type:'route',pts:[{x:0,y:3000,z:300},{x:2000,y:3000,z:300}],kind:'power',layer:'electric'}]};
   expect(D.hitTest(m,{x:1000,y:1900},10)).toBe('f');expect(D.hitTest(m,{x:1900,y:1000},10)).toBeNull();expect(D.hitTest(m,{x:1000,y:3010},10)).toBe('r');
   const mv=D.moveEl(m,'r',100,0);expect((mv.items[1] as any).pts[0]).toEqual({x:100,y:3000,z:300});expect(D.modelBounds(m)!.maxY).toBeGreaterThan(3000-1);
   expect(D.modelPrims(m,{textMm:100}).some(p=>p.k==='poly'&&(p as any).dash)).toBe(true);});
});
describe('Поиск помещений на плане',()=>{
 const box=(x0:number,y0:number,x1:number,y1:number)=>{let m=D.emptyModel();m=D.addWall(m,{x:x0,y:y0},{x:x1,y:y0});m=D.addWall(m,{x:x1,y:y0},{x:x1,y:y1});m=D.addWall(m,{x:x1,y:y1},{x:x0,y:y1});m=D.addWall(m,{x:x0,y:y1},{x:x0,y:y0});return m;};
 it('обрубок стены снаружи и висячая стена внутри не мешают',()=>{let m=box(0,0,4000,3000);m=D.addWall(m,{x:0,y:1500},{x:-1500,y:1500});m=D.addWall(m,{x:4000,y:1500},{x:2500,y:1500});
   const f=D.findFaces(m);expect(f.length).toBe(1);expect(f[0].area/1e6).toBeGreaterThan(10);});
 it('угол, не доведённый на несколько миллиметров, замыкается',()=>{let m=D.emptyModel();m=D.addWall(m,{x:0,y:0},{x:4000,y:0});m=D.addWall(m,{x:4005,y:3},{x:4000,y:3000});m=D.addWall(m,{x:4000,y:3000},{x:0,y:3000});m=D.addWall(m,{x:0,y:3000},{x:0,y:6});
   expect(D.findFaces(m).length).toBe(1);});
});
describe('Помещения при неточном рисовании',()=>{
 const mk=(ws:[number,number,number,number][])=>{let m=D.emptyModel();for(const[a,b,c,d] of ws) m=D.addWall(m,{x:a,y:b},{x:c,y:d});return m;};
 it('углы с зазором 100 мм и перехлёстом 150 мм',()=>{const f=D.findFaces(mk([[0,0,4100,0],[4000,-150,4000,3000],[4000,3000,-100,3000],[0,3100,0,100]]));expect(f.length).toBe(1);expect(f[0].area/1e6).toBeCloseTo(3.88*2.88,1);});
 it('стены крест-накрест и Т без узла делят на помещения',()=>{const f=D.findFaces(mk([[0,0,8000,0],[8000,0,8000,4000],[8000,4000,0,4000],[0,4000,0,0],[4000,-300,4000,4300],[0,2000,3950,2000]]));expect(f.length).toBe(3);});
 it('далёкие стены не склеиваются',()=>{const f=D.findFaces(mk([[0,0,4000,0],[4000,0,4000,3000],[4000,3000,0,3000],[0,3000,0,900]]));expect(f.length).toBe(0);});
});
describe('Комната по размерам',()=>{
 it('квадрат в чистоте и пристройка от угла с общей стеной',()=>{let m=D.emptyModel();const t=m.defaultThickness;
   let r=D.addRoomRect(m,{w:4000,h:3000,t,inner:true,anchor:null,dir:{x:1,y:-1}});m=r.model;let f=D.findFaces(m);expect(f.length).toBe(1);expect(f[0].area).toBeCloseTo(12e6,-3);
   const corner=D.nearestCorner(m,{x:r.corners[1].x+50,y:r.corners[1].y+40},300)!;expect(corner).toEqual(r.corners[1]);
   const{cw,ch}=D.roomRectSize({w:2000,h:2500,t,inner:true,anchor:null,dir:{x:1,y:1}});const dir=D.bestDir(m,corner,cw,ch);expect(dir.x).toBe(1);
   const n=D.addRoomRect(m,{w:2000,h:2500,t,inner:true,anchor:corner,dir});f=D.findFaces(n.model);expect(f.length).toBe(2);
   expect(f.map(x=>Math.round(x.area/1e4)/100).sort()).toEqual([12,5].sort());expect(n.model.walls.length-m.walls.length).toBeLessThanOrEqual(3);});
});
