// Dump, for every operation of every card, the printed text next to what the app parsed it into (compact form).
import fs from 'fs';
import { parseTyped } from '../../src/engine/fx/parse.js';
import { CARDS } from '../../src/engine/cardinfo.js';
import CT from '../../src/data/cardtext.json';
const F = f => !f ? '' : [f.suits && f.suits.join('|'), f.traits && '<' + f.traits.join('|') + '>', f.icons && f.icons.join('|'), f.name && '"' + f.name + '"', f.notTraits && 'non<' + f.notTraits.join('|') + '>', f.notSuits && 'non[' + f.notSuits.join('|') + ']', f.either && 'EITHER'].filter(Boolean).join(' ');
const SKIP = new Set(['op', 'src', 'steps', 'then', 'else', 'cond', 'body', 'opts', 'cost', 'f', 'c', 'k', 'trig']);
function C(c){ if(!c) return ''; if(c.k === 'not') return 'NOT(' + C(c.c) + ')'; if(c.k === 'js') return 'JS"' + c.key + '"'; const extra = Object.entries(c).filter(([k]) => !['k', 'f', 'c', 'text'].includes(k)).map(([k, v]) => k + '=' + JSON.stringify(v)).join(','); return c.k + '(' + [F(c.f), extra, c.text && '"' + c.text + '"'].filter(Boolean).join(';') + ')'; }
function R(n){
  if(!n) return '∅';
  switch(n.op){
    case 'seq': return n.steps.map(R).join(' ; ');
    case 'if': return 'IF ' + C(n.cond) + ' THEN {' + R(n.then) + '}' + (n.else ? ' ELSE {' + R(n.else) + '}' : '');
    case 'may': return 'MAY{' + R(n.body) + '}';
    case 'cost': return 'PAY{' + R(n.cost) + '} TO {' + R(n.then) + '}';
    case 'or': return 'ONE-OF{' + n.opts.map(R).join(' | ') + '}';
    case 'chooseN': return 'CHOOSE' + n.n + '{' + n.opts.map(R).join(' | ') + '}';
    case 'repeat': return 'REPEAT' + n.n + (n.upTo ? 'upTo' : '') + '{' + R(n.body) + '}';
    case 'forEach': return 'FOREACH(' + n.what + (n.max != null ? ' max ' + n.max : '') + '){' + R(n.body) + '}';
    case 'reaction': return 'WHEN[' + JSON.stringify(n.trig) + (n.req ? ' req ' + JSON.stringify(n.req) : '') + '] ' + R(n.body);
    case 'js': return 'JS"' + n.key + '"';
    case 'spend': return 'spend' + JSON.stringify(n.cost);
    default: { const extra = Object.entries(n).filter(([k, v]) => !SKIP.has(k) && v !== false && v !== null && v !== undefined).map(([k, v]) => k + '=' + (typeof v === 'object' ? JSON.stringify(v) : v)).join(','); return n.op + '(' + [F(n.f), extra].filter(Boolean).join(';') + ')' + (n.then ? '→{' + R(n.then) + '}' : '') + (n.body ? '{' + R(n.body) + '}' : ''); }
  }
}
const out = []; let js = 0, tot = 0;
for(const [k, ops] of Object.entries(CT)){ const c = CARDS[k]; if(!c) continue; out.push(`@${k} ${c.n} [${c.suit}] tr=${(c.tr || []).join(',')} sk=${(c.sk || []).join(',')} fo=${c.fo || ''} vp=${c.vp}`);
  for(const o of ops){ if(!o.text) { out.push(`  ${o.t}`); continue; } tot++; const t = parseTyped(o.t, o.text); const r = R(t); if(/^JS"/.test(r) && !/ ; /.test(r)) js++; out.push(`  ${o.t}${o.act ? ' {act}' : ''}: ${o.text}\n    => ${r}`); } }
fs.writeFileSync('test/.out/understand.txt', out.join('\n') + '\n');
console.log(`understand: ${tot} ops, ${js} fully hand-coded -> test/.out/understand.txt`);
