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
