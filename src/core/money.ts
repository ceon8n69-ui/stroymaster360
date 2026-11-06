// Все деньги хранятся в копейках (целое число) — ошибок округления двоичных дробей нет.
export type Kop=number;
export const toKop=(uah:number):Kop=>Math.round(Number((uah*100).toFixed(6)));
export const roundKop=(v:number):Kop=>Math.round(Number(v.toFixed(6)));
export const fromKop=(k:Kop)=>k/100;
export function money(k:Kop,cur=true):string{
  const neg=k<0; const a=Math.abs(k); const u=Math.floor(a/100),c=a%100;
  return(neg?'−':'')+String(u).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+','+String(c).padStart(2,'0')+(cur?' ₴':'');
}
