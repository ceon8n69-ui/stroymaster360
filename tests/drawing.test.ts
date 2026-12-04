import {describe,it,expect} from 'vitest';
import * as D from '../src/core/drawing';
import {polygonArea,dist} from '../src/core/geometry';
const room=(w=4000,h=3000,t=100)=>{let m=D.emptyModel();m.defaultThickness=t;m=D.addWall(m,{x:0,y:0},{x:w,y:0});m=D.addWall(m,{x:w,y:0},{x:w,y:h});m=D.addWall(m,{x:w,y:h},{x:0,y:h});m=D.addWall(m,{x:0,y:h},{x:0,y:0});return m;};
describe('Редактор: точность',()=>{
 it('3,45 м — ровно 3450 мм в модели',()=>{let m=D.addWall(D.emptyModel(),{x:0,y:0},{x:1000,y:0});m=D.setWallLength(m,m.walls[0].id,3450);expect(D.wallLength(m.walls[0])).toBe(3450);});
 it('под углом длина сохраняется',()=>{let m=D.addWallPolar(D.emptyModel(),{x:100,y:100},3450,37);expect(D.wallLength(m.walls[0])).toBeCloseTo(3450,2);m=D.setWallAngle(m,m.walls[0].id,73);expect(D.wallLength(m.walls[0])).toBeCloseTo(3450,2);expect(D.wallAngle(m.walls[0])).toBeCloseTo(73,3);});
 it('11. масштабирование вида не меняет модель: модель хранит только миллиметры',()=>{const m=room();const before=JSON.stringify(m);
   const view=(k:number,ox:number,oy:number)=>({toS:(p:{x:number;y:number})=>({x:p.x*k+ox,y:-p.y*k+oy}),toM:(s:{x:number;y:number})=>({x:(s.x-ox)/k,y:-(s.y-oy)/k})});
   for(const k of[.01,.1,.37,1,3.3]){const v=view(k,13,700);for(const w of m.walls){const a=v.toM(v.toS(w.a)),b=v.toM(v.toS(w.b));expect(dist(a,b)).toBeCloseTo(D.wallLength(w),6);}}
   expect(JSON.stringify(m)).toBe(before);});
 it('примыкания сохраняются при смене длины',()=>{let m=room();const w=m.walls[0];m=D.setWallLength(m,w.id,5000);expect(m.walls[1].a).toEqual({x:5000,y:0});expect(D.findFaces(m).length).toBe(1);});
 it('перемещение стены тянет соседей',()=>{let m=room();m=D.moveEl(m,m.walls[1].id,1000,0);expect(m.walls[0].b.x).toBe(5000);expect(m.walls[2].a.x).toBe(5000);});
});
describe('10. Отмена действий',()=>{
 it('undo/redo',()=>{let h=D.hist(D.emptyModel());h=D.push(h,D.addWall(h.present,{x:0,y:0},{x:1000,y:0}));h=D.push(h,D.addWall(h.present,{x:1000,y:0},{x:1000,y:1000}));expect(h.present.walls.length).toBe(2);h=D.undo(h);expect(h.present.walls.length).toBe(1);h=D.undo(h);expect(h.present.walls.length).toBe(0);h=D.undo(h);expect(h.present.walls.length).toBe(0);h=D.redo(h);h=D.redo(h);expect(h.present.walls.length).toBe(2);h=D.redo(h);expect(h.present.walls.length).toBe(2);});
 it('новое действие очищает redo, глубина ограничена',()=>{let h=D.hist(0);h=D.push(h,1);h=D.undo(h);h=D.push(h,2);expect(h.future.length).toBe(0);for(let i=0;i<300;i++) h=D.push(h,i+10);expect(h.past.length).toBe(100);});
});
describe('Связь чертежа и обмеров',()=>{
 it('внутренняя площадь = контур минус половина толщин',()=>{const f=D.findFaces(room());expect(f.length).toBe(1);expect(f[0].area).toBeCloseTo(3900*2900);});
 it('Т-примыкание делит на два помещения',()=>{let m=room();m=D.addWall(m,{x:2000,y:0},{x:2000,y:3000});const f=D.findFaces(m);expect(f.length).toBe(2);expect(f.reduce((s,x)=>s+x.area,0)).toBeCloseTo(3900*2900-100*2900);});
 it('внутренний размер: правка даёт точный чистовой размер',()=>{let m=room();const w=m.walls[0];expect(D.innerLength(w,D.findFaces(m))).toBeCloseTo(3900);const L=D.innerLength(w,D.findFaces(m))!;m=D.setWallLength(m,w.id,D.wallLength(w)+3450-L);expect(D.innerLength(m.walls[0],D.findFaces(m))).toBeCloseTo(3450,3);expect(D.findFaces(m)[0].area/1e6).toBeCloseTo(3.45*2.9,4);});
 it('незамкнутые стены не дают помещения',()=>{let m=D.addWall(D.emptyModel(),{x:0,y:0},{x:1000,y:0});m=D.addWall(m,{x:1000,y:0},{x:1000,y:1000});expect(D.findFaces(m).length).toBe(0);});
 it('проёмы попадают в помещение',()=>{let m=room();const r=D.addOpeningAt(m,{x:2000,y:10},'window');expect(r.id).toBeTruthy();const f=D.findFaces(r.model);expect(f[0].openings).toMatchObject([{type:'window',width:1200,height:1400,wall:0,sill:800}]);});
 it('проём дальше стены не ставится',()=>{expect(D.addOpeningAt(room(),{x:2000,y:1500},'door',300).id).toBeNull();});
 it('план из замеров: внутренний контур равен замеру',()=>{const poly=[{x:0,y:0},{x:4,y:0},{x:4,y:3},{x:0,y:3}];const{model,links}=D.modelFromRooms([{id:'r',poly,height:2.7,openings:[{type:'door',width:.9,height:2.1,count:1},{type:'window',width:1.5,height:1.4,count:2}]},{id:'q',poly:[{x:0,y:0},{x:2,y:0},{x:2,y:2},{x:0,y:2}],height:2.7,openings:[]}]);const f=D.findFaces(model);expect(f.length).toBe(2);const a=f.find(x=>x.key===links[0].key)!;expect(a.area/1e6).toBeCloseTo(12,4);expect(a.openings.length).toBe(3);const v=D.faceToVertices(a);expect(polygonArea(v)).toBeCloseTo(12,4);});
});
describe('Привязки и экспорт',()=>{
 const m=room();
 it('конец, середина, линия, сетка, орто',()=>{expect(D.snapPoint(m,{x:30,y:20},100).kind).toBe('end');expect(D.snapPoint(m,{x:2010,y:40},100).kind).toBe('mid');expect(D.snapPoint(m,{x:1000,y:30},100)).toMatchObject({kind:'line',p:{x:1000,y:0}});expect(D.snapPoint(m,{x:1520,y:1530},50)).toMatchObject({kind:'grid',p:{x:1500,y:1550}});expect(D.snapPoint(m,{x:1520,y:1520},100,{x:500,y:1500})).toMatchObject({kind:'ortho',p:{y:1500}});});
 it('слой скрыт — примитивов нет',()=>{const p=D.modelPrims({...m,layerOff:['walls']},{textMm:100});expect(p.length).toBe(0);});
 it('SVG содержит геометрию и подпись длины',()=>{const b=D.modelBounds(m)!;const svg=D.primsToSvg(D.modelPrims(m,{textMm:100,autoDims:true}),b,300,.1,'План');expect(svg).toContain('<svg');expect(svg).toContain('polygon');expect(svg).toContain('>3900<');});
 it('подбор масштаба под лист',()=>{const r=D.fitScale(12000,8000,D.SHEETS.A4);expect(r.denom).toBe(75);expect(r.landscape).toBe(true);expect(D.fitScale(40000,30000,D.SHEETS.A4).denom).toBe(200);});
 it('копирование и удаление',()=>{const c=D.copyEl(m,m.walls[0].id);expect(c.model.walls.length).toBe(5);const d=D.deleteEl(c.model,c.newId!);expect(d.walls.length).toBe(4);});
 it('удаление стены удаляет её проёмы',()=>{const r=D.addOpeningAt(m,{x:2000,y:0},'door');expect(D.deleteEl(r.model,m.walls[0].id).openings.length).toBe(0);});
 it('развёртка',()=>{const e=D.elevationModel([4,3,4,3],2.7,'Кухня');expect(e.items.filter(i=>i.type==='rect').length).toBe(4);expect(D.modelBounds(e)!.maxX).toBe(14000);});
});
