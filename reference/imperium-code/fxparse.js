// Card text compiler: turns the transcribed card text into an effect tree.
// Anything the grammar does not understand becomes a {op:'manual'} step,
// which the player resolves with the manual tools.
const N = { a:1, an:1, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, 1:1, 2:2, 3:3, 4:4, 5:5, 6:6, 7:7, 8:8 };
const num = s => s == null ? 1 : (N[s] ?? (isNaN(+s) ? 1 : +s));
const RESK = { mat:'mat', pop:'pop', progress:'progress', goods:'goods' };
const SECT = /\b(Exhaust|Solstice|Passive|Commerce|Setup|End of [Ss]olstice|Development cost|Profit \(3 \{goods\}\))\s*:\s*/g;

const cache = new Map();
export function compile(text){
  if(!text) return null;
  if(cache.has(text)) return cache.get(text);
  const r = compileRaw(text); cache.set(text, r); return r;
}

export function compileRaw(text){
  let s = text.replace(/[’‘]/g, "'").replace(/Exhaust to choose:/i, 'Exhaust: choose:').replace(/Free Play\./g, 'Free play.').replace(/\baquire\b/g,'acquire').replace(/\s+/g,' ').trim();
  const out = { text: s, play: [], exhaust: null, solstice: null, endSolstice: null, passive: [], commerce: null, profit: null, setup: null, dev: null, flags: {} };
  // split into sections
  const parts = []; let last = 0, lastKey = 'play'; let m;
  SECT.lastIndex = 0;
  while((m = SECT.exec(s))){
    parts.push([lastKey, s.slice(last, m.index)]);
    lastKey = m[1].toLowerCase().replace(/ /g,''); last = m.index + m[0].length;
  }
  parts.push([lastKey, s.slice(last)]);
  for(const [k, body] of parts){
    const b = body.trim(); if(!b) continue;
    if(k === 'developmentcost'){ out.dev = parseDevCost(b); continue; }
    if(k === 'passive'){ out.passive.push(...sentences(b)); continue; }
    if(k === 'setup'){ const ss = sentences(b); out.setup = ss[0]; const rest = ss.slice(1).join(' '); if(rest) out.play.push(...parseBlock(rest, out.flags, 'play')); continue; }
    const stmts = parseBlock(b, out.flags, k);
    if(k === 'play') out.play.push(...stmts);
    else if(k === 'exhaust') out.exhaust = exhaustSection(b, stmts);
    else if(k === 'solstice') out.solstice = stmts;
    else if(k === 'endofsolstice') out.endSolstice = stmts;
    else if(k === 'commerce') out.commerce = stmts;
    else if(k.startsWith('profit')) out.profit = stmts;
  }
  return out;
}

// "when you X, exhaust this card to Y" style triggers
function exhaustSection(b, stmts){
  const t = b.toLowerCase();
  if(/another player plays an? \{attack\}/.test(t)){
    const cost = /move 1 of your \{pop\} to a card in the market/.test(t) ? [{ op:'addMarket', res:'pop', n:1, from:'pool' }] : /pay 1 \{pop\}/.test(t) ? [{ op:'pay', cost:{ pop:1 } }] : [];
    return { trigger:{ on:'attack' }, stmts: cost, text: b, avoid:true };
  }
  let mc = t.match(/^if (you have at least .+?), exhaust this card and (.+)$/);
  if(mc){ const cond = parseCond(b.slice(3, 3 + mc[1].length)); const rest = b.slice(b.length - mc[2].length).replace(/\.$/,'');
    let i = -1; while(cond && (i = rest.indexOf(' to ', i + 1)) >= 0){ const cost = clause(rest.slice(0, i)); const body = clause(rest.slice(i + 4)); if(cost && body) return { stmts:[{ op:'if', cond, then:[{ op:'costTo', cost, then:[body] }] }], text:b }; } }
  if(/^if \{/.test(t) || /^when a card effect requires/.test(t)) return { stmts, text: b };
  const m = t.match(/^(?:when|if) (.+?), (?:you may )?exhaust (?:this card|and recall this card)(?: and (.+?))? to (.+?)\.?$/) || t.match(/^when (.+?), exhaust this card(?: and (.+?))?\. (.+)$/) || t.match(/^(?:when|if) (you gain a card from the market with \{\w+\} on it), ()(double the \{\w+\} gained)\.?$/);
  if(m){
    const trig = parseTrigger(m[1]);
    if(trig){
      const o = b.slice(t.indexOf(m[3]), t.indexOf(m[3]) + m[3].length);
      const extraCost = m[2] ? clause(b.slice(t.indexOf(m[2]), t.indexOf(m[2]) + m[2].length)) : null;
      const body = parseBlock(o, {}, 'exhaust');
      return { trigger: trig, stmts: extraCost ? [{ op:'costTo', cost: extraCost, then: body }] : body, text: b };
    }
    return { trigger: { on:'manual', text: m[1] }, stmts, text: b };
  }
  return { stmts, text: b };
}

export function parseTrigger(t){
  let m;
  t = t.replace(/^you /, '').trim();
  if((m = t.match(/^(?:you )?(acquire|acquire or break through for|break through for)(?: a card| a face-up)?(?: (?:a |an )?((?:\{\w+\}\/?)+))?(?: card)?( in the market with at least 2 resources)?(?: in the market)?$/)))
    return { on:'gain', how: m[1] === 'acquire' ? 'acquire' : m[1] === 'break through for' ? 'bt' : 'any', filter: m[2] ? keysOf(m[2]) : null, minRes: m[3] ? 2 : 0 };
  if((m = t.match(/^(?:you )?return (?:an?|1 or more) \{unrest\}$/))) return { on:'returnUnrest' };
  if((m = t.match(/^acquire \{(\w+)\} or break through for \{(\w+)\}$/))) return { on:'gain', how:'any', filter:[m[1]], minRes:0 };
  if((m = t.match(/^(?:you )?gain a card from the market with \{(\w+)\} on it$/))) return { on:'gain', how:'any', filter:null, minRes:0, marketRes:m[1] };
  if((m = t.match(/^(?:you )?play (?:an? )?((?:\{\w+\}\/?)+)(?: card)?(?: with \{(\w+)\})?(?: without \{(\w+)\})?( from your discard pile)?$/)))
    return { on:'play', filter: keysOf(m[1]), withIcon: m[2] || null, without: m[3] || null, fromDiscard: !!m[4] };
  if((m = t.match(/^(?:you )?take (?:an? )?\{unrest\}$/))) return { on:'takeUnrest' };
  if(t === 'you trade' || t === 'trade') return { on:'trade' };
  if((m = t.match(/^triggering the profit of a \{trade\}$/))) return { on:'profit' };
  if((m = t.match(/^(?:you )?gain \{mat\} from (?:a |an )?\{(\w+)\} in play$/))) return { on:'gainFrom', icon: m[1] };
  if((m = t.match(/^(?:you )?discard or exile a \{gadget\}$/))) return { on:'discardGadget' };
  return null;
}

function parseDevCost(b){
  const cost = {}; const extra = [];
  const [main, ...rest] = b.split(/\.\s*/);
  let dev_freeIf = null;
  for(let part of main.split(/,\s*/)){
    const mf = part.match(/^(.*?) OR free if (.+?) is in play$/i); if(mf){ part = mf[1]; dev_freeIf = mf[2]; }
    const m = part.match(/^\{(\w+)\} x(\d+)$/);
    if(m && RESK[m[1]]) cost[m[1]] = +m[2];
    else if(part.trim()) extra.push(part.trim());
  }
  for(const r of rest) if(r.trim()) extra.push(r.trim());
  const dev = { cost, extra };
  if(dev_freeIf) dev.freeIf = dev_freeIf;
  for(const e of extra){
    let m;
    if(/^take a \{unrest\}$/i.test(e)) dev.takeUnrest = true;
    else if((m = e.match(/^OR free if (.+?) is in play$/i))) dev.freeIf = m[1];
    else if((m = e.match(/^(.+?) must be in play$/i))) dev.needInPlay = [m[1]];
    else if((m = e.match(/^(.+?) and (.+?) must both be in your history$/i))) dev.needHistory = [m[1], m[2]];
    else if((m = e.match(/^Discard (\d) mana$/i))) dev.mana = +m[1];
    else if(/cannot be developed unless it is the last card/i.test(e)) dev.last = true;
    else if((m = e.match(/^Put (\d) mana into legends$/i))) dev.manaLegend = +m[1];
    else dev.manual = (dev.manual ? dev.manual + '; ' : '') + e;
  }
  return dev;
}

export function sentences(b){
  const raw = b.split(/(?<=\.)\s+(?=[A-Z])/).map(x => x.trim()).filter(Boolean);
  const out = [];
  for(const s of raw){
    if(out.length && /^(Take (one|1) of those|Anyone unable|Those that cannot|Otherwise,|For each \{metro\} abandoned this way)/.test(s)) out[out.length-1] += ' ' + s;
    else out.push(s);
  }
  return out;
}

function parseBlock(b, flags, sect){
  const stmts = [];
  for(let s of sentences(b)){
    const t = s.toLowerCase().replace(/\.$/, '');
    // flags
    if(t === 'free play'){ flags.freePlay = true; continue; }
    if(/^free play if (.+) is in play$/.test(t)){ flags.freePlayIf = s.match(/^Free play if (.+) is in play/i)[1]; continue; }
    if(t === 'cannot be played'){ flags.cannotPlay = true; continue; }
    if(t === 'no effect when played'){ flags.noEffect = true; continue; }
    if(/^(this card )?cannot be garrisoned/.test(t)){ flags.noGarrison = true; if(/gained as mana/.test(t)) flags.noMana = true; continue; }
    if(/^cannot be discarded during your clean-up step/.test(t)){ flags.keep = true; continue; }
    if(t === 'put into play when gained'){ flags.intoPlay = true; continue; }
    if(t === 'cannot be abandoned or recalled'){ flags.fixed = true; continue; }
    if(t === 'do not flip your state card'){ continue; }
    if(/^this card is limited to \d garrisoned cards$/.test(t)){ flags.garLimit = 2; continue; }
    if(/^important:/.test(t) || /^remember that/.test(t) || /^multiple players can resolve/.test(t)) continue;
    if(/^(taking this card )?triggers (the )?game end$/.test(t) || t === 'this triggers game end'){ stmts.push({ op:'endGame' }); continue; }
    if(/^when you would gain this card, instead resolve it$/.test(t)) continue;
    let m;
    if((m = s.match(/^(?:Cannot be played unless|Only playable if|Can only be played if) (.+?)\.?$/i))){ flags.requires = parseRequire(m[1]); continue; }
    stmts.push(parseSentence(s.replace(/\.$/, '')));
  }
  return stmts;
}

function parseRequire(o){
  const req = []; const re = /(.+?) (?:is|are) in (your history|play)(?:,?\s*and\s+|$)/gi; let m; let any = false;
  const src = o.replace(/^both /i,'');
  while((m = re.exec(src))){
    any = true;
    const names = m[1].replace(/^both /i,'').split(/,\s*(?:and\s+)?|\s+and\s+/).map(x => x.trim()).filter(Boolean);
    for(const n of names) req.push({ name:n, where: /history/i.test(m[2]) ? 'history' : 'play' });
  }
  return any ? req : [{ text:o }];
}

// ------------------------------------------------------------------
// sentences
export function parseSentence(o){
  const t = o.toLowerCase();
  let m;
  const node = trySentence(o, t);
  if(node && !node.txt) node.txt = o;
  return node || { op:'manual', text:o };
}
function trySentence(o, t){
  let m;
  if(/^then /.test(t)){ o = o.slice(5); t = t.slice(5); }
  if((m = t.match(/^if \{empire\}, and the played \{region\} has \{hunt\}, (.+)$/))){ const b = trySentence(o.slice(o.length - m[1].length), m[1]); if(b) return { op:'if', cond:{ all:[{ state:'empire' }, { last:['hunt'] }] }, then:[b] }; }
  if((m = t.match(/^you may (.+?), and you may (.+)$/))){
    const a = trySentence(o.slice(0, 8 + m[1].length), t.slice(0, 8 + m[1].length)); const b = trySentence(o.slice(o.length - m[2].length - 8), t.slice(t.length - m[2].length - 8));
    if(a && b) return { op:'seq', body:[a, b] };
  }
  if((m = t.match(/^for each (.+?), (.+)$/))){
    const cnt = countExpr(m[1]) || ({ 'card discarded':{ kind:'var', v:'discarded' }, '{progress} paid':{ kind:'var', v:'paid' }, 'card exiled this way':{ kind:'var', v:'exiled' }, '{region} abandoned':{ kind:'var', v:'abandoned' } })[m[1]];
    const body = trySentence(o.slice(o.length - m[2].length), m[2]);
    if(cnt && body) return { op:'repeat', per:cnt, body:[body] };
  }
  if((m = t.match(/^(you may )?choose up to (\w+) times?: (.+)$/))){
    const opts = splitOr(o.slice(o.length - m[3].length));
    const n = { op:'choose', times: num(m[2]), upTo:true, opts: opts.map(x => optNode(x)) };
    return m[1] ? { op:'may', body:[n] } : n;
  }
  if((m = t.match(/^choose for each \{(\w+)\}, \{(\w+)\}, and \{(\w+)\} you have in play: (.+)$/))){
    const opts = splitOr(o.slice(o.length - m[4].length));
    return { op:'choose', timesPer: { icons:[m[1],m[2],m[3]] }, opts: opts.map(x => optNode(x)) };
  }
  if((m = t.match(/^(you may )?choose(?: 2 \{region\} you have in play)?:? (.+)$/)) && /^(you may )?choose[: ]/.test(t) && !/^choose 2 \{region\}/.test(t)){
    const body = o.slice(o.length - m[2].length);
    const opts = splitOr(body);
    if(opts.length >= 2){
      const n = { op:'choose', opts: opts.map(x => optNode(x)) };
      return m[1] ? { op:'may', body:[n] } : n;
    }
  }
  // implicit choice without "choose": "gain 1 {progress} OR return an {unrest} from your discard pile"
  if(/ OR /.test(o) && !/^(if|you may)/i.test(t)){
    const opts = splitOr(o);
    if(opts.length >= 2 && opts.every(x => trySentence(x, x.toLowerCase()))) return { op:'choose', opts: opts.map(x => optNode(x)) };
  }
  if((m = t.match(/^if you do, (.+)$/))) return { op:'if', cond:{ did:true }, then:[parseSentence(o.slice(o.length - m[1].length))] };
  // If {barb}, X. If {empire}, Y (inside one sentence with ;)
  if((m = t.match(/^if \{(\w+)\},? (.+?)[;,] if \{(\w+)\},? (.+)$/))){
    const a = o.slice(t.indexOf(m[2]), t.indexOf(m[2]) + m[2].length), b = o.slice(o.length - m[4].length);
    return { op:'seq', body:[ { op:'if', cond:{ state:m[1] }, then:[parseSentence(a)] }, { op:'if', cond:{ state:m[3] }, then:[parseSentence(b)] } ] };
  }
  if((m = t.match(/^if \{(\w+)\},? (.+)$/))) return { op:'if', cond:{ state:m[1] }, then:[parseSentence(o.slice(o.length - m[2].length))] };
  if((m = t.match(/^if (.+?), (.+)$/))){
    const cond = parseCond(o.slice(3, 3 + m[1].length));
    if(cond) return { op:'if', cond, then:[parseSentence(o.slice(o.length - m[2].length))] };
  }
  if((m = t.match(/^you may (.+)$/))){
    const inner = clause(o.slice(8));
    if(inner) return { op:'may', body:[inner] };
    const s2 = trySentence(o.slice(8), t.slice(8)); if(s2) return { op:'may', body:[s2] };
    return null;
  }
  if((m = t.match(/^all players may (.+)$/)) || (m = t.match(/^each player may (.+)$/))){
    const inner = clause(o.slice(o.length - m[1].length));
    if(inner) return { op:'seq', body:[ { op:'may', body:[inner], countAs:'players' }, botPart(m[1], true) ].filter(Boolean) };
  }
  return clause(o);
}
function optNode(x){
  const t = x.toLowerCase().trim();
  const n = trySentence(x.trim(), t);
  return { label: x.trim(), body: n ? [n] : [{ op:'manual', text:x.trim() }] };
}
function splitOr(o){
  let parts = o.split(/\s+OR\s+/);
  if(parts.length < 2) parts = o.split(/,?\s+or\s+(?=(?:gain|draw|pay|discard|take|return|put|acquire|break|recall|abandon|exile|move|free|trade|look|place|find|develop|if|garrison|add|swap|steal|abandon|convert))/i);
  return parts.map(p => p.trim().replace(/^choose:\s*/i,'').replace(/,$/,'')).filter(Boolean);
}
function parseCond(o){
  const t = o.toLowerCase(); let m;
  if((m = t.match(/^you have (?:a|an|at least (\d+)) \{(\w+)\} in play$/))) return { have: m[2], n: +(m[1]||1) };
  if((m = t.match(/^you have at least (\d) mana$/))) return { mana: +m[1] };
  if((m = t.match(/^there is a card garrisoned here$/))) return { garHere: true };
  if((m = t.match(/^there is no card garrisoned here$/))) return { noGarHere: true };
  if((m = t.match(/^there are at least (\d) \{(\w+)\} garrisoned here$/))) return { garHere: true, n:+m[1], key:m[2] };
  if((m = o.match(/^(.+?) is in (your history|play)$/i)) && !/^(it|the|that|this)/i.test(m[1])) return { req: [{ name:m[1].replace(/^both /i,''), where: /history/i.test(m[2]) ? 'history' : 'play' }] };
  if((m = o.match(/^both (.+?) and (.+?) are in play$/i))) return { req: [{ name:m[1], where:'play' }, { name:m[2], where:'play' }] };
  if((m = t.match(/^the game end has (not )?been triggered$/))) return { endTriggered: !m[1] };
  if((m = t.match(/^the \{fame\} deck is empty$/))) return { fameEmpty: true };
  if((m = t.match(/^(?:it|the card|the played \{region\}|the abandoned card) (?:was a|was an|has|had|is a|is an) \{(\w+)\}(?:\/\{(\w+)\})*$/))) return { last: keysOf(t.slice(t.indexOf('{'))) };
  if((m = t.match(/^it has \{(\w+)\}(?:\/\{(\w+)\})?$/))) return { last: keysOf(t.slice(t.indexOf('{'))) };
  if((m = t.match(/^the abandoned card has no \{(\w+)\}$/))) return { lastNot: [m[1]] };
  if((m = t.match(/^the card was a (.+)$/))) return { last: keysOf(m[1]) };
  if((m = t.match(/^it was ((?:\{\w+\}\/?)+)$/))) return { last: keysOf(m[1]) };
  if((m = t.match(/^you have zero cards in your hand/))) return { emptyHand: true };
  if((m = t.match(/^neither of them are$/))) return { none: ['Aban','Atar'] };
  if((m = o.match(/^the other copy of (.+?) is in your discard pile$/i))) return { inDiscard: m[1] };
  if((m = t.match(/^you have returned a \{unrest\} from your hand this turn$/))) return { returnedHand: true };
  if((m = t.match(/^you have at least (\d) long walls in play$/))) return { namedCount: 'Long Walls', n: +m[1] };
  if((m = t.match(/^\{empire\}, and the played \{region\} has \{hunt\}$/))) return { all:[{ state:'empire' }, { last:['hunt'] }] };
  return null;
}

// a clause can be "X to Y", "X and Y", "X, then Y" or an atom
function clause(o){
  const r = clause0(o);
  if(r && !r.txt) r.txt = o.trim().replace(/\.$/,'');
  return r;
}
function clause0(o){
  o = o.trim().replace(/\.$/,'');
  const t = o.toLowerCase();
  let a = atom(o, t); if(a) return a;
  // "X to Y" (cost to effect)
  let idx = -1;
  while((idx = t.indexOf(' to ', idx + 1)) >= 0){
    const L = o.slice(0, idx), R = o.slice(idx + 4);
    const cost = costClause(L);
    if(!cost) continue;
    let then = clause(R) || (/^choose/i.test(R) ? trySentence(R, R.toLowerCase()) : null);
    if(!then){ const rr = R.toLowerCase(); if(rr.startsWith('choose: ') || rr.startsWith('choose ')) then = trySentence(R, rr); }
    if(then) return { op:'costTo', cost, then:[then] };
  }
  // conjunctions
  for(const sep of [', then ', ' and then ', ', and ', ' and ', ', ']){
    let i = -1;
    while((i = t.indexOf(sep, i + 1)) >= 0){
      const L = o.slice(0, i), R = o.slice(i + sep.length);
      const l = clause(L); if(!l) continue;
      const r = clause(R) || (R.toLowerCase().startsWith('you may ') ? trySentence(R, R.toLowerCase()) : null) || (/^choose/i.test(R) ? trySentence(R, R.toLowerCase()) : null) || (/^if /i.test(R) ? trySentence(R, R.toLowerCase()) : null);
      if(r) return { op:'seq', body:[l, r] };
    }
  }
  return null;
}
function costClause(o){
  const t = o.toLowerCase().trim();
  if(/^(pay|discard|take|return|abandon|recall|place|put|spend|exile|garrison|sink|move|gain 1 mana|gain 1 mana|draw|free play|look|add|reveal|declare|swap|remove|find|recall|give)/.test(t)){
    return clause(o);
  }
  return null;
}

// ------------------------------------------------------------------
// atoms
const TOK = '\\{\\w+\\}';
const KEYS = `(?:${TOK}(?:\\/${TOK})*)`;
export function keysOf(s){ return (s.match(/\{(\w+)\}/g) || []).map(x => x.slice(1,-1)); }
function filterOf(s){
  // "a {unciv}/{civ} with {pop} on it", "{region} with {river}", "a card", "{inplay} (not a {region})", "exiled {region}"
  s = s.trim().replace(/^(a|an|any|the|one|1)\s+/i,'');
  const f = { keys:null };
  let m;
  if((m = s.match(/\s*\(not (?:a |an )?(.+?)\)$/i))){ f.not = keysOf(m[1]); if(!f.not.length) f.notName = m[1]; s = s.slice(0, m.index); }
  if((m = s.match(/\s+(?:that has|with) \{(\w+)\} on it$/i))){ f.res = m[1]; s = s.slice(0, m.index); }
  if((m = s.match(/\s+with at least 1 garrisoned card$|\s+with garrisoned card\(s\)$/i))){ f.garrisoned = true; s = s.slice(0, m.index); }
  if((m = s.match(/\s+with no other garrisoned cards$/i))){ f.noGarrison = true; s = s.slice(0, m.index); }
  if((m = s.match(/\s+with (?:a |an )?(?:garrisoned )?\{(\w+)\}(?: garrisoned)?$/i)) && /garrison/i.test(m[0])){ f.garHas = m[1]; s = s.slice(0, m.index); }
  if((m = s.match(/\s+with ((?:\{\w+\}\/?)+)$/i))){ f.icon = keysOf(m[1]); s = s.slice(0, m.index); }
  if((m = s.match(/\s+without \{(\w+)\}$/i))){ f.without = m[1]; s = s.slice(0, m.index); }
  if((m = s.match(/^exiled\s+/i))){ f.exiled = true; s = s.slice(m[0].length); }
  if((m = s.match(/^face-up\s+/i))){ s = s.slice(m[0].length); }
  s = s.replace(/\s+card(s)?$/i,'').replace(/^card(s)?$/i,'');
  if(!s) return f;
  const ks = keysOf(s);
  if(ks.length && s.replace(/\{\w+\}|\/|\s|or|and|,/gi,'') === '') { f.keys = ks; return f; }
  return null;
}


function special(o, t){
  let m;
  if((m = t.match(/^draw (\d) cards and discard one of them$/))) return { op:'drawDiscard', n:+m[1], k:1 };
  if(t === 'the owner of this card may draw a card') return { op:'ownerDraw' };
  if((m = t.match(/^look at the top (\d) cards of the main deck and free play one of them$/))) return { op:'mainLookFreePlay', n:+m[1] };
  if(t === 'resolve the commerce effect of a {trade} any player other than you has in play') return { op:'foreignCommerce' };
  if((m = t.match(/^pay (\d) \{goods\} to flip this card \(\{exhaust\} stays\)$/))) return { op:'costTo', cost:{ op:'pay', cost:{ goods:+m[1] } }, then:[{ op:'flipMerchant' }] };
  if((m = t.match(/^flip (?:this card|it)$/))) return { op:'flipSelf' };
  if((m = t.match(/^double the \{(\w+)\} gained$/))) return { op:'doubleGained', res:m[1] };
  if(t === 'force each other player to take a {unrest}') return { op:'bot', act:'unrest' };
  if((m = t.match(/^any player you give a \{(\w+)\} also takes (?:a |an )?\{unrest\}$/))) return { op:'if', cond:{ lastGivenKey:m[1] }, then:[{ op:'bot', act:'unrest' }] };
  if((m = t.match(/^(?:gain an additional|also gain (\d+)) \{(\w+)\}$/))) return { op:'gain', res:{ [m[2]]: +(m[1]||1) } };
  if(t === 'abandon this card, returning any garrisoned {unrest}') return { op:'seq', body:[{ op:'returnUnrest', n:99, upTo:true, from:'garHere', all:true }, { op:'selfTo', dest:'discard', verb:'abandon' }] };
  if((m = t.match(/^sink (a|an) card from your (hand|discard pile)$/))) return { op:'move', from: m[2] === 'hand' ? 'hand' : 'discard', n:1, dest:'flooded' };
  if(t === 'sink this card and a {region} in play') return { op:'seq', body:[{ op:'inplay', verb:'sink', n:1, filter:{ keys:['region'] } }, { op:'selfTo', dest:'flooded' }] };
  if(t === 'trigger king of kings') return { op:'kok' };
  if((m = o.match(/^[Ff]ind (.+?) \(including from in play\),? and put it and this card into your history$/))) return { op:'seq', body:[{ op:'find', what:{ name:m[1], inPlay:true }, dest:'history' }, { op:'selfTo', dest:'history' }] };
  if((m = o.match(/^[Ff]ind (.+?) \(including from in play\) and exile it$/))) return { op:'find', what:{ name:m[1], inPlay:true }, dest:'exile' };
  if((m = o.match(/^[Ff]ind (.+?) and free play it \(ignoring \{empire\}\/\{barb\}\)$/))){ const ks = (m[1].match(/\{(\w+)\}/g)||[]).map(x=>x.slice(1,-1)); return { op:'find', what: ks.length ? { keys:ks } : { name:m[1] }, dest:'freePlay', ignoreState:true }; }
  if((m = o.match(/^[Ff]ind (Graal) in your discard pile or draw deck and exile this card$/))) return { op:'seq', body:[{ op:'find', what:{ name:'Graal', zones:['discard','deck'] }, dest:'hand' }, { op:'selfTo', dest:'exile' }] };
  if((m = o.match(/^[Pp]ut ([A-Z][\w' ]+?) into your history$/))) return { op:'namedTo', name:m[1], dest:'history' };
  if((m = o.match(/^[Ff]ree play ([A-Z][\w' ()]+)$/))) return { op:'freePlay', filter:{ keys:null, name:m[1] }, from:'hand' };
  if((m = o.match(/^abandon this card unless both (.+?) and (.+?) are in play$/i))) return { op:'if', cond:{ notReq:[{ name:m[1], where:'play' }, { name:m[2], where:'play' }] }, then:[{ op:'selfTo', dest:'discard', verb:'abandon' }] };
  if((m = t.match(/^gain (?:1|a) mana(?: from your (hand or discard pile|hand|discard pile))?$/))) return { op:'garrison', n:1, from: !m[1] ? 'handOrDiscard' : m[1] === 'hand' ? 'hand' : m[1] === 'discard pile' ? 'discard' : 'handOrDiscard', host:'Mana', mana:true };
  if(t === 'gain this card as mana') return { op:'garrisonSelfUnder', host:'Mana' };
  if((m = t.match(/^discard (\d) mana$/))) return { op:'manaOut', n:+m[1], dest:'discard' };
  if((m = t.match(/^put (\d) mana into legends$/))) return { op:'manaOut', n:+m[1], dest:'legends' };
  if(t === 'draw a card from your discard pile for every 3 mana you have') return { op:'fetchMana' };
  if((m = t.match(/^pay up to (\d) \{(\w+)\}$/))) return { op:'payUpTo', res:m[2], n:+m[1] };
  if((m = t.match(/^exile a card \(not a \{(\w+)\}\) garrisoned here$/))) return { op:'exileGarrison', not:[m[1]] };
  if((m = t.match(/^exile (1|a|an) \{(\w+)\} you have in play$/))) return { op:'inplay', verb:'exile', n:1, filter:{ keys:[m[2]] } };
  if((m = t.match(/^move (\d) \{(\w+)\} to your power card$/))) return { op:'addSelf', res:m[2], n:+m[1], from:'pool', host:'power' };
  if((m = t.match(/^recall a \{(\w+)\} garrisoned here$/))) return { op:'fetch', from:'garrison', host:'this', n:1, keys:[m[1]], dest:'hand' };
  if((m = t.match(/^take (?:a |an )?\{unrest\} to gain 1 \{progress\} per garrisoned \{knight\}$/))) return { op:'costTo', cost:{ op:'takeUnrest', n:1 }, then:[{ op:'gain', res:{ progress:1 }, per:{ kind:'garKnight' } }] };
  if((m = o.match(/^(?:[Yy]ou MAY )?[Rr]eturn ([A-Z][\w' ]+?) from your discard pile to the top of your deck$/))) return { op:'move', from:'discard', n:1, name:m[1], dest:'deckTop' };
  if((m = t.match(/^place (?:a|an) \{(\w+)\} on (?:the )?top of your (?:draw )?deck$/))) return { op:'move', from:'hand', n:1, keys:[m[1]], dest:'deckTop' };
  if((m = t.match(/^add (\d|a|an) \{(\w+)\}(?:\/\{(\w+)\})? to your ceremony card$/))) return { op:'addSelf', res:m[2], alt:m[3]||null, n:num(m[1]), from:'supply', host:'ceremony' };
  if((m = t.match(/^take 2 \{unrest\} and put 1 of them into your history$/))) return { op:'seq', body:[{ op:'takeUnrest', n:2 }, { op:'move', from:'hand', n:1, keys:['unrest'], dest:'history' }] };
  if((m = t.match(/^put a ((?:\{\w+\}\/?)+) from exile to the bottom of the main deck$/))) return { op:'exileToMain', keys: keysOf(m[1]) };
  if((m = t.match(/^gain (\d) \{(\w+)\} per \{(\w+)\} and per card in your development area$/))) return { op:'gain', res:{ [m[2]]:+m[1] }, per:{ kind:'inplay', keys:[m[3]], plusDev:true } };
  if((m = t.match(/^gain (\d) additional \{(\w+)\}$/))) return { op:'gain', res:{ [m[2]]:+m[1] } };
  if(t === 'abandon {ocean}') return { op:'inplay', verb:'abandon', n:1, filter:{ keys:['ocean'] } };
  if(t === 'gain 1 mana and 1 {goods}') return { op:'seq', body:[{ op:'garrison', n:1, from:'handOrDiscard', host:'Mana', mana:true }, { op:'gain', res:{ goods:1 } }] };
  if((m = t.match(/^abandon a garrisoned \{(\w+)\}$/))) return { op:'abandonGarrisoned', keys:[m[1]] };
  if(t === 'develop, then draw the developed card from your discard pile') return { op:'develop', toHand:true };
  if(t === 'pay any amount of {mat} to garrison an equal number of {unrest} here') return { op:'payAnyGarrison' };
  if(t === 'you may free play one of them' || t === 'free play one of them') return { op:'freePlayDrawn' };
  if(t === 'flip this card then draw a card') return { op:'seq', body:[{ op:'flipState' }, { op:'draw', n:1, allowIsle:true }] };
  if((m = t.match(/^exile a \{(\w+)\} you have in play or from your hand$/))) return { op:'exileFromAny', keys:[m[1]] };
  if(t === 'discard a {gadget} to break through for a matching suited card') return { op:'costTo', cost:{ op:'discard', n:1, filter:{ keys:['gadget'] } }, then:[{ op:'gainCard', how:'bt', matchLast:true, filter:{ keys:null } }] };
  if(t === 'swap a {gadget} from your hand with a matching suited card (not a {gadget}) in the market') return { op:'swapGadget' };
  if(t === 'convert any {progress} gained to {pop}') return { op:'convertGained' };
  if(t === 'for the rest of the turn, when you acquire a card you may immediately free play the {unrest} taken') return { op:'turnFlag', flag:'brave' };
  if(t === 'then abandon this card to swap a card from your hand with the top of your nation deck') return { op:'costTo', cost:{ op:'selfTo', dest:'discard', verb:'abandon' }, then:[{ op:'swapNation', n:1 }] };
  if(t === 'swap a card (not a {unrest}) from your hand with one of them') return { op:'swapNation', n:2, not:['unrest'] };
  if(t === 'reveal your hand, draw deck, and discard pile and put all {attack} and this card into your history') return { op:'ashoka' };
  if(t === 'take the top {fame} card when developed') return { op:'noop', note:'devFame' };
  if(t === 'exile all cards (except {unrest} and {chaos}) from your hand') return { op:'exileHandExcept', not:['unrest','chaos'] };
  if(t === 'for each card exiled this way, draw a card and choose: return a {unrest} or gain 1 {progress}') return { op:'repeat', per:{ kind:'var', v:'exiled' }, body:[{ op:'draw', n:1 }, { op:'choose', opts:[{ label:'Return an {unrest}', body:[{ op:'returnUnrest', n:1, from:'any' }] }, { label:'Gain 1 {progress}', body:[{ op:'gain', res:{ progress:1 } }] }] }] };
  if(t === 'both') return { op:'seq', body:[{ op:'draw', n:1 }, { op:'returnUnrest', n:1, from:'discard' }] };
  return null;
}

function atom(o, t){
  const sp = special(o, t); if(sp) return sp;
  let m;
  const R = r => RESK[r] ? r : null;
  // --- gain resources
  if((m = t.match(/^gain (\d+) \{(mat|pop|progress|goods)\}((?:,? and \d+ \{(?:mat|pop|progress|goods)\})*)(?: from this card)?$/))){
    const g = { [m[2]]: +m[1] }; for(const x of (m[3].match(/\d+ \{\w+\}/g) || [])){ const [n, r] = x.split(' '); g[r.slice(1,-1)] = (g[r.slice(1,-1)]||0) + +n; }
    if(/from this card$/.test(t)) return { op:'takeFromSelf', res: m[2], n: +m[1] };
    return { op:'gain', res: g };
  }
  if((m = t.match(/^gain (\d+) \{(mat|pop|progress|goods)\}((?: and \d+ \{(?:mat|pop|progress|goods)\})*)(?: additional)? (?:per|for each) (.+?)(?: \(max (\d+)\))?$/)) || (m = t.match(/^gain (\d+) additional \{(mat|pop|progress|goods)\}()() per (.+?)$/))){
    const g = { [m[2]]: +m[1] }; for(const x of ((m[3]||'').match(/\d+ \{\w+\}/g) || [])){ const [n, r] = x.split(' '); g[r.slice(1,-1)] = +n; }
    const per = m[4] || m[5];
    const cnt = countExpr(per); if(cnt) return { op:'gain', res: g, per: cnt, max: m[5] && m[4] ? +m[5] : null };
  }
  if((m = t.match(/^gain (\d+) \{(\w+)\} for each of these icons you have at least 1 of in play: (.+)$/))) return { op:'gain', res:{ [m[2]]: +m[1] }, per:{ kind:'iconsAny', icons: keysOf(m[3]) } };
  if((m = t.match(/^gain (\d+) \{(mat|pop|progress|goods)\} and (\d+) \{(mat|pop|progress|goods)\} for each of these icons you have at least 1 of in play: (.+)$/))) return { op:'gain', res:{ [m[2]]: +m[1], [m[4]]: +m[3] }, per:{ kind:'iconsAny', icons: keysOf(m[5]) } };
  if((m = t.match(/^gain (\d+) \{(mat|pop|progress|goods)\} for each \{(\w+)\} you have in play$/))) return { op:'gain', res:{ [m[2]]: +m[1] }, per:{ kind:'inplay', keys:[m[3]] } };
  if((m = t.match(/^gain (\d+) \{(\w+)\}\/\{(\w+)\}$/))) return { op:'choose', opts:[ { label:`Gain ${m[1]} {${m[2]}}`, body:[{ op:'gain', res:{ [m[2]]:+m[1] } }] }, { label:`Gain ${m[1]} {${m[3]}}`, body:[{ op:'gain', res:{ [m[3]]:+m[1] } }] } ] };
  if((m = t.match(/^gain (an?|\d+) (?:additional )?actions?$/))) return { op:'action', n: num(m[1]) };
  if((m = t.match(/^gain (\d+|an?) \{exhaust\} per (.+)$/))){ const c = countExpr(m[2]); if(c) return { op:'exhToken', n: num(m[1]), per:c }; }
  if((m = t.match(/^(?:gain (\d+|an?) \{exhaust\}|return (an?|1) \{exhaust\} to your state card)$/))) return { op:'exhToken', n: num(m[1]||m[2]) };
  if((m = t.match(/^return (?:an?|1) \{exhaust\} from (?:a|your) \{merchant\}(?: you have in play)? to your state card$/))) return { op:'exhFromMerchant' };
  if((m = t.match(/^convert (\d+) \{progress\} into (\d+) \{pop\}(?: per \{region\} you have in play)?$/))) return { op:'convert', n: /per/.test(t) ? null : +m[1], per: /per/.test(t) ? countExpr('{region} you have in play') : null };
  // --- draw
  if((m = t.match(/^draw (a|an|one|\d+|up to \d+) cards?(?:,? if able)?$/))){ const up = /up to/.test(m[1]); return { op:'draw', n: num(m[1].replace('up to ','')), upTo: up, ifAble: /if able/.test(t) || up }; }
  if((m = t.match(/^draw (a|\d+) cards? per (.+?)(?: \(max (\d+)\))?$/))){ const c = countExpr(m[2]); if(c) return { op:'draw', n: num(m[1]), per:c, max: m[3] ? +m[3] : null }; }
  if((m = t.match(/^draw (?:a|an|one|1) card per (.+?)(?: \(including this one\))?$/))){ const c = countExpr(m[1]); if(c) return { op:'draw', n:1, per:c }; }
  if((m = t.match(/^draw (a|an|\d+|up to \d+) (card|cards|card of your choice|(?:\{\w+\}(?:\/\{\w+\})*|\{\w+\} or \{\w+\}))(?: \(not (?:a |an )?\{(\w+)\}\))? from your (discard pile|discard|history|deck or your discard pile|deck and\/or discard pile)(?: and place it on (?:the )?top of your (?:draw )?deck)?$/))){
    const keys = /\{/.test(m[2]) ? keysOf(m[2]) : null;
    const from = m[4].startsWith('deck') ? 'deckOrDiscard' : m[4].startsWith('discard') ? 'discard' : 'history';
    return { op:'fetch', from, n: num(m[1].replace('up to ','')), upTo: /up to/.test(m[1]), keys, not: m[3] ? [m[3]] : null, dest: /top of your/.test(t) ? 'deckTop' : 'hand' };
  }
  if((m = t.match(/^draw (?:a|an) (card|\{\w+\}) garrisoned (?:here|in ([^,]+?)|under your ([^,]+?))$/)) && !/ and | to /.test((m[2]||'')+(m[3]||''))) return { op:'fetch', from:'garrison', host: (m[3] && /merchant/.test(m[3])) ? 'merchant' : (m[2] || m[3] || 'this'), n:1, keys: m[1] === 'card' ? null : keysOf(m[1]), dest:'hand' };
  if((m = t.match(/^draw (?:a|an) card \(not a \{gadget\}\) garrisoned here$/))) return { op:'fetch', from:'garrison', host:'this', n:1, not:['gadget'], dest:'hand' };
  if((m = t.match(/^(?:take|draw|gain) the top \{fame\} card$/))) return { op:'fame' };
  if((m = t.match(/^draw the active quest into your hand$/))) return null;
  if((m = t.match(/^draw the top card of your deck,? if able,? and choose: (.+)$/))) return { op:'topCardChoice' };
  // --- discard
  if((m = t.match(/^discard (a|an|one|\d+|any number of) (cards?|\{\w+\}(?:\/\{\w+\})*)(?: \((not (?:a |an )?.+?)\))?$/))){
    const any = /any number/.test(m[1]);
    const f = m[2].startsWith('card') ? { keys:null } : { keys: keysOf(m[2]) };
    if(m[3]){ const nk = keysOf(m[3]); if(nk.length) f.not = nk; else f.notName = m[3].replace(/^not (a |an )?/,''); }
    return { op:'discard', n: any ? 99 : num(m[1]), upTo: any, filter: f };
  }
  if((m = t.match(/^discard (?:a|an) \{(\w+)\} and pay (\d+) \{(\w+)\}$/))) return { op:'seq', body:[ { op:'discard', n:1, filter:{ keys:[m[1]] } }, { op:'pay', cost:{ [m[3]]: +m[2] } } ] };
  if((m = t.match(/^discard the top card of your nation deck$/))) return { op:'nationTopTo', dest:'discard' };
  if((m = t.match(/^put the top card of your nation deck into your discard pile$/))) return { op:'nationTopTo', dest:'discard' };
  if((m = t.match(/^discard your hand$/))) return { op:'discardHand' };
  // --- pay / spend
  if((m = t.match(/^pay (\d+) \{(mat|pop|progress|goods)\}((?:,? and \d+ \{(?:mat|pop|progress|goods)\})*)(?: to (?:that player|the supply))?$/))){
    const c = { [m[2]]: +m[1] }; for(const x of (m[3].match(/\d+ \{\w+\}/g) || [])){ const [n, r] = x.split(' '); c[r.slice(1,-1)] = (c[r.slice(1,-1)]||0) + +n; }
    return { op:'pay', cost: c };
  }
  if((m = t.match(/^pay (\d+) \{(\w+)\} from (?:here|zemi)$/))) return { op:'payFromCard', res:m[2], n:+m[1], host: /zemi/.test(t) ? 'Zemi' : 'this' };
  if((m = t.match(/^pay all \{(\w+)\} from here \(minimum (\d+)\)$/))) return { op:'payAllFromSelf', res:m[1], min:+m[2] };
  if((m = t.match(/^pay all your \{(\w+)\} \(minimum (\d+)\)$/))) return { op:'payAll', res:m[1], min:+m[2] };
  if((m = t.match(/^remove all \{(\w+)\}(?: here| on this card)? \(minimum (\d+)\)(?: on this card)?$/))) return { op:'payAllFromSelf', res:m[1], min:+m[2] };
  if((m = t.match(/^spend (an|1|2|\d+) actions?$/))) return { op:'spendAction', n: num(m[1]) };
  if((m = t.match(/^pay (\d+) \{(\w+)\} and spend (?:an|1) action$/))) return { op:'seq', body:[{ op:'pay', cost:{ [m[2]]:+m[1] } }, { op:'spendAction', n:1 }] };
  // --- unrest
  if((m = t.match(/^take (a|an|\d+)? ?\{unrest\}(?: and place it on (?:the )?top of your deck)?$/))) return { op:'takeUnrest', n: num(m[1]), dest: /top of your deck/.test(t) ? 'deckTop' : 'hand' };
  if((m = t.match(/^take a \{unrest\} and discard it$/))) return { op:'takeUnrest', n:1, dest:'discard' };
  if((m = t.match(/^return (a|an|1|up to \d+|any number of|\d+) \{unrest\}(?: (?:card)?s?)?(?: from your (hand or discard pile|hand or discard|discard pile|discard|hand))?$/))){
    const k = m[1]; const from = !m[2] ? 'any' : m[2].startsWith('hand or') ? 'any' : m[2].startsWith('discard') ? 'discard' : 'hand';
    return { op:'returnUnrest', n: /any number/.test(k) ? 99 : num(k.replace('up to ','')), upTo: /up to|any number/.test(k), from };
  }
  if((m = t.match(/^return (\d) \{unrest\} garrisoned here$/))) return { op:'returnUnrest', n:+m[1], from:'garHere' };
  if((m = t.match(/^return a \{unrest\} garrisoned (?:here|in (\w+))$/))) return { op:'returnUnrest', n:1, from:'garHere', host: m[1] || 'this' };
  if((m = t.match(/^return (\d) \{unrest\} from your discard pile$/))) return { op:'returnUnrest', n:+m[1], from:'discard' };
  // --- acquire / break through
  if((m = t.match(/^acquire (?:a card in the market|a card) (?:that has|with) \{(\w+)\} on it(?: and place it on (?:the )?top of your deck)?$/))) return { op:'gainCard', how:'acquire', filter:{ keys:null, res:m[1] }, dest: /top of your deck/.test(t) ? 'deckTop' : null };
  if((m = t.match(/^acquire a card in slot #1 or #2 of the market$/))) return { op:'gainCard', how:'acquire', filter:{ keys:null, slots:[0,1] } };
  if((m = t.match(/^acquire up to (\d) exiled (.+)$/))){ const f = filterOf(m[2]); if(f){ f.exiled = true; f.onlyExiled = true; return { op:'gainCard', how:'acquire', filter:f, times:+m[1], upTo:true }; } }
  if((m = t.match(/^(acquire|break through for|break through) (?:a |an )?(.+?)( twice| up to 2 times)?(?:,? \(?(?:including from exiled cards|you may choose an exiled card)\)?)?( twice)?(?: and (?:immediately )?free play it(?: immediately)?| and place it into your discard pile| and gain it as mana)?$/))){
    let fs = m[2].replace(/,? (?:\()?(?:including from exiled cards|you may choose an exiled card)\)?/,'').replace(/ twice$/,'');
    let f = null;
    if(/^(?:the )?top card of the main deck$/.test(fs)) f = { keys:null, mainTop:true };
    else if(/^\{starvp\}( card)?$/.test(fs)) f = { keys:null, starVP:true };
    else if(/^exiled card(?: \(not a \{knight\}\))?$/.test(fs)) f = { keys:null, exiled:true, onlyExiled:true, not: /knight/.test(fs) ? ['knight'] : null };
    else f = filterOf(fs);
    if(f){
    if(/including from exiled|you may choose an exiled/.test(t)) f.exiled = true;
    if(f.exiled && /exiled /.test(m[2])) f.onlyExiled = true;
    const how = m[1] === 'acquire' ? 'acquire' : 'bt';
    const g = { op:'gainCard', how, filter:f, times: (m[3]||m[4]) ? 2 : 1 };
    if(/free play it/.test(t)) g.then = 'freePlay';
    if(/place it into your discard pile/.test(t)) g.dest = 'discard';
    if(/gain it as mana/.test(t)) g.then = 'mana';
    return g;
  }}
  if((m = t.match(/^acquire (\{\w+\}) again$/))) return { op:'gainCard', how:'acquire', filter:{ keys: keysOf(m[1]) } };
  if((m = t.match(/^acquire \{unciv\} and acquire \{civ\}$/))) return { op:'seq', body:[{ op:'gainCard', how:'acquire', filter:{ keys:['unciv'] } }, { op:'gainCard', how:'acquire', filter:{ keys:['civ'] } }] };
  // --- market
  if((m = t.match(/^exile (a|an|\d+) cards? from the market(, then exile another card from the market)?$/))) return { op:'exileMarket', n: m[2] ? 2 : num(m[1]) };
  if((m = t.match(/^exile (\d+|a) cards? from your history$/))) return { op:'exileFrom', from:'history', n: num(m[1]) };
  if((m = t.match(/^exile a card from your hand \(not an? \{unrest\}\)$/))) return { op:'exileFrom', from:'hand', n:1, not:['unrest'] };
  if((m = t.match(/^exile this card$/)) || t === 'exile it') return { op:'selfTo', dest:'exile' };
  if((m = t.match(/^exile the top card of the \{fame\} deck(?: \(not king of kings\))?$/))) return { op:'exileFameTop' };
  if((m = t.match(/^(?:add|place|move) (\d+|an?) \{(\w+)\}(?: from the supply)? (?:to|on) a card in the market$/))) return { op:'addMarket', res:m[2], n: num(m[1]), from: /^move/.test(t) ? 'pool' : 'supply' };
  if((m = t.match(/^move (\d+) of your \{(\w+)\} to (?:a card in the market|a market card)$/))) return { op:'addMarket', res:m[2], n:+m[1], from:'pool' };
  if((m = t.match(/^move (\d+) of your \{(\w+)\} to (\d+) different cards in the market$/))) return { op:'addMarket', res:m[2], n:+m[1], from:'pool', different:true };
  if((m = t.match(/^add 1 resource of your choice to a card in the market$/))) return { op:'addMarket', res:'any', n:1, from:'supply' };
  if((m = t.match(/^gain all resources from (?:a|one) card in the market$/))) return { op:'takeMarketRes' };
  if((m = t.match(/^swap an exiled (.+?) with a card in the market$/))){ const f = filterOf(m[1]) || { keys:null }; return { op:'swapExile', filter:f }; }
  if((m = t.match(/^(?:add|place|move) (\d+|an?|up to \d+) (?:of your )?\{(\w+)\}(?:\/\{(\w+)\})? (?:from the supply )?(?:to|on|here|onto) ?(?:this card|here)?$/))) return { op:'addSelf', res:m[2], alt:m[3]||null, n: num(m[1].replace('up to ','')), upTo:/up to/.test(m[1]), from: /^move/.test(t) ? 'pool' : 'supply' };
  if((m = t.match(/^move (up to )?(\d+|an?) of your \{(\w+)\}(?:\/\{(\w+)\})? (?:to )?here$/))) return { op:'addSelf', res:m[3], alt:m[4]||null, n: num(m[2]), upTo: !!m[1], from:'pool' };
  if((m = t.match(/^add (\d+) \{(\w+)\} to (?:this card|zemi|your ceremony card)$/))) return { op:'addSelf', res:m[2], n:+m[1], from:'supply', host: /zemi/.test(t) ? 'Zemi' : /ceremony/.test(t) ? 'ceremony' : null };
  // --- garrison
  if((m = t.match(/^garrison (a|an|up to \d+|\d+) (cards?|\{\w+\}(?:\/\{\w+\})*|\{\w+\} card)(?: from your (hand or discard pile|discard pile|hand))?(?: (here|in (?:(?:a|an|your) )?(.+?)))?$/))){
    let host = !m[4] || m[4] === 'here' ? 'this' : m[5];
    if(host && / to | and /.test(host)) host = null;
    if(host && /^\{region\}/.test(host)) host = '{region}';
    if(host) return { op:'garrison', hostEmpty: /no other garrisoned/.test(t), n: num(m[1].replace('up to ','')), upTo: /up to/.test(m[1]), keys: /\{/.test(m[2]) ? keysOf(m[2]) : null, from: m[3] ? (m[3].startsWith('hand or') ? 'handOrDiscard' : m[3].startsWith('discard') ? 'discard' : 'hand') : 'hand', host };
  }
  if((m = t.match(/^garrison a card in a \{region\} (?:you have in play )?with no other garrisoned cards(?: you have in play)?(?: to trigger that card's play effect)?$/))) return { op:'garrison', n:1, from:'hand', host:'{region}', hostEmpty:true, trigger: /trigger/.test(t) };
  if((m = t.match(/^garrison a card in a \{region\} you have in play$/))) return { op:'garrison', n:1, from:'hand', host:'{region}' };
  if((m = t.match(/^garrison (?:this card )?(?:in|under) (?:a|an) (\{region\})(?: with \{river\} you have in play)?(?: to trigger that card's play effect)?$/))) return { op:'garrisonSelf', trigger: /trigger/.test(t), withIcon: /river/.test(t) ? 'river' : null };
  if((m = t.match(/^garrison this card in a \{region\}$/))) return { op:'garrisonSelf', trigger:false };
  if((m = t.match(/^garrison a card in a \{region\} you have in play(?: with no other garrisoned cards)?$/))) return { op:'garrison', n:1, from:'hand', host:'{region}', hostEmpty: /no other/.test(t) };
  if((m = t.match(/^garrison an? (\{\w+\}) here$/))) return { op:'garrison', n:1, keys: keysOf(m[1]), from:'hand', host:'this' };
  if((m = t.match(/^garrison any cards gained as mana here$/))) return null;
  // --- history / zones
  if((m = t.match(/^put (?:this card|it|this) (?:into|in|to) (?:your )?history$/))) return { op:'selfTo', dest:'history' };
  if((m = t.match(/^put this card into legends$/))) return { op:'selfTo', dest:'legends' };
  if((m = t.match(/^sink this card$/))) return { op:'selfTo', dest:'flooded' };
  if((m = t.match(/^put (a|an|up to \d+|\d+) (cards?|\{\w+\}(?:\/\{\w+\})*)(?: \(not (?:a |an )?(\{\w+\})\))? from your (hand(?: and\/or| or) discard pile|hand|discard pile|discard)( or history)? (?:into|in|to) (?:your )?history$/))){
    const from = m[4].startsWith('hand ') ? 'handOrDiscard' : m[4] === 'hand' ? 'hand' : 'discard';
    return { op:'move', from, n: num(m[1].replace('up to ','')), upTo: /up to/.test(m[1]), keys: /\{/.test(m[2]) ? keysOf(m[2]) : null, not: m[3] ? keysOf(m[3]) : null, dest:'history' };
  }
  if((m = t.match(/^put (?:a|an) (\{\w+\}(?:\/\{\w+\})*) from (?:their|your) hand into (?:their|your) history$/))) return { op:'move', from:'hand', n:1, keys: keysOf(m[1]), dest:'history' };
  if((m = t.match(/^put (a|an|\d) (\{\w+\}(?:\/\{\w+\})*|card)(?: \(not (?:a |an )?(\{\w+\})\))? you have in play into your history$/))) return { op:'move', from:'play', n: num(m[1]), keys: m[2] === 'card' ? null : keysOf(m[2]), not: m[3] ? keysOf(m[3]) : null, dest:'history' };
  if((m = t.match(/^put (a|an|\d) (\{\w+\}(?:\/\{\w+\})*) (?:\(not (?:a |an )?(\{\w+\})\) )?you have in play into your history$/))) return { op:'move', from:'play', n: num(m[1]), keys: keysOf(m[2]), not: m[3] ? keysOf(m[3]) : null, dest:'history' };
  if((m = t.match(/^put (a|an|\d) (.+?) you have in play (?:into your history|into legends)$/))){ const f = filterOf(m[2]); if(f) return { op:'move', from:'play', n:num(m[1]), keys:f.keys, not:f.not, icon:f.icon, dest: /legends$/.test(t) ? 'legends' : 'history' }; }
  if((m = t.match(/^put (a|an) \{(\w+)\} into your history$/))) return { op:'move', from:'hand', n:1, keys:[m[2]], dest:'history' };
  if((m = t.match(/^put (a|an) (\{\w+\}(?:\/\{\w+\})*) from your discard pile into your history$/))) return { op:'move', from:'discard', n:1, keys: keysOf(m[2]), dest:'history' };
  if((m = t.match(/^(?:place|put|return) (a|an|\d+) cards? on (?:the )?top of your (?:draw )?deck$/)) || (m = t.match(/^(?:place|return) (a|an|\d+) cards? (?:on|to) (?:the )?top of your (?:draw )?deck$/))) return { op:'move', from:'hand', n: num(m[1]), dest:'deckTop' };
  if((m = t.match(/^return (a|an) (card|\{\w+\}(?:\/\{\w+\})*)(?: of your choice)? from your discard pile to (?:the )?top of your (?:draw )?deck$/))) return { op:'move', from:'discard', n:1, keys: m[2]==='card' ? null : keysOf(m[2]), dest:'deckTop' };
  if((m = t.match(/^place (?:a|an) (\{\w+\}) card from your discard pile on (?:the )?top of your deck$/)) || (m = t.match(/^place (?:a|an) (\{\w+\}) from your discard pile on (?:the )?top of your deck$/))) return { op:'move', from:'discard', n:1, keys:[m[1].slice(1,-1)], dest:'deckTop' };
  if((m = t.match(/^return (a|an|up to \d+) (card|cards|\{\w+\}(?:\/\{\w+\})*) from your discard(?: pile)? to your hand$/))) return { op:'move', from:'discard', n: num(m[1].replace('up to ','')), upTo: /up to/.test(m[1]), keys: /\{/.test(m[2]) ? keysOf(m[2]) : null, dest:'hand' };
  if((m = t.match(/^return (?:a|an) (\{\w+\}) from your discard pile to your hand$/))) return { op:'move', from:'discard', n:1, keys: keysOf(m[1]), dest:'hand' };
  if((m = t.match(/^return a card from your discard pile to the top of your deck$/))) return { op:'move', from:'discard', n:1, dest:'deckTop' };
  if((m = t.match(/^(give|give each other player) a card from your hand or discard pile$/))) return { op:'give' };
  // --- in-play cards
  if((m = t.match(/^(abandon|recall) this card$/))) return { op:'selfTo', dest: m[1] === 'abandon' ? 'discard' : 'hand', verb:m[1] };
  if((m = t.match(/^(abandon|recall|sink) (a|an|any number of|up to \d+|\d+) (.+?)$/))){
    let fs = m[3]; let extra = {};
    if(/ you have in play$/.test(fs)) fs = fs.replace(/ you have in play$/,'');
    if((/^(\{\w+\}(?:\/\{\w+\})*)(?: \(not (?:a |an )?\{(\w+)\}\))?$/.test(fs)) || /with/.test(fs) || /^(\{\w+\})$/.test(fs)){
      const f = filterOf(fs); const k = m[2];
      if(f) return { op:'inplay', verb: m[1], n: /any number/.test(k) ? 99 : num(k.replace('up to ','')), upTo: /any number|up to/.test(k), filter: f };
    }
  }
  if((m = o.match(/^(Abandon|Recall) ([A-Z][\w' ]+?)(?: OR ([A-Z][\w' ]+?))?$/)) && !/\{/.test(o)) return { op:'inplayNamed', verb: m[1].toLowerCase(), names: [m[2], m[3]].filter(Boolean) };
  if((m = o.match(/^(?:Abandon|abandon) (King Arthur|Landing Site|Scandinavia|Overpopulation|Legalism|Confucianism|Shinto|Tendai Buddhism)$/))) return { op:'inplayNamed', verb:'abandon', names:[m[1]] };
  if((m = t.match(/^recall any long walls$/))) return null;
  // --- free play / develop / misc
  if((m = t.match(/^free play (?:a|an) (.+?)(?: from your (discard pile|discard pile or history))?(?: \(ignoring \{(?:barb|empire)\}(?:\/\{(?:barb|empire)\})?\))?(?:,? then exile that card \(unless it was a \{unrest\}\))?$/))){
    let fs = m[1]; let f;
    if(fs === 'card') f = { keys:null }; else f = filterOf(fs);
    if(f) return { op:'freePlay', filter:f, from: m[2] ? (m[2].includes('history') ? 'discardOrHistory' : 'discard') : 'hand', ignoreState: /ignoring/.test(t), exileAfter: /then exile that card/.test(t) };
  }
  if((m = t.match(/^free play it$/))) return { op:'freePlayLast' };
  if((m = t.match(/^play (?:a|an) \{region\} from your discard pile \(spending (?:1|an) action as normal\)$/))) return { op:'freePlay', filter:{ keys:['region'] }, from:'discard', costAction:true };
  if((m = t.match(/^develop(?: at no cost| for free)?$/))) return { op:'develop', free: /no cost|free/.test(t) };
  if((m = t.match(/^develop (?:a|an) (\w+)(?: and add it to your hand)?$/))) return { op:'develop', name: m[1], toHand: /hand/.test(t) };
  if(t === 'trade' || t === 'trade.') return { op:'trade' };
  if((m = t.match(/^trade up to (\d) times$/))) return { op:'trade', times:+m[1] };
  if((m = t.match(/^look at the top (\d+|card)(?: cards)? of the \{fame\} deck\.? take (?:one|1) of those cards(?:,? returning the other to the top of the deck)?\.?(?: for each \{metro\} abandoned this way, gain 2 \{mat\})?$/))) return { op:'lookFame', n: m[1] === 'card' ? 1 : +m[1] };
  if((m = t.match(/^look at the top (\d) cards of the \{fame\} deck$/))) return { op:'lookFame', n:+m[1] };
  if((m = t.match(/^look at the top \{fame\} card$/))) return { op:'peekFame' };
  if((m = t.match(/^place it at the bottom of the \{fame\} deck$/))) return { op:'fameBottom' };
  if((m = t.match(/^look at the top card of your nation deck$/))) return { op:'peekNation', n:1 };
  if((m = t.match(/^look at the top (\d) cards of your nation deck$/))) return { op:'peekNation', n:+m[1] };
  if((m = t.match(/^place (?:it|1 of them) at the bottom of (?:the|your) nation deck$/))) return { op:'nationBottom' };
  if((m = t.match(/^shuffle the nation deck$/))) return { op:'shuffleNation' };
  if((m = t.match(/^find (.+?) and (add it to your hand|free play it|put it into your history|put it in your discard pile|place it on (?:the )?top of your deck)$/))){
    const what = o.slice(5, 5 + m[1].length);
    const dest = /hand/.test(m[2]) ? 'hand' : /free play/.test(m[2]) ? 'freePlay' : /history/.test(m[2]) ? 'history' : /discard/.test(m[2]) ? 'discard' : 'deckTop';
    return { op:'find', what: findSpec(what), dest };
  }
  if((m = t.match(/^steal (\d+) \{(\w+)\} from each (?:other player|\{empire\} player|player with at least one \{region\} in play)(?:\. anyone unable to pay takes (?:a |an )?\{unrest\}( and gains 1 \{goods\})?)?$/))) return { op:'steal', res:m[2], n:+m[1], who: /\{empire\} player/.test(t) ? 'empire' : /with at least one/.test(t) ? 'region' : 'other', unableUnrest: /anyone unable/.test(t), unableGoods: !!m[3] };
  if((m = t.match(/^steal (\d+) \{(\w+)\} per \{ocean\} you have in play \(including this one\) from each other player$/))) return { op:'steal', res:m[2], n:+m[1], per: countExpr('{ocean} you have in play'), who:'other' };
  if((m = t.match(/^(each other player|all other players|all players|each player|any player you give a \{mask\} also) (.+)$/))){ const b = botPart(m[2], false, m[1]); if(b) return b; }
  if((m = t.match(/^(?:you )?gain (\d+) \{(\w+)\}$/))) return { op:'gain', res:{ [m[2]]: +m[1] } };
  if((m = t.match(/^flip your state card(?: to its \{(\w+)\} side)?$/))) return { op:'flipState', to: m[1] || null };
  if((m = t.match(/^return this card to the unrest pile$/))) return { op:'selfTo', dest:'unrest' };
  if((m = t.match(/^return this card to the chaos pile$/))) return { op:'selfTo', dest:'chaos' };
  if((m = t.match(/^treat (1|each) \{(\w+)\}(?: you have in play)? as (\d+) \{production\} for the rest of the turn$/))) return { op:'treatAs', icon:m[2], n:+m[3], each: m[1] === 'each' };
  if((m = t.match(/^each \{fertile\} you have in play counts as \{production\} for the rest of this turn$/))) return { op:'treatAs', icon:'fertile', n:1, each:true };
  if((m = t.match(/^ignore the \{(\w+)\} icon on the next card you play this turn$/))) return { op:'ignoreState', next:true };
  if((m = t.match(/^ignore the \{barb\}\/\{empire\} icons on every card you play for the rest of the turn$/))) return { op:'ignoreState', turn:true };
  if((m = t.match(/^increase your hand size by (\d)$/))) return { op:'handSize', n:+m[1] };
  if((m = t.match(/^reveal the top card of the main deck$/))) return null;
  if((m = t.match(/^gain (\d) mana$/))) return null;
  return null;
}
function findSpec(s){
  const ks = keysOf(s);
  const f = { name:null, keys:null, notNation: /except in nation deck|not from your nation deck/i.test(s), inPlay: /including from in play/i.test(s) };
  const clean = s.replace(/\s*\((?:including from in play|except in nation deck|not from your nation deck)\)/i,'').replace(/ in your discard pile or draw deck/i,'');
  if(/^any card$/i.test(clean)) return f;
  if(ks.length) { f.keys = ks; return f; }
  f.name = clean.replace(/^(a|an) /i,'');
  return f;
}
// effects of "each other player ..." on the bot, and the player's own share for "all players"
function botPart(rest, mayOnly, who){
  const t = rest.toLowerCase(); let m;
  const all = who && /^(all players|each player)$/.test(who);
  let b = null, me = null;
  if((m = t.match(/^(?:must )?(abandons?|recalls?) (?:a|an) ((?:\{\w+\}\/?)+)(?: with garrisoned card\(s\)\. those that cannot must take a \{unrest\})?$/))) b = { op:'bot', act: m[1].startsWith('abandon') ? 'abandon' : 'recall', keys: keysOf(m[2]), orUnrest: /those that cannot/.test(t) };
  else if((m = t.match(/^(?:takes?|take) (?:a |an )?\{unrest\}( and discards a card)?$/))) b = { op:'bot', act:'unrest' };
  else if((m = t.match(/^(?:discards?) (a|\d) cards?$/))) b = { op:'bot', act:'ignore', text:'discard' };
  else if((m = t.match(/^(?:may )?gains? (\d+) \{(\w+)\}$/))) b = { op:'bot', act:'gain', res:m[2], n:+m[1] };
  else if((m = t.match(/^may draw a card$/)) || (m = t.match(/^draw a card$/))) b = { op:'bot', act:'draw' };
  else if((m = t.match(/^may (?:return|discard) (?:a|an) \{unrest\}/))) b = { op:'bot', act:'ignore', text:'return' };
  else if((m = t.match(/^may put a card from their (?:hand or )?discard pile into their history$/)) || (m = t.match(/^may put a card from their hand or discard pile into their history$/))) b = { op:'bot', act:'ignore', text:'history' };
  else if((m = t.match(/^may discard a card to return an? \{unrest\}$/))) b = { op:'bot', act:'ignore', text:'return' };
  else if((m = t.match(/^must choose: (.+)$/))) b = { op:'bot', act:'unrest' };
  else if((m = t.match(/^takes a \{unrest\}$/))) b = { op:'bot', act:'unrest' };
  if(mayOnly) return b;
  if(!b) return null;
  if(all){
    // the player does it too
    let mine = null; const t2 = t.replace(/^may /,'');
    if(b.act === 'gain') mine = { op:'gain', res:{ [b.res]: b.n } };
    else if(b.act === 'draw') mine = { op:'draw', n:1, ifAble:true };
    else if(b.act === 'unrest') mine = { op:'takeUnrest', n:1 };
    else if(b.act === 'abandon' || b.act === 'recall') mine = { op:'inplay', verb:b.act, n:1, filter:{ keys:b.keys, garrisoned: /garrisoned/.test(t) }, orUnrest: b.orUnrest };
    else if(b.text === 'return') mine = /discard a card to/.test(t) ? { op:'costTo', cost:{ op:'discard', n:1, filter:{ keys:null } }, then:[{ op:'returnUnrest', n:1, from:'any' }] } : { op:'returnUnrest', n:1, from:'any' };
    else if(b.text === 'history') mine = { op:'move', from: /hand or/.test(t) ? 'handOrDiscard' : 'discard', n:1, dest:'history' };
    if(mine && /^may /.test(t)) mine = { op:'may', body:[mine], countAs:'players' };
    return { op:'seq', body:[mine, b].filter(Boolean) };
  }
  return b;
}

// "per X" count expressions
function countExpr(s){
  s = s.trim().replace(/ \(including this (?:card|one)\)$/,'').replace(/^each /,'');
  const t = s.toLowerCase(); let m;
  if((m = t.match(/^(\d )?((?:\{\w+\}\/?)+)(?: you have| in your play area| in play|you have)*(?: in play)?(?: and per card in your development area)?$/))){
    const c = { kind:'inplay', keys: keysOf(m[2]), div: m[1] ? +m[1] : 1 };
    if(/development area/.test(t)) c.plusDev = true;
    return c;
  }
  if(t === 'garrisoned {knight}') return { kind:'garKnight' };
  if((m = t.match(/^(?:\{unrest\} returned|player who did)$/))) return { kind:'var', v: t.startsWith('player') ? 'players' : 'returned' };
  if((m = t.match(/^abandoned \{(\w+)\}$/)) || (m = t.match(/^\{(\w+)\} abandoned$/))) return { kind:'var', v:'abandoned' };
  if((m = t.match(/^\{unrest\} discarded$/))) return { kind:'var', v:'discarded' };
  if((m = t.match(/^\{progress\} paid$/))) return { kind:'var', v:'paid' };
  if((m = t.match(/^player with equal or more \{city\}\/\{metro\} in play than you$/))) return { kind:'taxation' };
  return null;
}
