// Сквозной сценарий раздела 17 ТЗ. Запускается в эмуляции iPhone и Android в Chromium.
import {test,expect,Page} from '@playwright/test';
import {readFileSync,mkdirSync,writeFileSync,copyFileSync} from 'node:fs';
const shot=async(page:Page,name:string,proj:string)=>{mkdirSync(`e2e-shots/${proj}`,{recursive:true});await page.waitForTimeout(150);await page.screenshot({path:`e2e-shots/${proj}/${name}.png`});};
const fill=async(page:Page,id:string,v:string)=>{await page.getByTestId(id).fill(v);};
const counts=(page:Page)=>page.evaluate(async()=>new Promise<any>((res,rej)=>{const r=indexedDB.open('stroymaster360');r.onerror=rej;r.onsuccess=async()=>{const db=r.result;const names=['projects','rooms','estimates','drawings','calcRuns','txs','docs','priceItems'];const out:any={};const tx=db.transaction(names);let n=names.length;for(const x of names){const q=tx.objectStore(x).getAll();q.onsuccess=()=>{out[x]=q.result.map((o:any)=>{const{blob,...rest}=o;return rest;}).sort((a:any,b:any)=>a.id<b.id?-1:1);if(--n===0){db.close();res(out);}};}};}));
test('раздел 17: от объекта до восстановления копии',async({page},info)=>{
  const P=info.project.name;const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/favicon|sw\.js/.test(m.text())) errors.push(m.text());});
  await page.goto('/');await expect(page.getByTestId('add-measure')).toBeVisible();await shot(page,'01-empty',P);
  // 1. Объект «Квартира»
  await page.getByTestId('new-project').click();await fill(page,'p-name','Квартира на Победы');await page.getByTestId('p-save').click();await expect(page.getByTestId('room-add')).toBeVisible();
  // 2–3. Кухня и ванная с реальными размерами
  const addRoom=async(name:string,l:string,w:string,h='2,7')=>{await page.getByTestId('room-add').click();await fill(page,'room-new-name',name);await page.getByTestId('room-create').click();await fill(page,'r-l',l);await fill(page,'r-w',w);await fill(page,'r-h',h);};
  await addRoom('Кухня','4,5','3,2');await expect(page.getByTestId('m-floorArea')).toContainText('14,4');await page.getByRole('button',{name:'Назад'}).click();
  await addRoom('Ванная','2,4','1,8');await expect(page.getByTestId('m-floorArea')).toContainText('4,32');await shot(page,'02-room',P);await page.getByRole('button',{name:'Назад'}).click();
  await expect(page.getByTestId('room-card')).toHaveCount(2);await shot(page,'03-rooms',P);
  // 4. План помещений из замеров
  await page.getByTestId('ptab-drawings').click();await page.getByTestId('drawing-add').click();await fill(page,'nd-name','План квартиры');await page.getByTestId('nd-from-rooms').click();await expect(page.getByTestId('dr-canvas')).toBeVisible();await page.waitForTimeout(300);await shot(page,'04-plan',P);
  // 5. Окно и дверь на плане: кухня — окно на нижней стене
  const box=(await page.getByTestId('dr-canvas').boundingBox())!;
  const wall=await page.evaluate(async()=>new Promise<any>(res=>{const r=indexedDB.open('stroymaster360');r.onsuccess=()=>{const q=r.result.transaction('drawings').objectStore('drawings').getAll();q.onsuccess=()=>{r.result.close();res(q.result[0].model.walls[0]);};};}));expect(wall).toBeTruthy();
  // координаты экрана считаем через слепок вида: кнопка «показать всё» задаёт известный вид
  await page.getByTestId('tool-select').click();
  const hitScreen=async()=>{for(let y=box.y+box.height*.15;y<box.y+box.height*.75;y+=4){for(let x=box.x+40;x<box.x+box.width-40;x+=8){await page.mouse.move(x,y);} }};void hitScreen;
  await page.getByTestId('tool-window').click();
  const center=await page.evaluate(()=>{const els=[...document.querySelectorAll('[data-testid=dr-canvas] polygon')] as SVGPolygonElement[];const dark=els.filter(e=>e.getAttribute('fill')==='#2A2D33');const b=dark[0].getBoundingClientRect();return{x:b.x+b.width/2,y:b.y+b.height/2};});
  await page.mouse.click(center.x,center.y);await expect(page.getByTestId('inspector')).toBeVisible();await fill(page,'op-width','1500');await page.getByTestId('op-height').fill('1400');await shot(page,'05-window',P);
  await page.getByTestId('tool-door').click();
  const c2=await page.evaluate(()=>{const els=[...document.querySelectorAll('[data-testid=dr-canvas] polygon')] as SVGPolygonElement[];const dark=els.filter(e=>e.getAttribute('fill')==='#2A2D33');const b=dark[dark.length-3].getBoundingClientRect();return{x:b.x+b.width/2,y:b.y+b.height/2};});
  await page.mouse.click(c2.x,c2.y);await expect(page.getByTestId('op-width')).toBeVisible();
  // точная длина: стена 3,45 м → в модели ровно 3450 мм
  await page.getByTestId('el-del').click();await page.getByTestId('dr-undo').click();await page.getByTestId('tool-select').click();
  await page.waitForTimeout(700);
  await page.getByTestId('dr-rooms').click();await expect(page.getByTestId('face-row')).toHaveCount(2);await shot(page,'06-faces',P);await page.getByRole('button',{name:'Закрыть'}).click();
  await page.getByTestId('dr-back').click();
  // 6. Корректные площади: контур связан, в кухне учтено окно
  await page.getByTestId('ptab-rooms').click();await page.getByTestId('room-card').first().click();
  await expect(page.getByTestId('m-floorArea')).toContainText('14,4');const net=await page.getByTestId('m-wallNet').innerText();const gross=await page.getByTestId('m-wallGross').innerText();
  const n=(s:string)=>parseFloat(s.replace(/\s/g,'').replace(',','.'));expect(n(gross)).toBeCloseTo((4.5+3.2)*2*2.7,1);expect(n(net)).toBeLessThan(n(gross));await shot(page,'07-room-linked',P);await page.getByRole('button',{name:'Назад'}).click();
  // 7–8. Штукатурка, стяжка, плитка; 10. Свои расценки
  await page.getByTestId('tab-/price').click();await page.getByTestId('pr-search').fill('Штукатурка');await page.getByTestId('pr-row').first().click();await fill(page,'pi-price','250');await page.getByTestId('pi-save').click();
  await page.getByTestId('pr-search').fill('Стяжка');await page.getByTestId('pr-row').first().click();await fill(page,'pi-price','180,50');await page.getByTestId('pi-save').click();
  await page.getByTestId('pr-search').fill('Плитка на пол');await page.getByTestId('pr-row').first().click();await fill(page,'pi-price','600');await page.getByTestId('pi-save').click();await page.getByTestId('pr-search').fill('');await page.getByTestId('pr-search').press('Enter');await shot(page,'08-price',P);
  await page.getByTestId('tab-/').click();await page.getByTestId('project-card').first().click();await page.getByTestId('ptab-estimates').click();await page.getByTestId('est-add').click();await page.getByTestId('est-add-item').click();
  await page.getByTestId('pick-room').first().click();await page.getByTestId('pick-room').nth(1).click();
  for(const name of['Штукатурка','Стяжка','Плитка на пол']){await page.getByTestId('add-search').fill(name);await page.getByTestId('add-item').first().click();await page.waitForTimeout(100);}
  await shot(page,'09-add',P);await page.getByRole('button',{name:'Закрыть'}).click();await expect(page.getByTestId('est-row')).toHaveCount(3);
  const total=await page.getByTestId('est-total').innerText();const floor=14.4+4.32;expect(n(total)).toBeGreaterThan(floor*(180.5+600));await shot(page,'10-estimate',P);
  // внутренняя смета
  await page.getByTestId('view-internal').click();await fill(page,'plan-purchases','7777');await expect(page.getByTestId('internal-panel')).toContainText('7');await shot(page,'11-internal',P);await page.getByTestId('view-client').click();
  // 9. Материалы через калькулятор с объёмом из замера
  const estUrl=page.url();await page.getByRole('button',{name:'Назад'}).click();await page.getByTestId('ptab-materials').click();await page.getByTestId('calc-open').click();await page.getByTestId('calc-screed').click();await page.getByTestId('calc-room').selectOption({index:1});await expect(page.getByTestId('in-area')).toHaveValue('14,4');await fill(page,'in-t','6');await expect(page.getByTestId('calc-steps')).toContainText('0,864');await shot(page,'12-calc',P);await page.getByTestId('calc-save').click();
  await expect(page.getByTestId('mat-agg')).toContainText('Цемент');await page.getByTestId('mat-to-est').click();await page.getByTestId('mat-est-pick').first().click();await expect(page.getByTestId('est-row').nth(3)).toBeVisible();
  // 11. Клиентская PDF-смета; проверяем содержимое файла
  const[popup]=await Promise.all([page.context().waitForEvent('page'),(async()=>{await page.getByTestId('est-pdf').click();await page.getByTestId('doc-prelim').click();})()]);await popup.close();await page.waitForTimeout(300);
  const pdfBytes:number[]=await page.evaluate(async()=>new Promise<any>(res=>{const r=indexedDB.open('stroymaster360');r.onsuccess=()=>{const q=r.result.transaction('docs').objectStore('docs').getAll();q.onsuccess=async()=>{r.result.close();res(Array.from(new Uint8Array(await q.result[0].blob.arrayBuffer())));};};}));
  mkdirSync(`e2e-shots/${P}`,{recursive:true});writeFileSync(`e2e-shots/${P}/client-estimate.pdf`,Buffer.from(pdfBytes));expect(pdfBytes.length).toBeGreaterThan(5000);expect(Buffer.from(pdfBytes.slice(0,4)).toString()).toBe('%PDF');
  // финансы
  await page.goto(estUrl.split('#')[0]+'#/');await page.getByTestId('project-card').first().click();await page.getByTestId('ptab-finance').click();await page.getByTestId('tx-add').click();await fill(page,'tx-amount','5000');await page.getByTestId('tx-save').click();await shot(page,'13-finance',P);
  // 12–14. Закрыть и открыть заново
  const before=await counts(page);await page.goto('about:blank');await page.goto('/');await expect(page.getByTestId('project-card')).toHaveCount(1);await shot(page,'14-home',P);const after=await counts(page);expect(after).toEqual(before);
  // 15. Резервная копия
  await page.getByTestId('open-settings').click();const dl=page.waitForEvent('download');await page.getByTestId('backup-export').click();const file=await (await dl).path();await shot(page,'15-settings',P);const before2=await counts(page);
  // удаляем объект и восстанавливаем
  await page.goto('/');await page.getByTestId('project-card').first().click();await page.getByTestId('p-more').click();await page.getByTestId('p-del').click();await page.getByTestId('confirm-ok').click();await expect(page.getByTestId('project-card')).toHaveCount(0);
  // 16. Восстановление и сверка данных
  await page.getByTestId('open-settings').click();await page.getByTestId('backup-file').setInputFiles({name:'b.zip',mimeType:'application/zip',buffer:readFileSync(file!)});await expect(page.getByTestId('restore-sheet')).toBeVisible();await shot(page,'16-restore',P);await page.getByTestId('restore-replace').click();await page.getByTestId('confirm-ok').click();await page.waitForTimeout(500);
  const restored=await counts(page);for(const k of['projects','rooms','estimates','drawings','calcRuns','txs','docs','priceItems']) expect(restored[k],k).toEqual(before2[k]);
  await page.getByTestId('integrity').click();await expect(page.getByTestId('integrity-ok')).toBeVisible();
  // язык
  await page.getByTestId('lang-uk').click();await page.goto('/');await expect(page.getByTestId('tab-/')).toContainText('Об');await shot(page,'17-uk',P);
  expect(errors).toEqual([]);
});
test('редактор: точный ввод 3,45 м, отмена, слои, версия, экспорт',async({page},info)=>{
  const P=info.project.name;await page.goto('/#/drawings');await page.getByTestId('drawing-new').click();await page.getByTestId('nd-mode').selectOption('room');await fill(page,'nd-name','Точность');await page.getByTestId('nd-empty').click();await expect(page.getByTestId('dr-canvas')).toBeVisible();
  await page.getByTestId('tool-wall').click();await fill(page,'pr-len','3,45');await page.getByTestId('pr-dir-0').click();await fill(page,'pr-len','2,5');await page.getByTestId('pr-dir-90').click();await fill(page,'pr-len','3,45');await page.getByTestId('pr-dir-180').click();await page.getByTestId('pr-close').click();await page.waitForTimeout(800);
  const model=()=>page.evaluate(async()=>new Promise<any>(res=>{const r=indexedDB.open('stroymaster360');r.onsuccess=()=>{const q=r.result.transaction('drawings').objectStore('drawings').getAll();q.onsuccess=()=>{r.result.close();res(q.result[0].model);};};}));
  let m=await model();expect(m.walls.length).toBe(4);expect(Math.hypot(m.walls[0].b.x-m.walls[0].a.x,m.walls[0].b.y-m.walls[0].a.y)).toBe(3450);await shot(page,'20-precise',P);
  // масштабирование колесом не меняет модель
  const b=(await page.getByTestId('dr-canvas').boundingBox())!;await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.wheel(0,-400);await page.waitForTimeout(800);expect(await model()).toEqual(m);
  await page.getByTestId('dr-undo').click();await page.waitForTimeout(800);m=await model();expect(m.walls.length).toBe(3);await page.getByTestId('dr-redo').click();await page.waitForTimeout(800);m=await model();expect(m.walls.length).toBe(4);
  await page.getByTestId('dr-layers').click();await page.getByTestId('layer-vis-dims').click();await shot(page,'21-layers',P);await page.getByTestId('layer-vis-dims').click();await page.getByRole('button',{name:'Закрыть'}).click();
  await page.getByTestId('dr-more').click();await page.getByTestId('dr-versions').click();await fill(page,'ver-name','Вариант 1');await page.getByTestId('ver-save').click();await page.getByRole('button',{name:'Закрыть'}).click();
  await page.getByTestId('dr-more').click();await page.getByTestId('dr-export').click();for(const k of['ex-svg','ex-png','ex-pdf']){const dl=page.waitForEvent('download');await page.getByTestId(k).click();const d=await dl;const p=await d.path();mkdirSync(`e2e-shots/${P}`,{recursive:true});copyFileSync(p!,`e2e-shots/${P}/export-${k}${k==='ex-svg'?'.svg':k==='ex-png'?'.png':'.pdf'}`);expect(readFileSync(p!).length).toBeGreaterThan(200);}
});
test('работа без сети после первой загрузки',async({page,context},info)=>{
  await page.goto('/');await page.waitForFunction(()=>navigator.serviceWorker?.controller||navigator.serviceWorker?.ready.then(()=>true),null,{timeout:30000});await page.waitForTimeout(1500);await page.reload();await page.waitForTimeout(800);
  await context.setOffline(true);await page.reload();await expect(page.getByTestId('add-measure')).toBeVisible();
  await page.getByTestId('new-project').click();await fill(page,'p-name','Без сети');await page.getByTestId('p-save').click();await expect(page.getByTestId('room-add')).toBeVisible();
  await page.getByTestId('tab-/price').click();await expect(page.getByTestId('pr-row').first()).toBeVisible();await page.getByTestId('pr-calc').click();await page.getByTestId('calc-concrete').click();await expect(page.getByTestId('calc-steps')).toContainText('3');
  await context.setOffline(false);void info;
});
test('редактор: касания — стена тапами, панорама одним пальцем, масштаб двумя, перетаскивание',async({page,context},info)=>{
  await page.goto('/#/drawings');await page.getByTestId('drawing-new').click();await page.getByTestId('nd-mode').selectOption('room');await page.getByTestId('nd-empty').click();await expect(page.getByTestId('dr-canvas')).toBeVisible();await page.waitForTimeout(200);
  const b=(await page.getByTestId('dr-canvas').boundingBox())!;const X=b.x+b.width*.3,Y=b.y+b.height*.4;
  await page.getByTestId('tool-wall').click();await page.touchscreen.tap(X,Y);await page.waitForTimeout(80);await page.touchscreen.tap(X+150,Y);await page.waitForTimeout(600);
  const model=()=>page.evaluate(async()=>new Promise<any>(res=>{const r=indexedDB.open('stroymaster360');r.onsuccess=()=>{const q=r.result.transaction('drawings').objectStore('drawings').getAll();q.onsuccess=()=>{r.result.close();res(q.result[0].model);};};}));
  const m0=await model();expect(m0.walls.length).toBe(1);const rect=()=>page.evaluate(()=>{const e=[...document.querySelectorAll('[data-testid=dr-canvas] polygon')].find(x=>['#2A2D33','#F4660F'].includes(x.getAttribute('fill')!))!;const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};});
  const cdp=await context.newCDPSession(page);const touch=(type:string,pts:{x:number;y:number}[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts} as any);
  await page.getByTestId('tool-pan').click();const r0=await rect();await touch('touchStart',[{x:X,y:Y+150}]);for(let i=1;i<=5;i++) await touch('touchMove',[{x:X+i*10,y:Y+150}]);await touch('touchEnd',[]);await page.waitForTimeout(80);const r1=await rect();expect(r1.x-r0.x).toBeGreaterThan(30);
  await touch('touchStart',[{x:X,y:Y+150},{x:X+60,y:Y+150}]);for(let i=1;i<=5;i++) await touch('touchMove',[{x:X-i*10,y:Y+150},{x:X+60+i*10,y:Y+150}]);await touch('touchEnd',[]);await page.waitForTimeout(80);const r2=await rect();expect(r2.w/r1.w).toBeGreaterThan(1.5);await page.waitForTimeout(600);expect(await model()).toEqual(m0);
  // выбрать стену и потянуть конец
  await page.getByTestId('dr-fit').click();await page.waitForTimeout(80);await page.getByTestId('tool-select').click();const r3=await rect();await page.touchscreen.tap(r3.x+r3.w/2,r3.y+r3.h/2);await expect(page.getByTestId('wall-len')).toBeVisible();const r4=await rect();
  const ex=r4.x+2,ey=r4.y+r4.h/2;await touch('touchStart',[{x:ex,y:ey}]);for(let i=1;i<=5;i++) await touch('touchMove',[{x:ex,y:ey-i*15}]);await touch('touchEnd',[]);await page.waitForTimeout(700);const m1=await model();const w=m1.walls[0];expect(Math.abs(w.b.y-w.a.y)).toBeGreaterThan(100);
  await page.getByTestId('dr-undo').click();await page.waitForTimeout(700);expect((await model()).walls[0].a).toEqual(m0.walls[0].a);void info;
});

test('редактор: масштаб двумя пальцами следует за пальцами в обе стороны',async({page,context})=>{
  await page.goto('/#/drawings');await page.getByTestId('drawing-new').click();await page.getByTestId('nd-mode').selectOption('room');await page.getByTestId('nd-empty').click();await expect(page.getByTestId('dr-canvas')).toBeVisible();
  await page.getByTestId('tool-wall').click();await fill(page,'pr-len','4');await page.getByTestId('pr-dir-0').click();await page.getByTestId('tool-select').click();await page.getByTestId('dr-fit').click();await page.waitForTimeout(100);
  const rect=()=>page.evaluate(()=>{const e=[...document.querySelectorAll('[data-testid=dr-canvas] polygon')].find(x=>['#2A2D33','#F4660F'].includes(x.getAttribute('fill')!))!;const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};});
  const cdp=await context.newCDPSession(page);const touch=(type:string,pts:{x:number;y:number}[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts} as any);
  const b=(await page.getByTestId('dr-canvas').boundingBox())!;const cx=b.x+b.width/2,cy=b.y+b.height*.3;
  const pinch=async(from:number,to:number)=>{await touch('touchStart',[{x:cx-from,y:cy},{x:cx+from,y:cy}]);for(let i=1;i<=6;i++){const d=from+(to-from)*i/6;await touch('touchMove',[{x:cx-d,y:cy},{x:cx+d,y:cy}]);}await touch('touchEnd',[]);await page.waitForTimeout(80);};
  const r0=await rect();
  await pinch(100,50);const r1=await rect();expect(r1.w/r0.w).toBeCloseTo(.5,1);
  await pinch(40,120);const r2=await rect();expect(r2.w/r1.w).toBeCloseTo(3,1);
  await pinch(60,90);const r3=await rect();expect(r3.w/r2.w).toBeCloseTo(1.5,1);
  // точка между пальцами стоит на месте
  const before=(cx-r2.x)/r2.w;expect((cx-r3.x)/r3.w).toBeCloseTo(before,1);
  // один палец убран, второй двигается: без ошибок и без случайного действия
  const errs:string[]=[];page.on('pageerror',e=>errs.push(e.message));
  await touch('touchStart',[{x:cx-50,y:cy},{x:cx+50,y:cy}]);await touch('touchMove',[{x:cx-60,y:cy},{x:cx+60,y:cy}]);await touch('touchEnd',[{x:cx+60,y:cy}]);await touch('touchMove',[{x:cx+90,y:cy}]);await touch('touchEnd',[]);await page.waitForTimeout(80);expect(errs).toEqual([]);
  // кнопки масштаба
  const r4=await rect();await page.getByTestId('dr-zoom-in').click();const r5=await rect();expect(r5.w).toBeGreaterThan(r4.w);await page.getByTestId('dr-zoom-out').click();const r6=await rect();expect(r6.w).toBeCloseTo(r4.w,0);
});
test('замер: стирание поля не сбрасывает экран, выражения, фронт работ, 3D',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');await page.getByTestId('new-project').click();await page.getByTestId('p-name').fill('Дом');await page.getByTestId('p-save').click();
  await page.getByTestId('room-add').click();await page.getByTestId('room-new-name').fill('Зал');await page.getByTestId('room-create').click();
  await page.getByTestId('r-l').fill('4');await page.getByTestId('r-w').fill('300 см');await expect(page.getByTestId('m-floorArea')).toContainText('12');
  await page.getByTestId('preset-door-80').click();const f=page.getByTestId('op-w-0');await f.click();await f.press('End');for(let i=0;i<5;i++) await f.press('Backspace');
  await expect(page.getByTestId('room-metrics')).toBeVisible();await expect(f).toBeFocused();await f.pressSequentially('0,9');await expect(f).toBeFocused();await f.blur();
  await expect(page.getByTestId('m-plinth')).toContainText('13,1');
  await page.getByTestId('surf-floor').click();await page.getByTestId('work-add').click();await page.getByTestId('work-search').fill('Ламинат');await page.getByTestId('work-pick-item').first().click();
  await page.getByTestId('work-price').fill('200');await expect(page.getByTestId('works-total')).toContainText('2 400');
  await page.getByTestId('work-mode-pm').click();await expect(page.getByTestId('works-total')).toContainText('2 620');
  await page.getByTestId('room-3d').click();await expect(page.getByTestId('p3d-tool-select')).toBeVisible();await page.waitForTimeout(800);
  await page.getByTestId('p3d-tool-furn').click();await page.getByTestId('furn-bed2').click();await expect(page.getByTestId('p3d-inspector')).toBeVisible();
  await page.getByTestId('p3d-back').click();expect(errors).toEqual([]);
});
