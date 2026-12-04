// Единицы измерения. Базовые единицы: м, м², м³, кг.
export type Unit = 'mm'|'cm'|'m'|'km'|'mm2'|'cm2'|'m2'|'cm3'|'l'|'m3'|'g'|'kg'|'t'|'pm';
const F: Record<Unit,[string,number]> = {
  mm:['len',0.001],cm:['len',0.01],m:['len',1],km:['len',1000],pm:['len',1],
  mm2:['area',1e-6],cm2:['area',1e-4],m2:['area',1],
  cm3:['vol',1e-6],l:['vol',0.001],m3:['vol',1],
  g:['mass',0.001],kg:['mass',1],t:['mass',1000],
};
export const UNIT_LABEL: Record<Unit,string> = {mm:'мм',cm:'см',m:'м',km:'км',pm:'пог. м',mm2:'мм²',cm2:'см²',m2:'м²',cm3:'см³',l:'л',m3:'м³',g:'г',kg:'кг',t:'т'};
export class UnitError extends Error {}
export function convert(v:number, from:Unit, to:Unit):number{
  const a=F[from],b=F[to];
  if(!a||!b) throw new UnitError(`Неизвестная единица: ${from} → ${to}`);
  if(a[0]!==b[0]) throw new UnitError(`Несовместимые единицы: ${from} → ${to}`);
  if(!Number.isFinite(v)) throw new UnitError('Значение не является числом');
  return clean(v*a[1]/b[1]);
}
/** Убирает двоичный шум: 3.4500000000000006 → 3.45 */
export function clean(v:number,d=9):number{ return Number(v.toFixed(d)); }
/** Разбор ввода пользователя: «3,45», «3.45», « 1 200,5 ». null — если это не число. */
export function parseNum(s:string|number|null|undefined):number|null{
  if(typeof s==='number') return Number.isFinite(s)?s:null;
  if(s==null) return null;
  const t=String(s).replace(/[\s ]/g,'').replace(',','.');
  if(!t||!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return null;
  const n=Number(t); return Number.isFinite(n)?n:null;
}
export function fmt(v:number,d=2,trim=true):string{
  if(!Number.isFinite(v)) return '—';
  const s=v.toFixed(d);
  const [i,f]=s.split('.');
  const neg=i.startsWith('-');
  const g=(neg?i.slice(1):i).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
  let frac=f??'';
  if(trim) frac=frac.replace(/0+$/,'');
  return (neg?'-':'')+g+(frac?','+frac:'');
}
const LEN_M:Record<string,number>={'мм':0.001,'mm':0.001,'см':0.01,'cm':0.01,'дм':0.1,'м':1,'m':1};
/** Есть ли во вводе арифметика или единицы: тогда поле показывает подсказку с результатом. */
export const isExpr=(s:string)=>/[+*/×хx()]|\d\s*[-−]|[a-zа-яё]/i.test(s.replace(/^\s*[-−]/,'').replace(/e[-+]?\d/gi,''));
/**
 * Выражение в поле ввода: «2,4+0,6», «3×2,7», «(4,5+3,2)*2», «250см», «1200 мм».
 * Число без единицы — в единицах поля. Единица у числа переводится в единицы поля (м, см, мм).
 * null — если выражение не разобрать.
 */
export function parseExpr(src:string,fieldUnit?:string):number|null{
  const direct=parseNum(src);if(direct!=null) return direct;
  const target=fieldUnit&&LEN_M[fieldUnit]!=null?LEN_M[fieldUnit]:null;
  const s=String(src??'').toLowerCase().replace(/[\s ]/g,'').replace(/−/g,'-').replace(/[×хx]/g,'*').replace(/:/g,'/');
  if(!s) return null;let i=0;
  const num=():number|null=>{const m=/^(\d+[.,]?\d*|[.,]\d+)/.exec(s.slice(i));if(!m) return null;i+=m[0].length;let v=Number(m[0].replace(',','.'));
    const u=/^(мм|см|дм|mm|cm|м|m)/.exec(s.slice(i));if(u){i+=u[0].length;if(target==null) return null;v=v*LEN_M[u[0]]/target;}return v;};
  const atom=():number|null=>{if(s[i]==='-'){i++;const v=atom();return v==null?null:-v;}if(s[i]==='+'){i++;return atom();}
    if(s[i]==='('){i++;const v=sum();if(v==null||s[i]!==')') return null;i++;return v;}return num();};
  const prod=():number|null=>{let v=atom();while(v!=null&&(s[i]==='*'||s[i]==='/')){const op=s[i++];const r=atom();if(r==null) return null;if(op==='/'&&r===0) return null;v=op==='*'?v*r:v/r;}return v;};
  const sum=():number|null=>{let v=prod();while(v!=null&&(s[i]==='+'||s[i]==='-')){const op=s[i++];const r=prod();if(r==null) return null;v=op==='+'?v+r:v-r;}return v;};
  const v=sum();if(v==null||i!==s.length||!Number.isFinite(v)) return null;return clean(v,6);
}
