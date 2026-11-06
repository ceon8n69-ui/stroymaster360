// Минимальные запись и чтение XLSX поверх ZIP: только то, что нужно для смет и прайса.
import {zipSync,unzipSync,strToU8,strFromU8} from 'fflate';
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const col=(n:number)=>{let s='';n++;while(n>0){const m=(n-1)%26;s=String.fromCharCode(65+m)+s;n=(n-m-1)/26;}return s;};
export type Cell=string|number|null;
export function writeXlsx(rows:Cell[][],opts:{sheet?:string;widths?:number[];boldRows?:number[]}={}):Uint8Array{
  const bold=new Set(opts.boldRows??[]);
  const sd=rows.map((r,i)=>`<row r="${i+1}">`+r.map((c,j)=>{const ref=col(j)+(i+1),st=bold.has(i)?' s="1"':'';if(c==null||c==='') return'';if(typeof c==='number') return`<c r="${ref}"${st}><v>${c}</v></c>`;return`<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${esc(c)}</t></is></c>`;}).join('')+'</row>').join('');
  const cols=opts.widths?`<cols>${opts.widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols>`:'';
  const f:Record<string,string>={
   '[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
   '_rels/.rels':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
   'xl/workbook.xml':`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${esc((opts.sheet??'Смета').slice(0,31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
   'xl/_rels/workbook.xml.rels':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
   'xl/styles.xml':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>',
   'xl/worksheets/sheet1.xml':`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${sd}</sheetData></worksheet>`,
  };
  return zipSync(Object.fromEntries(Object.entries(f).map(([k,v])=>[k,strToU8(v)])));
}
const unesc=(s:string)=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,(_,d)=>String.fromCharCode(+d)).replace(/&amp;/g,'&');
const textOf=(x:string)=>[...x.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m=>unesc(m[1])).join('');
export function readXlsx(bytes:Uint8Array):Cell[][]{
  const z=unzipSync(bytes);const shared:string[]=[];
  if(z['xl/sharedStrings.xml']) for(const m of strFromU8(z['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(textOf(m[1]));
  const name=Object.keys(z).filter(k=>/^xl\/worksheets\/sheet\d*\.xml$/.test(k)).sort()[0];if(!name) throw new Error('В файле нет листов');
  const rows:Cell[][]=[];
  for(const rm of strFromU8(z[name]).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)){
    const row:Cell[]=[];
    for(const cm of rm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
      const attrs=cm[1],body=cm[2]??'';const ref=/r="([A-Z]+)\d+"/.exec(attrs)?.[1];const t=/t="(\w+)"/.exec(attrs)?.[1];
      let idx=row.length;if(ref){idx=0;for(const ch of ref) idx=idx*26+ch.charCodeAt(0)-64;idx-=1;}
      const v=/<v>([\s\S]*?)<\/v>/.exec(body)?.[1];let val:Cell=null;
      if(t==='s'&&v!=null) val=shared[+v]??null;else if(t==='inlineStr') val=textOf(body);else if(t==='str'&&v!=null) val=unesc(v);else if(v!=null) val=Number(v);
      while(row.length<idx) row.push(null);row[idx]=val;
    }
    rows.push(row);
  }
  return rows;
}
export function parseCsv(text:string):Cell[][]{
  const src=text.replace(/^﻿/,'');const first=src.split(/\r?\n/,1)[0]??'';const sep=(first.match(/;/g)?.length??0)>=(first.match(/,/g)?.length??0)?';':',';
  const rows:Cell[][]=[];let cur:string[]=[],f='',q=false;
  for(let i=0;i<src.length;i++){const c=src[i];
    if(q){if(c==='"'){if(src[i+1]==='"'){f+='"';i++;}else q=false;}else f+=c;continue;}
    if(c==='"') q=true;else if(c===sep){cur.push(f);f='';}else if(c==='\n'||c==='\r'){if(c==='\r'&&src[i+1]==='\n') i++;cur.push(f);f='';if(cur.some(x=>x.trim()))rows.push(cur);cur=[];}else f+=c;}
  cur.push(f);if(cur.some(x=>x.trim())) rows.push(cur);return rows;
}
export interface PriceRow{category:string;name:string;unit:string;price:number}
const H:Record<string,string[]>={category:['категория','раздел','category','группа','розділ'],name:['наименование','название','работа','name','найменування','назва','робота'],unit:['единица','ед','ед.','unit','одиниця','од','од.','ед. изм.'],price:['цена','price','ціна','стоимость','вартість']};
/** Разбор строк прайса: распознаёт заголовок, отклоняет строки с некорректной ценой и сообщает о них. */
export function parsePriceRows(rows:Cell[][]):{items:PriceRow[];errors:string[]}{
  const errors:string[]=[];if(!rows.length) return{items:[],errors:['Файл пуст']};
  const head=rows[0].map(c=>String(c??'').trim().toLowerCase());const idx:Record<string,number>={};
  for(const k of Object.keys(H)) idx[k]=head.findIndex(h=>H[k].includes(h));
  const hasHead=idx.name>=0&&idx.price>=0;if(!hasHead){idx.category=0;idx.name=1;idx.unit=2;idx.price=3;}
  const items:PriceRow[]=[];
  rows.slice(hasHead?1:0).forEach((r,n)=>{const name=String(r[idx.name]??'').trim();if(!name) return;const raw=r[idx.price];const price=typeof raw==='number'?raw:Number(String(raw??'').replace(/[\s ₴грн]/g,'').replace(',','.'));
    if(!Number.isFinite(price)||price<0){errors.push(`Строка ${n+(hasHead?2:1)}: цена «${raw??''}» не распознана`);return;}
    items.push({category:String(idx.category>=0?r[idx.category]??'':'').trim()||'Импорт',name,unit:String(idx.unit>=0?r[idx.unit]??'':'').trim()||'шт',price});});
  return{items,errors};
}
