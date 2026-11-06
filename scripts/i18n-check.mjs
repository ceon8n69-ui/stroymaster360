// Проверка: каждая русская строка интерфейса имеет украинский перевод. --list печатает недостающие.
import ts from 'typescript';import {readFileSync,readdirSync,statSync} from 'node:fs';import {join} from 'node:path';
const walk=d=>readdirSync(d).flatMap(f=>{const p=join(d,f);return statSync(p).isDirectory()?walk(p):[p];});
const files=walk('src').filter(f=>/\.tsx?$/.test(f)&&!f.endsWith('uk.ts')&&!f.endsWith('demo.ts')&&!f.endsWith('i18n.ts'));
const strs=new Set();const cy=/[А-Яа-яЁёЇїІіЄєҐґ]/;
for(const f of files){const sf=ts.createSourceFile(f,readFileSync(f,'utf8'),ts.ScriptTarget.ES2022,true,f.endsWith('x')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 const v=n=>{if((ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n))&&cy.test(n.text)) strs.add(n.text);if(ts.isJsxText(n)&&cy.test(n.text)) strs.add(n.text.trim());ts.forEachChild(n,v);};v(sf);}
const uk=readFileSync('src/ui/uk.ts','utf8');const sf=ts.createSourceFile('uk.ts',uk,ts.ScriptTarget.ES2022,true);const keys=new Set();
const w=n=>{if(ts.isPropertyAssignment(n)&&(ts.isStringLiteral(n.name)||ts.isNoSubstitutionTemplateLiteral(n.name))) keys.add(n.name.text);ts.forEachChild(n,w);};w(sf);
const skip=/^(СТРОЙМАСТЕР 360|stroymaster)|^[^А-Яа-яЁё]*$/;
const miss=[...strs].filter(s=>!keys.has(s)&&!skip.test(s)).sort();
if(process.argv.includes('--list')){console.log(miss.join('\n'));}
console.log(`Строк: ${strs.size}, перевода нет: ${miss.length}`);if(miss.length&&!process.argv.includes('--list')) process.exit(1);
