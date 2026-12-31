// The host's phone runs this: it holds the whole game and gives each player only what they may know.
export const ROLE = {
  wolf: ['Werewolf', 'Each night, pick someone to eat with your pack. Win when wolves are half the camp.'],
  shadow: ['Shadow wolf', 'You hunt with the wolves. If the Seer looks at you, they see a harmless role instead of a wolf.'],
  villager: ['Villager', 'No powers, just your nose for liars. Find the wolves and vote them out. Ask what roles people have, and listen for two who say the same one.'],
  seer: ['Seer', 'You start out knowing one player who isn\u2019t a wolf. Each night, look into someone. In the morning you learn their exact role, if you\u2019re still alive.'],
  healer: ['Healer', 'Each night, guard one player from the wolves. Never the same one twice in a row.'],
  hunter: ['Hunter', 'When you die, you take one last shot at someone.'],
  witch: ['Witch', 'One life potion saves whoever the wolves attack that night. One poison kills anyone you like. Each works once.'],
  jester: ['Jester', 'You win alone if the camp votes you out. Act suspicious, but not too suspicious.'],
  elder: ['Elder', 'You survive the first wolf attack against you.']
};
export const SPEC = ['seer', 'healer', 'hunter', 'witch', 'jester', 'elder'];
export const isW = r => r === 'wolf' || r === 'shadow';
const R = n => Math.floor(Math.random() * n), any = a => a[R(a.length)];
const shuf = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = R(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };
const top = v => { const c = {}; v.forEach(x => c[x] = (c[x] || 0) + 1); const m = Math.max(0, ...Object.values(c)); return { m, w: Object.keys(c).filter(k => c[k] === m) }; };
// at most four special roles, so there are always a couple nobody got for the wolves to hide behind
export const suggest = n => ({ wolves: n < 8 ? 1 : n < 12 ? 2 : 3, on: SPEC.slice(0, n < 5 ? 1 : Math.min(4, n - 3)), shadow: n >= 9 || n === 6 && 'maybe' }); // with six, a coin flip decides if the wolf is a Shadow, so the Seer is never quite sure
export const easy = o => !!(o.easy && o.auto), BASIC = ['seer', 'healer', 'hunter']; // a first game: the Seer, a Healer or a Hunter, no Shadow wolf and no clues
export const problem = (n, o) => n < 4 ? 'You need at least 4 at the fire. Add bots to fill the seats.' : o.wolves * 2 >= n ? 'Too many wolves for this camp.' : o.wolves + o.on.length > n ? 'More roles than players. Turn one off.' : '';
// everyone points at someone; most get the first question, a few get the second
export const ASK = [['Who would get lost in the forest first?', 'Who would find the way home first?'], ['Who would eat the last marshmallow?', 'Who would share their last marshmallow?'], ['Who tells the best ghost stories?', 'Who gets scared by ghost stories?'], ['Who would sleep through a wolf attack?', 'Who would wake up at the smallest noise?'], ['Who would forget to pack the tent?', 'Who would pack far too much?'], ['Who would fall in the river?', 'Who would jump in the river to save someone?'], ['Who would make friends with a bear?', 'Who would run away from a squirrel?'], ['Who would burn the dinner?', 'Who would cook the best dinner?'], ['Who would lead us if we got stranded?', 'Who would complain most if we got stranded?'], ['Who is the worst liar here?', 'Who is the best liar here?'], ['Who would talk all night?', 'Who would fall asleep first?'], ['Who would win at arm wrestling?', 'Who would win a race?'], ['Who would last longest alone out here?', 'Who would call for help first?'], ['Who would keep a secret forever?', 'Who would let a secret slip first?'], ['Who would get us into trouble?', 'Who would get us out of trouble?'], ['Who would forget the way back to their tent?', 'Who would wander off to look at the stars?']];
export const START = ['who do you trust least right now, and why?', 'what role do you say you have?', 'who has been too quiet?', 'which vote looked strange to you?', 'who would you keep safe tonight, and why?', 'what changed your mind since yesterday?'];
const BOTS = ['Biscuit', 'Maple', 'Ember', 'Moss', 'Pebble', 'Clover', 'Bramble', 'Juniper', 'Pickles', 'Waffles'];

export function newGame(code, host) { return { code, host, players: [], phase: 'lobby', ph: 1, night: 0, end: 0, opt: { ...suggest(5), reveal: true, mins: 2, auto: true }, ev: null, log: [] }; }
const P = (g, id) => g.players.find(p => p.id === id), up = g => g.players.filter(p => p.up);
// a player whose phone has been silent for a while doesn't hold everyone up
const here = (g, p) => p.bot || p.id === g.host || Date.now() - p.seen < 30000;
const go = (g, phase, secs = 0) => { g.phase = phase; g.ph++; g.start = Date.now(); g.end = secs ? Date.now() + secs * 1000 : 0; g.done = {}; g.botAt = {}; };
const tune = g => { if (g.opt.auto) Object.assign(g.opt, suggest(g.players.length)); };

export function join(g, id, n, ch, col, bot) {
  let p = P(g, id); n = String(n || '').trim().slice(0, 14) || 'Camper'; ch = Math.abs(ch | 0) % 5; col = Math.abs(col | 0) % 8;
  if (!p) { if (g.phase !== 'lobby') return 'started'; if (g.players.length >= 16) return 'full'; p = { id, up: true, bot: !!bot }; g.players.push(p); tune(g); }
  if (g.phase === 'lobby') { let k = n, i = 2; while (g.players.some(q => q !== p && q.n.toLowerCase() === k.toLowerCase())) k = n.slice(0, 12) + ' ' + i++; for (let j = 0; j < 8 && g.players.some(q => q !== p && q.col === col); j++) col = (col + 1) % 8; Object.assign(p, { n: k, ch, col }); } p.seen = Date.now();
}
export const addBot = g => { const used = new Set(g.players.map(p => p.n)); join(g, 'b' + Math.random().toString(36).slice(2, 8), any(BOTS.filter(b => !used.has(b))) || 'Bot', R(5), R(8), true); };
export function remove(g, id) { // in the lobby the seat goes; in a round the player is simply out
  if (g.phase === 'lobby') { g.players = g.players.filter(p => p.id !== id); tune(g); return; }
  const p = P(g, id); if (!p?.up || g.phase === 'end') return; p.up = false; p.left = true; p.gone = shown(g, p); g.log.push(`${p.n} left the camp.`); if (p.r === 'hunter') g.shot = true;
  if (g.ask) { delete g.ask.pick[id]; if (g.phase === 'ask') for (const k in g.ask.pick) if (g.ask.pick[k] === id) { delete g.ask.pick[k]; delete g.done[k]; } }
  delete g.acc[id]; for (const k in g.acc) if (g.acc[k] === id) delete g.acc[k];
  if (g.phase === 'night') { const a = g.act; delete a.bite[id]; for (const k in a.bite) if (a.bite[k] === id) { delete a.bite[k]; delete g.done[k]; } if (p.r === 'healer') a.prot = null; if (p.r === 'witch') { a.life = false; a.tox = null; } if (p.r === 'seer') a.look = null; if (a.tox === id) a.tox = null; }
  if (g.phase === 'vote') { delete g.votes[id]; for (const k in g.votes) if (g.votes[k] === id) { delete g.votes[k]; delete g.done[k]; } if (g.final?.includes(id)) g.final = null; }
  if (['roles', 'ask', 'night', 'day', 'vote'].includes(g.phase)) { const w = winner(g); if (w) finish(g, w); }
}

export function begin(g) {
  const n = g.players.length, o = g.opt; if (problem(n, o)) return;
  const pool = easy(o) ? BASIC : SPEC, on = easy(o) ? ['seer', ...(n > 4 ? [any(['healer', 'hunter'])] : [])] : o.auto ? ['seer', ...shuf(SPEC.filter(x => x !== 'seer')).slice(0, o.on.length - 1 + (n > 5 ? R(3) - 1 : 0))] : o.on; // drawn in secret, even how many, so nobody can solve the game by asking for everyone's role
  let r = [...Array(o.wolves).fill('wolf'), ...on]; if (!easy(o) && (o.shadow === 'maybe' ? Math.random() < .5 : o.shadow)) r[0] = 'shadow'; while (r.length < n) r.push('villager'); r = shuf(r);
  g.players.forEach((p, i) => { p.r = r[i]; p.up = true; p.left = false; }); const free = pool.filter(x => !r.includes(x)); Object.assign(g, { free, mask: any([...free, 'villager']), night: 0, log: [], heal: null, life: true, poison: true, shield: true, shot: false, seen: {}, tickAt: 0, win: null, ev: null, last: null, acc: {}, sure: any(g.players.filter(p => !isW(p.r) && p.r !== 'seer')).id, ask: null, tip: null, starter: null, said: [], first: null, used: {}, nose: {} }); go(g, 'roles', 40);
}
function nightfall(g) { g.night++; g.act = { bite: {}, prot: null, life: false, tox: null, look: null }; g.acc = {}; go(g, 'night', 30); }
function question(g) { // wolves often get the odd question, but so do one or two campers: a strange answer is a reason to talk, never proof
  const n = g.players.length, left = ASK.map((_, i) => i).filter(i => !(g.asked || []).includes(i)), k = any(left.length ? left : ASK.map((_, i) => i)); g.asked = [...(left.length ? g.asked || [] : []), k];
  const w = g.players.filter(p => isW(p.r) && Math.random() < .75), c = shuf(g.players.filter(p => !isW(p.r))).slice(0, 1 + R(2)); g.ask = { k, odd: [...w, ...c].slice(0, Math.floor((n - 1) / 2)).map(p => p.id), pick: {} }; go(g, 'ask', 30);
}
function clue(g) { // one living player, wolf or not, wakes up with something true but weak
  if (easy(g.opt)) return null; for (const me of shuf(up(g))) { const c = clueFor(g, me); if (c) return c; } return null;
}
function clueFor(g, me) { // wolves already know the roles nobody got and who the wolves are
  const o = shuf(up(g).filter(p => p !== me)), kinds = [], sp = o.filter(p => SPEC.includes(p.r)), pl = o.filter(p => !SPEC.includes(p.r)), w = o.filter(p => isW(p.r)), nw = o.filter(p => !isW(p.r)), ids = l => shuf(l).map(p => p.id);
  if (sp.length && pl.length) kinds.push({ k: 'spec', a: ids([sp[0], pl[0]]) }); if (g.free.length && !isW(me.r)) kinds.push({ k: 'free', r: any(g.free) }); if (w.length && nw.length > 1 && !isW(me.r)) kinds.push({ k: 'wolf', a: ids([w[0], nw[0], nw[1]]) });
  return kinds.length ? { id: me.id, ...any(kinds) } : null;
}
const both = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l.at(-1) : l[0], names = (g, a) => a.map(i => P(g, i).n);
function sunrise(g) {
  g.acc = {}; g.tip = g.night ? clue(g) : null; const l = up(g), h = l.filter(p => !p.bot && here(g, p)), was = g.starter?.id, pool = h.length ? h : l, next = pool.filter(p => p.id !== was);
  const said = g.said ||= [], qs = START.map((_, i) => i).filter(i => (g.night || i < 3) && !said.includes(i)), q = any(qs.length ? qs : [0, 1, 2]); said.push(q); g.starter = { id: any(next.length ? next : pool).id, q };
  if (!g.night && g.ask) g.log.push(`The question was: ${ASK[g.ask.k][0]} ${both(names(g, g.ask.odd))} got a different one: ${ASK[g.ask.k][1]}`);
  if (g.tip) { const c = g.tip; g.log.push(`Day ${g.night + 1}: ${P(g, c.id).n} found a clue: ${c.k === 'free' ? `nobody was the ${ROLE[c.r][0]}` : c.k === 'spec' ? `${names(g, c.a).join(' or ')} had a special role` : `${names(g, c.a).join(', ')}: one was a wolf`}.`); }
  go(g, 'day', (g.opt.mins + (g.night ? 0 : 1)) * 60); } // the game opens by day, so every kill and every vote comes after a talk
function winner(g) { const a = up(g), w = a.filter(p => isW(p.r)).length; return !a.length ? 'none' : !w ? 'camp' : w * 2 >= a.length ? 'wolves' : null; }
// one more kill wins it for the wolves and nobody left can prevent it, so there is no point in playing the night
const doomed = g => { const a = up(g), w = a.filter(p => isW(p.r)).length; return w * 2 >= a.length - 1 && !a.some(p => ['healer', 'hunter'].includes(p.r) || p.r === 'witch' && (g.life || g.poison) || p.r === 'elder' && g.shield); };
const shown = (g, p) => g.opt.reveal ? p.r : null;
function dawn(g) {
  const a = g.act, N = `Night ${g.night}: `, dead = []; let saved = false; const b = Object.values(a.bite);
  if (b.length) { const t = top(b), v = P(g, any(t.w));
    if (a.prot === v.id) { saved = true; g.log.push(N + `the wolves went for ${v.n}, but the Healer stood guard.`); }
    else if (a.life) { saved = true; g.log.push(N + `the wolves went for ${v.n}, but the Witch\u2019s potion saved them.`); }
    else if (v.r === 'elder' && g.shield) { g.shield = false; saved = true; g.log.push(N + `the wolves went for ${v.n}, the Elder, who shrugged it off.`); }
    else { dead.push({ id: v.id, by: 'wolf' }); g.log.push(N + `the wolves ate ${v.n}.`); } } else g.log.push(N + 'the wolves went hungry.');
  if (a.life) g.life = false; if (a.tox) { g.poison = false; if (!dead.some(d => d.id === a.tox)) dead.push({ id: a.tox, by: 'poison' }); g.log.push(N + `the Witch poisoned ${P(g, a.tox).n}.`); } g.heal = a.prot;
  dead.forEach(d => { const p = P(g, d.id); p.up = false; p.gone = shown(g, p); d.r = p.gone; if (!g.opt.reveal) d.by = 'wolf'; });
  if (a.look) { const s = g.players.find(p => p.r === 'seer'), q = P(g, a.look); if (s?.up) { const r = g.seen[a.look] = q.r === 'shadow' ? g.mask : q.r; g.log.push(N + `the Seer looked at ${q.n} and saw ${['villager', 'wolf'].includes(r) ? 'a' : 'the'} ${ROLE[r][0]}${q.r === 'shadow' ? ', but it was the Shadow wolf in disguise' : ''}.`); } else g.log.push(N + `the Seer looked at ${q.n}, but never woke up to tell.`); }
  g.ev = { k: 'dawn', dead, saved }; go(g, 'dawn', dead.length > 1 ? 12 : dead.length || saved ? 9.5 : 4);
}
function after(g, next) { // a dead hunter shoots first, then check for a winner
  const h = g.players.find(p => !p.up && p.r === 'hunter'); if (h && !g.shot) { g.shot = true; g.next = next; h.gone = 'hunter'; g.ev = { k: 'hunter', by: h.id }; return go(g, 'hunter', 30); }
  const w = winner(g); if (w) return finish(g, w); if (next === 'day') sunrise(g); else if (doomed(g)) { g.log.push('Nobody left could stop the wolves at night.'); finish(g, 'wolves'); g.ev.doom = 1; } else nightfall(g);
}
function finish(g, w) { g.win = w; g.score ||= {}; for (const p of g.players) if (w === 'jester' ? p.r === 'jester' : w === 'wolves' ? isW(p.r) : w === 'camp' && !isW(p.r) && p.r !== 'jester') g.score[p.id] = (g.score[p.id] || 0) + 1; g.ev = { k: 'end', win: w, roles: Object.fromEntries(g.players.map(p => [p.id, p.r])) }; go(g, 'end'); }
function shoot(g, id) { const h = P(g, g.ev.by), p = id && P(g, id); const ok = p && p.up; if (ok) { p.up = false; p.gone = shown(g, p); g.log.push(`${h.n}, the Hunter, shot ${p.n}.`); } g.ev = { k: 'shot', by: h.id, id: ok ? id : null, r: ok ? p.gone : null }; go(g, 'shot', ok ? 7 : 4); }
function ballot(g, final = null, first = null) { g.votes = {}; g.final = final; g.first = first; g.sealed = 0; go(g, 'vote', final ? 20 : 25); if (final?.length === 1) g.done[final[0]] = 1; } // alone on the ballot: the others decide
function verdict(g) {
  const solo = g.final?.length === 1, need = Math.floor(up(g).length / 2) + 1, miss = up(g).filter(p => !(p.id in g.votes) && !(solo && g.final[0] === p.id)).map(p => p.id), v = g.votes, c = Object.values(v), t = top(c.filter(x => x !== '-')), skip = c.filter(x => x === '-').length, out = t.w.length === 1 && t.m >= need ? t.w[0] : null, why = out ? '' : solo ? 'stay' : t.w.length === 1 && t.m > skip ? 'few' : !c.length ? 'none' : t.m > skip ? 'tie' : t.m === skip ? 'even' : 'skip', p = out && P(g, out);
  if (!out && !g.final && t.m > skip) { // nobody has more than half yet: one quick final vote between the top names
    const n = {}; c.forEach(x => x !== '-' && (n[x] = (n[x] || 0) + 1)); const two = [...new Set(Object.values(n))].sort((a, b) => b - a), l = Object.keys(n).filter(k => n[k] >= (t.w.length > 1 ? two[0] : two[1] || two[0])); const f = l.length < 4 ? l : t.w.length === 1 ? t.w : null; if (f) return ballot(g, f, { votes: { ...v }, miss }); // too many names in second place: only the top one stands
  }
  if (p) { p.up = false; p.gone = p.r === 'jester' ? 'jester' : shown(g, p); g.log.push(`Day ${g.night + 1}: the camp voted out ${p.n} (${ROLE[p.r][0]}).`); } else g.log.push(`Day ${g.night + 1}: ${why === 'tie' ? 'the vote was a tie, so' : 'the camp chose nobody, so'} nobody left.`);
  const first = g.first || undefined; g.last = { day: g.night + 1, first, solo, votes: { ...v }, miss, why, out: out || null }; g.ev = { k: 'verdict', first, solo, votes: { ...v }, miss, why, out: out || null, r: p ? p.gone : null }; go(g, 'verdict', p ? 12 : 7); // the full list stays one tap away by day
}

const spare = (g, id) => !g.used?.[id] || g.phase === 'vote' && g.used[id] === g.night + 1, runs = (g, i) => !g.final || g.final.includes(i); // a ghost's one vote covers that day's final vote too
/* one player's move; returns true if anything changed */
export function act(g, id, m) {
  const p = P(g, id); if (!p) return false; p.seen = Date.now();
  if (m.ph !== g.ph) return false; const live = i => { const q = P(g, i); return q && q.up; };
  if (g.phase === 'roles' && m.a === 'ready') { g.done[id] = 1; return true; }
  if (g.phase === 'hunter' && id === g.ev.by && m.a === 'pick') { shoot(g, m.v); return true; }
  const nose = i => { const x = g.nose[id] ||= [0, 0]; x[1]++; if (isW(P(g, i).r)) x[0]++; };
  if (!p.up && !p.left && m.a === 'pick' && !g.done[id]) { // the dead guess at night, and hold one vote for the rest of the game
    if (g.phase === 'night' && live(m.v)) { nose(m.v); g.log.push(`Night ${g.night}: the ghost of ${p.n} suspected ${P(g, m.v).n}${isW(P(g, m.v).r) ? ', and was right' : ''}.`); g.done[id] = 1; return true; }
    if (g.phase === 'vote' && spare(g, id) && (m.v === '-' || live(m.v) && runs(g, m.v))) { if (m.v !== '-') { g.votes[id] = m.v; g.used[id] = g.night + 1; } g.done[id] = 1; return true; }
  }
  if (!p.up) return false;
  if (g.phase === 'ask') { if (m.a !== 'pick' || g.done[id] || !live(m.v) || m.v === id) return false; g.ask.pick[id] = m.v; g.done[id] = 1; return true; }
  if (g.phase === 'day') { if (m.a === 'point') { if (m.v && live(m.v) && m.v !== id) g.acc[id] = m.v; else delete g.acc[id]; return true; } if (m.a === 'ready') { if (m.v) g.done[id] = 1; else delete g.done[id]; return true; } }
  if (g.phase === 'vote' && m.a === 'pick' && !g.done[id] && (m.v === '-' || live(m.v) && m.v !== id && runs(g, m.v))) { g.votes[id] = m.v; g.done[id] = 1; return true; }
  if (g.phase !== 'night' || g.done[id]) return false; const a = g.act;
  if (isW(p.r)) { if (!live(m.v) || isW(P(g, m.v).r)) return false; a.bite[id] = m.v; if (m.a === 'pick') { g.done[id] = 1; a.at = Date.now(); } return true; }
  if (m.a !== 'pick') return false;
  if (p.r === 'seer') { if (!live(m.v) || m.v === id) return false; a.look = m.v; } // the answer comes at dawn, and only to a living Seer
  else if (p.r === 'healer') { if (!live(m.v) || m.v === g.heal) return false; a.prot = m.v; }
  else if (p.r === 'witch') { a.life = !!m.life && g.life; if (m.v && g.poison && live(m.v) && m.v !== id) a.tox = m.v; }
  else if (!live(m.v)) return false; // no power: the tap is a suspicion, told in the story at the end, and keeps every phone busy
  else if (m.v !== id) { nose(m.v); g.log.push(`Night ${g.night}: ${p.n} suspected ${P(g, m.v).n}${isW(P(g, m.v).r) ? ', and was right' : ''}.`); }
  g.done[id] = 1; a.at = Date.now(); return true;
}

const ghosts = g => g.players.filter(p => !p.up && !p.left && spare(g, p.id));
function bots(g) { // bots play fair: they only use what their role knows
  let hit = false; const t = Date.now();
  for (const p of g.players) { if (!p.bot) continue; const need = g.phase === 'hunter' ? g.ev.by === p.id : p.up || g.phase === 'vote' && ghosts(g).includes(p); if (!need) continue; g.botAt[p.id] ??= t + 1500 + R(g.phase === 'night' ? 6500 : 4500); if (t < g.botAt[p.id]) continue;
    const o = up(g).filter(q => q.id !== p.id), foe = isW(p.r) ? o.filter(q => !isW(q.r)) : p.r === 'seer' ? o.filter(q => isW(g.seen[q.id])) : [], fresh = p.r === 'seer' ? o.filter(q => !(q.id in g.seen) && q.id !== g.sure) : o, clear = q => p.r === 'seer' && (q.id === g.sure || q.id in g.seen && !isW(g.seen[q.id])), heat = Object.values(g.acc).filter(i => i !== p.id && P(g, i).up && !clear(P(g, i)) && !(isW(p.r) && isW(P(g, i).r)));
    const guess = () => p.r === 'seer' && foe.length ? any(foe).id : heat.length && Math.random() < .65 ? any(heat) : (any(isW(p.r) && foe.length ? foe : o.filter(q => !clear(q))) || any(o))?.id, pickVote = () => { const x = guess(); return !g.final || g.final.includes(x) ? x : g.final.length === 1 && Math.random() < .5 ? '-' : any(g.final.filter(i => i !== p.id && !clear(P(g, i)) && !(isW(p.r) && isW(P(g, i).r)))) || '-'; };
    if (g.phase === 'roles') { if (!g.done[p.id]) hit = act(g, p.id, { a: 'ready', ph: g.ph }) || hit; }
    else if (g.phase === 'ask') { if (!g.done[p.id]) hit = act(g, p.id, { a: 'pick', ph: g.ph, v: any(o).id }) || hit; }
    else if (g.phase === 'vote' && !p.up) { if (!g.done[p.id]) hit = act(g, p.id, { a: 'pick', ph: g.ph, v: Math.random() < .4 ? pickVote() : '-' }) || hit; }
    else if (g.phase === 'night' && !g.done[p.id]) { const v = p.r === 'healer' ? any(up(g).filter(q => q.id !== g.heal)) : p.r === 'witch' ? (g.poison && Math.random() < .2 ? any(o) : null) : isW(p.r) ? (foe.find(q => Object.values(g.act.bite).includes(q.id)) || any(foe)) : any(fresh.length ? fresh : o); hit = act(g, p.id, { a: 'pick', ph: g.ph, v: v && v.id, life: Math.random() < .35 }) || hit; }
    else if (g.phase === 'day') { g.botAt[p.id] = t + 5000 + R(12000); hit = act(g, p.id, { a: 'point', ph: g.ph, v: guess() }) || hit; }
    else if (g.phase === 'vote' && !g.done[p.id]) hit = act(g, p.id, { a: 'pick', ph: g.ph, v: pickVote() || '-' }) || hit;
    else if (g.phase === 'hunter') { shoot(g, any(o)?.id); return true; } }
  return hit;
}
/* called twice a second; moves the game on when everyone is done or time is up */
export function tick(g) {
  if (g.phase === 'lobby' || g.phase === 'end') return false; const t = Date.now(), gap = g.tickAt ? t - g.tickAt : 0; g.tickAt = t; if (gap > 4000) { g.players.forEach(p => p.seen += gap); g.start += gap; if (g.end) g.end += gap; } // the host's phone slept: nobody loses their time
  let ch = bots(g); const late = g.end && t >= g.end, all = l => l.every(p => g.done[p.id] || !here(g, p)), old = t - g.start; const ph = g.ph;
  if (g.phase === 'vote') g.sealed = all(up(g)) ? g.sealed || t : 0;
  if (g.phase === 'roles' && (late || all(g.players) && old > 3000)) g.players.length < 5 ? sunrise(g) : question(g); // with four, the odd question would point at the wolf
  else if (g.phase === 'ask' && (late || all(up(g)) && old > 2500)) sunrise(g);
  else if (g.phase === 'night' && (late || all(up(g)) && old > 5000 && t - (g.act.at || 0) > 1200)) dawn(g);
  else if (g.phase === 'dawn' && late) after(g, 'day');
  else if (g.phase === 'hunter' && late) shoot(g, null);
  else if (g.phase === 'shot' && late) after(g, g.next);
  else if (g.phase === 'day') { const h = up(g).filter(p => !p.bot && here(g, p)), y = h.filter(p => g.done[p.id]).length; if (late || !h.length && old > 25000 || h.length && y * 2 > h.length) ballot(g); }
  else if (g.phase === 'vote' && (late || g.sealed && (all(ghosts(g)) || t - g.sealed > 5000))) verdict(g); // ghosts get five seconds after the living, no more
  else if (g.phase === 'verdict' && late) { if (g.ev.out && P(g, g.ev.out).r === 'jester') finish(g, 'jester'); else after(g, 'night'); }
  return ch || ph !== g.ph;
}
export function skip(g) { if (g.phase === 'day') ballot(g); else if (['roles', 'ask', 'night', 'vote'].includes(g.phase)) g.end = Date.now(); }
export function lobby(g) { g.players = g.players.filter(p => !p.left && here(g, p)); g.players.forEach(p => { p.up = true; delete p.r; delete p.gone; delete p.left; }); g.ev = null; g.last = null; g.night = 0; go(g, 'lobby'); tune(g); }

/* what one phone may see */
export function viewFor(g, id) {
  const p = P(g, id); if (!p) return { gone: 1 }; const all = g.phase === 'end', pack = isW(p.r), t = Date.now();
  const v = { code: g.code, id, host: g.host === id, phase: g.phase, ph: g.ph, night: g.night, left: g.end ? Math.max(0, g.end - t) : 0, opt: { ...g.opt, shadow: easy(g.opt) ? false : g.opt.shadow, on: g.host === id ? g.opt.on : [] }, ev: g.ev, count: g.done ? up(g).filter(q => g.done[q.id]).length : 0,
    players: g.players.map(q => ({ id: q.id, n: q.n, ch: q.ch, col: q.col, up: q.up, bot: q.bot, on: q.bot || q.id === g.host || t - q.seen < 16000, r: q.id === id || all || pack && isW(q.r) ? q.r : q.gone || undefined, pub: q.gone || undefined })) };
  if (g.phase === 'day') { v.acc = g.acc; v.ready = up(g).filter(q => g.done[q.id]).length; v.need = Math.floor(up(g).filter(q => !q.bot && here(g, q)).length / 2) + 1; }
  if (g.phase === 'ask') v.ask = { q: ASK[g.ask.k][g.ask.odd.includes(id) ? 1 : 0] };
  if (g.phase === 'day') { v.starter = g.starter; if (!g.night && g.ask) { v.ask = { q: ASK[g.ask.k][0], pick: g.ask.pick }; if (g.ask.odd.includes(id)) v.ask.mine = ASK[g.ask.k][1]; } if (g.tip) { v.clue = 1; if (g.tip.id === id && p.up) v.tip = g.tip; } }
  if (!p.up && !p.left && spare(g, id) && p.r) v.ghost = 1; if (g.phase === 'vote' && g.final) { v.final = g.final; v.first = g.first; } if (g.phase === 'end') { v.score = g.score; v.nose = g.nose; }
  if (g.last) v.last = g.last; if (g.phase === 'end') v.log = g.log; if (g.done?.[id]) v.done = 1;
  if (p.r) { v.role = p.r; if (p.r === 'elder' && !g.shield) v.hit = 1; if (pack) v.free = g.free; if (p.r === 'shadow') v.mask = g.mask; if (g.phase === 'night') { if (pack && p.up) v.bite = g.act.bite; if (p.r === 'healer') v.heal = g.heal; if (p.r === 'witch') { v.life = g.life; v.poison = g.poison; } } if (p.r === 'seer' && p.up) { v.seen = g.seen; v.sure = g.sure; } if (g.phase === 'vote') v.vote = g.votes[id]; }
  return v;
}
