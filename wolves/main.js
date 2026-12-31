import { createScene, CHARS } from './scene.js';
import { joinRoom, newCode, cleanCode } from './net.js';
import * as G from './rules.js';
import * as S from './sound.js';
import qrcode from './qr.js';

const $ = id => document.getElementById(id), E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('wac3-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { v === null ? localStorage.removeItem('wac3-' + k) : localStorage.setItem('wac3-' + k, JSON.stringify(v)); } catch { } } };
const rid = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
let me = store.get('me', { key: rid(), n: '', ch: Math.random() * 5 | 0, col: Math.random() * 8 | 0, sound: true }); const saveMe = () => me.tmp || store.set('me', me); saveMe();
if (store.get('rules', 0) !== 5) { store.set('host', null); store.set('room', null); store.set('rules', 5); } // a round saved under older rules can't go on
const HUES = ['#c4452f', '#d9902f', '#8fb03a', '#3fa05a', '#35a0a0', '#4a6fd0', '#8a52c8', '#c8489a'];
const LOOKS = ['Wanderer', 'Mage', 'Knight', 'Barbarian', 'Scout'];
const ICON = { menu: '<path d="M4 6h16M4 12h16M4 18h16"/>' }, svg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true">${ICON[k]}</svg>`;

let flat = false, X, scr = 'title', v = null, prev = null, sel = null, life = false, net = null, g = null, hosting = false, room = '', lastView = 0, story = '', storyT = [], saidKeys = new Set(), lastTick = 0, leftAt = 0, dreadful = '', relays = 0, resend = [], held = false, showVotes = false, total = 0;

/* ---------- small helpers ---------- */
const btn = (a, t, c = '', val = '', x = '') => `<button class="${c}" data-a="${a}" data-v="${E(val)}" ${x}>${t}</button>`;
const nm = id => E(v?.players.find(p => p.id === id)?.n || 'Someone');
const pl = id => v?.players.find(p => p.id === id);
const was = r => ['wolf', 'shadow', 'villager'].includes(r) ? 'a ' + G.ROLE[r][0] : 'the ' + G.ROLE[r][0];
const banner = (t = '', s = '') => { $('banner').innerHTML = t ? `<span>${t}${s ? `<small>${s}</small>` : ''}</span>` : ''; };
const flash = () => { const f = $('flash'); f.classList.remove('go'); f.offsetWidth; f.classList.add('go'); navigator.vibrate?.(120); };
const later = (s, f) => storyT.push(setTimeout(f, s * 1000));
const unstory = () => { storyT.forEach(clearTimeout); storyT = []; story = ''; showVotes = false; banner(); };
const sfx = n => { S.sfx(n); if (n === 'bite') flash(); };
const link = () => location.origin + location.pathname.replace(/index\.html$/, '') + '#' + room;
let wl; const stayAwake = async () => { try { if (!wl || wl.released) wl = await navigator.wakeLock?.request('screen'); } catch { } };
document.addEventListener('visibilitychange', () => { if (!document.hidden && room) stayAwake(); });

/* ---------- panels ---------- */
function paint() {
  const p = $('panel'), sc = p.querySelector('.chips')?.scrollLeft || 0, py = p.scrollTop, html = panel(); $('top').innerHTML = topbar(); if (held) { $('secret').innerHTML = secret(); if (!v?.role) hold(false); return; } // never swap the button under a finger
  if (html !== p._h) { p._h = html; p.innerHTML = html; const c = p.querySelector('.chips'); if (c) c.scrollLeft = sc; p.scrollTop = py; }
  p.className = scr === 'title' ? 'bare' : ''; layout();
}
const layout = () => X?.setInset(innerWidth >= 900 ? 0 : Math.min(innerHeight * .62, $('panel').offsetHeight) * (scr === 'title' ? .72 : .86)); addEventListener('resize', layout);
function topbar() {
  if (scr !== 'room' || !v) return scr === 'title' ? '' : `<span></span>`;
  const t = { lobby: ['At the fire', `${v.players.length} of 16`], roles: ['Your secret', ''], night: ['Night ' + v.night, `${v.count} of ${v.players.filter(p => p.up).length} are done`], dawn: ['Morning ' + v.night, ''], day: ['Day ' + v.night, 'Find the wolves'], vote: ['The vote', `${v.count} of ${v.players.filter(p => p.up).length} voted`], verdict: ['The vote', ''], hunter: ['One last shot', ''], shot: ['One last shot', ''], end: ['Game over', ''] }[v.phase];
  return `<div><b class="clock">${t[0]}</b><small>${t[1]}</small></div><div class="row">${['day', 'night', 'vote', 'hunter'].includes(v.phase) ? '<b class="clock" id="clk"></b>' : ''}${btn('menu', svg('menu'), 'round', '', 'aria-label="Menu"')}</div>`;
}
const chips = (list, sub = () => '', a = 'pick') => `<div class="chips">${list.map(p => btn(a, `<span dir="auto"><i style="background:${HUES[p.col] || '#888'}"></i>${E(p.n)}</span>${sub(p) ? `<small>${sub(p)}</small>` : ''}`, sel === p.id ? 'on' : '', p.id, `aria-pressed="${sel === p.id}"`)).join('')}</div>`;
const bluff = () => !v?.free ? '' : `<p>${v.free.length ? `<b>Nobody got these roles:</b> ${v.free.map(r => G.ROLE[r][0]).join(', ')}. Say you\u2019re one of them. The real one can\u2019t speak up, because there isn\u2019t one.` : 'Every special role is taken, so say you\u2019re a Villager.'}</p>${v.mask ? `<p>If the Seer looks at you, they see <b>${was(v.mask)}</b>.</p>` : ''}`;
/* Everything secret lives on one card that only shows while a finger is down, so a neighbor sees the same screen on every phone. */
const NIGHT = { wolf: 'Tonight, choose who your pack eats. Most picks wins.', shadow: 'Tonight, choose who your pack eats. Most picks wins.', seer: 'Tonight, choose someone. Then hold again to see their exact role.', healer: 'Tonight, choose who to guard.', witch: '' };
function secret() {
  if (!v?.role) return ''; const r = v.role, o = v.players, mates = o.filter(p => p.id !== v.id && G.isW(p.r)), li = []; let t = '';
  if (G.isW(r)) t += `<p>${mates.length ? 'Your pack: <b>' + mates.map(p => E(p.n) + (p.up ? '' : ' (gone)')).join(', ') + '</b>' : 'You hunt alone.'}</p>`;
  if (v.phase === 'night' && pl(v.id)?.up) {
    if (r === 'witch') t += `<p><b>${v.poison ? 'Choosing someone poisons them.' : 'Your poison is gone, so choosing someone does nothing.'}</b> ${v.life ? 'Turn on Save to protect tonight\u2019s victim.' : 'Your life potion is gone.'}</p>`;
    else t += `<p><b>${NIGHT[r] || 'Tonight your choice is only a hunch. Everyone taps, so nobody can tell who has a power.'}</b>${r === 'healer' && v.heal ? ` Not ${nm(v.heal)} again.` : ''}</p>`;
    if (v.bite) for (const [a, b] of Object.entries(v.bite)) li.push(`${a === v.id ? 'You' : nm(a)} picked <b>${nm(b)}</b>`);
  }
  if (r === 'seer') for (const [id, x] of Object.entries(v.seen || {}).reverse()) li.push(`<b>${nm(id)}</b> is ${was(x)}${v.opt.shadow && !G.isW(x) ? ', or the Shadow wolf in disguise' : ''}`);
  return `<h2>You\u2019re ${was(r)}</h2><p>${G.ROLE[r][1]}</p>${t}${li.length ? `<ul>${li.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}${G.isW(r) ? bluff() : ''}`;
}
const holdBtn = () => '<button class="hold" data-hold>Hold to see your role</button>';
function hold(on) {
  if (on === held || on && !v?.role) return; held = on; $('secret').hidden = !on; $('secret').innerHTML = on ? secret() : '';
  const q = v && pl(v.id)?.up && ['roles', 'night', 'day', 'vote'].includes(v.phase) && X.people.get(v.id); if (q) q.dress(on ? v.role : null);
  if (!on) { if (v?.phase === 'roles') story = 'shown'; paint(); }
}
const votesList = e => { const by = {}; for (const [a, b] of Object.entries(e.votes)) (by[b] ||= []).push(a); const row = (t, l, c = '') => `<li class="${c}"><b dir="auto">${t}</b><span dir="auto">${l.map(nm).join(', ')}</span></li>`;
  return `<ul class="votes">${Object.keys(by).filter(k => k !== '-').sort((a, b) => by[b].length - by[a].length).map(k => row(`${nm(k)} <em>${by[k].length}</em>`, by[k], k === e.out ? 'out' : '')).join('')}${by['-'] ? row(`Skipped <em>${by['-'].length}</em>`, by['-']) : ''}${e.miss?.length ? row('Didn\u2019t vote', e.miss) : ''}</ul>`; };
function targets() { // who this player may tap right now
  if (!v || scr !== 'room') return []; const o = v.players.filter(p => p.up && p.id !== v.id), mine = pl(v.id); if (v.phase === 'hunter') return v.ev.by === v.id ? o : []; if (!mine?.up) return []; if (v.phase === 'day') return o; if (v.done) return [];
  if (v.phase === 'vote') return o; if (v.phase !== 'night') return []; if (G.isW(v.role)) return o.filter(p => !G.isW(p.r)); if (v.role === 'healer') return v.players.filter(p => p.up && p.id !== v.heal); return o;
}
function panel() {
  if (scr === 'title') { const back = store.get('room', null); return `<h1 class="c">Wolves at camp</h1><p class="c">Everyone on their own phone. Someone at the fire is lying.</p>${back && Date.now() - back.t < 3 * 36e5 ? btn('back', `Return to camp ${E(back.code)}`, 'go') : ''}${btn('host', 'Start a camp', back ? '' : 'go')}${btn('join', 'Join a camp')}<div class="row" style="justify-content:center">${btn('rules', 'How to play', 'txt')}<a class="btn txt" href="one-phone.html">No signal? One phone</a></div>`; }
  if (scr === 'code') return `<div class="row sp"><h2>Join a camp</h2>${btn('title', 'Back', 'txt')}</div><p class="dim">Scan the QR code on your friend\u2019s phone, or type the code.</p><input class="code" id="code" type="text" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODE" aria-label="Camp code" value="${E(room)}">${btn('code', 'Next', 'go')}`;
  if (scr === 'me') return `<div class="row sp"><h2>Who are you?</h2>${btn('title', 'Back', 'txt')}</div><input id="name" type="text" maxlength="14" autocomplete="off" placeholder="Your name" aria-label="Your name" dir="auto" value="${E(me.n)}"><div class="row">${btn('ch', '\u2039', '', -1, 'aria-label="Previous character"')}<b class="gr c">${LOOKS[me.ch]}</b>${btn('ch', '\u203a', '', 1, 'aria-label="Next character"')}</div><div class="sw">${HUES.map((h, i) => btn('col', '', me.col === i ? 'on' : '', i, `style="background:${h};--k:${h}" aria-label="Color ${i + 1}"`)).join('')}</div>${btn('enter', hosting ? 'Light the fire' : 'Join camp ' + E(room), 'go')}`;
  if (!v) return `<h2>Walking to camp ${E(room)}\u2026</h2><p class="dim" id="wait">${relays ? 'Looking for the host. They need to have the game open.' : 'Connecting. This needs a little signal.'}</p>${btn('leave', 'Cancel')}`;
  const o = v.players, mine = pl(v.id), T = targets(), up = o.filter(p => p.up), dead = mine && !mine.up, lost = !hosting && Date.now() - lastView > 11000 ? `<p class="note">Lost the host\u2019s phone. Ask them to keep the game open.</p>` : '';
  const ghost = `<p><b>You\u2019re a ghost now.</b> Keep talking and help the living. You know only what you knew when you were alive.</p>`;
  if (v.phase === 'lobby') { const pr = v.host && G.problem(o.length, v.opt); return `${lost}<div class="row"><div class="gr"><p class="net ${relays ? 'ok' : ''}">${relays ? 'Connected' : 'Connecting\u2026 needs signal'}</p><p class="dim">Friends scan this, or enter</p><div class="code">${E(v.code)}</div><div style="margin-top:8px">${btn('share', 'Share link')}</div></div><div class="qr">${QR()}</div></div>${v.host ? `<div class="row">${btn('bot', 'Add a bot', 'gr', '', o.length > 15 ? 'disabled' : '')}${btn('roles', 'Roles', 'gr')}${btn('who', 'Players', 'gr')}</div>${pr ? `<p class="dim c">${pr}</p>` : ''}${btn('begin', 'Start the night', 'go beat', '', pr ? 'disabled' : '')}` : `<p class="c">You\u2019re in. Waiting for the host to start.</p>${btn('edit', 'Change my look')}`}`; }
  if (v.phase === 'roles') return `<h2>Your secret role</h2><p class="dim">Hold the button to see it. Let go and it\u2019s hidden again.</p>${holdBtn()}${v.done ? '<p class="dim c">Waiting for the others.</p>' : story === 'shown' ? btn('ready', 'Got it', 'go') : ''}`;
  if (v.phase === 'night') { if (dead) return ghost + holdBtn() + lost; if (v.done) return `<h2>Eyes shut\u2026</h2><p class="dim">Waiting for the rest of the camp.</p>${holdBtn()}${lost}`;
    const name = sel && T.some(p => p.id === sel) ? nm(sel) : '', w = v.role === 'witch' && (v.life || v.poison); // same words for everyone, so the screen gives no role away
    return `<h2>Choose someone</h2><p class="dim">Everyone chooses at night. Hold below to see what your choice does.</p>${chips(T)}${w && v.life ? btn('life', life ? 'Save: on' : 'Save: off', life ? 'on' : '') : ''}${btn('act', name ? (w ? 'Use on ' : 'Choose ') + name : w ? life ? 'Only save' : 'Use nothing' : 'Tap someone', 'go', '', name || w ? '' : 'disabled')}${holdBtn()}${lost}`; }
  if (v.phase === 'day') { const mineP = v.acc[v.id]; return `${lost}${dead ? ghost : `<p>${mineP ? `You\u2019re pointing at <b>${nm(mineP)}</b>. Tap them again to stop.` : '<b>Talk it out.</b> Tap a player to point at them.'}</p>`}${flat && !dead ? chips(T) : ''}<div class="chips">${G.LINES.map((l, i) => btn('say', l, '', i)).join('')}</div>${dead ? '' : btn('vready', v.done ? `Waiting for others (${v.ready} of ${v.need})` : `Ready to vote (${v.ready} of ${v.need})`, v.done ? 'on' : 'go')}${holdBtn()}<div class="row" style="justify-content:center">${v.last ? btn('votes', 'Last vote', 'txt') : ''}${v.host ? btn('skip', 'Start the vote now', 'txt') : ''}</div>`; }
  if (v.phase === 'vote') { if (dead) return ghost; if (v.done) return `<h2>Vote sealed</h2><p class="dim">${v.vote === '-' ? 'You skipped.' : 'You chose ' + nm(v.vote) + '.'} Waiting for the others.</p>${lost}`; return `<h2>Who should go?</h2>${chips(T, p => { const n = Object.values(v.acc || {}).filter(x => x === p.id).length; return n ? n + ' pointed' : ''; })}${btn('act', sel ? 'Vote for ' + nm(sel) : 'Tap someone', 'go', '', sel ? '' : 'disabled')}${btn('skipvote', 'Skip my vote', 'txt')}${lost}`; }
  if (v.phase === 'hunter') return v.ev.by === v.id ? `<h2>Take your last shot</h2><p class="dim">You were the Hunter. Bring someone with you.</p>${chips(T)}${btn('act', sel ? 'Shoot ' + nm(sel) : 'Tap someone', 'go', '', sel ? '' : 'disabled')}${btn('skipvote', 'Lower the bow', 'txt')}` : `<h2>${nm(v.ev.by)} was the Hunter</h2><p class="dim">And the Hunter has one arrow left.</p>`;
  if (v.phase === 'end') return `${btn('log', 'See what really happened')}${v.host ? btn('again', 'Play again', 'go') : '<p class="dim c">The host can start another round.</p>'}`;
  return story ? `<p class="c">${story}</p>${showVotes ? votesList(v.ev) : ''}` : '';
}
let qrFor = '', qrSvg = ''; const QR = () => { if (qrFor !== room) { const q = qrcode(0, 'M'); q.addData(link()); q.make(); qrSvg = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); qrFor = room; } return qrSvg; };

/* ---------- the story: what the 3D camp does as the game moves ---------- */
function marks() { // name tags, rings and pointing
  if (!X || !v) return; const T = new Set(targets().map(p => p.id)), acc = v.phase === 'day' ? Object.values(v.acc) : []; for (const p of v.players) { const q = X.people.get(p.id); if (!q) continue; q.sel = v.phase === 'day' ? v.acc[v.id] === p.id && '#ff4a2a' : sel === p.id; q.hint = T.has(p.id) && !sel; q.el.classList.toggle('me', p.id === v.id); q.el.classList.toggle('off', !p.on);
    const n = acc.filter(x => x === p.id).length; q.el.lastChild.textContent = !p.on ? 'Offline' : n ? n + (n > 1 ? ' fingers' : ' finger') : v.phase === 'verdict' && story ? tally(p.id) : v.phase === 'end' ? G.ROLE[p.r]?.[0] || '' : !p.up && p.pub ? G.ROLE[p.pub][0] : ''; }
}
const tally = id => { const n = Object.values(v.ev.votes).filter(x => x === id).length; return n ? n + (n > 1 ? ' votes' : ' vote') : ''; };
function stand() { // put everybody where they belong, without a film
  const hide = new Set(); if (['dawn', 'verdict', 'shot'].includes(v.phase)) [...(v.ev.dead || []).map(d => d.id), v.ev.out, v.phase === 'shot' && v.ev.id].forEach(i => i && hide.add(i)); if (v.phase === 'hunter' || v.phase === 'shot') hide.add(v.ev.by);
  for (const p of v.players) { const q = X.people.get(p.id); if (!q || hide.has(p.id)) continue; if (!p.up) { q.dress(p.pub || null); X.setDead(q, true); } else { X.setDead(q, false); q.dress(null); } }
}
function enter() {
  const ph = v.phase, dead = !pl(v.id).up; unstory(); sel = null; life = false; X.stop(); leftAt = v.left ? Date.now() + v.left : 0; stand(); total = v.left;
  const M = (m, s) => { X.mood(m, s); S.mood(m); };
  if (ph === 'lobby') { M('night'); X.sitAll(); X.prowl(); X.view('orbit'); }
  if (ph === 'roles') { M('night'); X.sitAll(); X.view('home'); sfx('go'); S.speak('Look at your secret role. Show nobody.'); if (v.done) story = 'shown'; }
  if (ph === 'night') { M('night', .8); X.prowl(); X.sleepAll(dead ? [] : [v.id]); X.view('moon'); sfx('howl'); banner('Night falls'); S.speak('Night falls. Everyone, look at your own phone.'); later(2.6, () => { banner(); X.view('home'); }); }
  if (ph === 'dawn') { M('night', 3); const e = v.ev, big = e.dead.length || e.saved; story = 'Something moves between the trees\u2026'; S.speak(big ? 'Something moves between the trees.' : 'The night is quiet.'); X.attack(e, sfx); S.mood('dawn'); later(big ? 6.2 + (e.dead.length > 1 ? 2.2 : 0) : 1.4, () => { const d = e.dead; story = d.length ? d.map(x => `<b>${nm(x.id)}</b> ${x.r ? 'was ' + was(x.r) : 'is out'}.`).join('<br>') : e.saved ? 'Claw marks on a tent, but nobody was hurt.' : 'Not a scratch. For now.'; banner(d.length ? d.map(x => nm(x.id)).join(' and ') + (d.length > 1 ? ' are gone' : ' is gone') : 'Everyone woke up'); S.speak(d.length ? d.map(x => pl(x.id).n).join(' and ') + ' did not wake up.' : 'Everyone woke up.'); if (d.some(x => x.id === v.id)) flash(); paint(); marks(); }); }
  if (ph === 'day') { M('day'); X.sitAll(); X.view('home'); sfx('go'); banner('Find the wolves'); later(2, () => banner()); S.speak('The camp is awake. Find the wolves.'); }
  if (ph === 'vote') { M('dusk'); X.sitAll(); X.view('home'); sfx('drum'); banner('Time to vote'); later(1.8, () => banner()); S.speak('Time to vote.'); }
  if (ph === 'verdict') { S.mood('dusk'); const e = v.ev; X.verdict(e, sfx); story = 'The camp has decided\u2026'; later(2.1, () => { showVotes = true; paint(); }); if (e.out) { later(2.1, () => banner(nm(e.out))); later(4.5, () => { story = e.r ? G.isW(e.r) ? 'Good nose, everyone.' : 'That was not a wolf.' : 'You\u2019ll find out who they were at the end.'; banner(nm(e.out), e.r ? 'was ' + was(e.r) : 'walks into the dark'); S.speak(pl(e.out).n + (e.r ? ' was ' + was(e.r) : ' walks into the dark')); paint(); marks(); }); } else later(2, () => { story = 'The wolves like the sound of that.'; banner('Nobody leaves'); paint(); marks(); }); }
  if (ph === 'hunter') { M('dusk'); const q = X.people.get(v.ev.by); if (q) { q.ghost(false); q.dress('hunter'); q.dead = false; q.stone.visible = false; X.stand(q, 'hunter'); } X.sitAll(); if (q) X.stand(q, 'hunter'); v.ev.by === v.id ? X.view('home') : X.view('focus', v.ev.by, 5, .5, 1.3); sfx('drum'); S.speak(pl(v.ev.by).n + ' was the Hunter.'); }
  if (ph === 'shot') { X.shot(v.ev, sfx); const e = v.ev; story = e.id ? 'The arrow flies\u2026' : 'The Hunter lowers the bow.'; if (e.id) later(3, () => { banner(nm(e.id) + ' is hit', e.r ? 'and was ' + was(e.r) : ''); story = e.r && G.isW(e.r) ? 'A perfect last shot.' : 'The camp falls silent.'; paint(); }); }
  if (ph === 'end') { const w = v.ev.win; X.finale(v.ev, sfx); S.mood(w === 'wolves' ? 'night' : 'day'); const t = { camp: 'The camp survives', wolves: 'The wolves feast', jester: 'The Jester fooled you all', none: 'Nobody is left' }[w]; banner(t); S.speak(t); }
}
function onView(n) {
  lastView = Date.now(); const fresh = !v; prev = v; v = n; if (v.gone) { v = null; return; } if (scr !== 'room' && scr !== 'me') scr = 'room'; if (scr === 'me' && !editing) scr = 'room'; if (v.left) leftAt = Date.now() + v.left;
  if (!hosting) store.set('room', { code: room, t: Date.now() }); if (scr === 'me') return;
  X.setMe(v.id); X.setPlayers(v.players); if (prev && v.phase === 'lobby' && v.players.length > prev.players.length) sfx('pop');
  if (fresh || prev.ph !== v.ph) enter(); else { if (v.phase === 'night' && v.done && !prev.done) { sel = null; X.view('home'); }
    if (v.phase === 'day') for (const [a, b] of Object.entries(v.acc)) if (prev.acc?.[a] !== b) { const p = X.people.get(a), q = X.people.get(b); if (p && q && !p.dead) { X.stand(p); p.face(q.pos); p.play('Interact', true, .2, 1.1); setTimeout(() => { if (v?.phase === 'day' && !p.dead) { p.pos.copy(p.seat); p.play('Sit_Chair_Idle'); p.face(q.pos); } }, 1500); } } }
  for (const s of v.says) if (!saidKeys.has(s.k)) { saidKeys.add(s.k); if (!fresh) { X.people.get(s.id)?.say(s.t); sfx(s.t.startsWith('Awo') ? 'howl' : 'pop'); } }
  if (sel && !targets().some(p => p.id === sel)) sel = null; paint(); marks();
}

/* ---------- host and guests ---------- */
let keys = {}; // private key of each phone -> its public player id
const saveHost = () => store.set('host', { g, keys, t: Date.now() });
const push = () => { if (!g) return; for (const [k, id] of Object.entries(keys)) if (k !== me.key) net?.send(k, { t: 'v', v: G.viewFor(g, id) }); onView(G.viewFor(g, keys[me.key])); saveHost(); };
function hostGot(m) {
  if (!m || typeof m.k !== 'string' || !g) return; let id = keys[m.k];
  if (m.t === 'hi') { const isNew = !id; id ||= 'p' + rid().slice(0, 6); const before = JSON.stringify(g.players.find(p => p.id === id)?.n) + g.players.find(p => p.id === id)?.ch + g.players.find(p => p.id === id)?.col, no = G.join(g, id, m.n, m.ch, m.col); if (no) return net.send(m.k, { t: 'no', why: no }); keys[m.k] = id; const p = g.players.find(q => q.id === id); if (isNew || g.phase === 'lobby' && before !== JSON.stringify(p.n) + p.ch + p.col) push(); else net.send(m.k, { t: 'v', v: G.viewFor(g, id) }); }
  else if (m.t === 'act' && id) { if (G.act(g, id, m.m)) push(); }
  else if (m.t === 'bye' && id) { G.remove(g, id); if (g.phase === 'lobby') delete keys[m.k]; push(); }
}
function guestGot(m) { if (m.t === 'v') { if (v && m.v.ph < v.ph && m.v.code === v.code && v.ph - m.v.ph < 3) return; onView(m.v); } else if (m.t === 'no') { leave(true); say(m.why === 'full' ? 'That camp is full.' : 'That game has already started. Ask the host to begin a new round.'); } else if (m.t === 'end') { leave(true); say('The host closed the camp.'); } }
const hello = () => { if (!hosting && net) net.send('h', { t: 'hi', k: me.key, n: me.n, ch: me.ch, col: me.col }); };
async function connect(asHost) {
  net?.close(); hosting = asHost; scr = 'room'; v = null; lastView = Date.now(); history.replaceState(null, '', '#' + room); paint(); stayAwake();
  if (!asHost && store.get('host', null)?.g?.code === room) { me = { ...me, key: rid(), tmp: 1 }; } // a second tab on the host's own phone
  if (!crypto.subtle) return say('This browser can\u2019t open a camp. Try Safari or Chrome.');
  net = await joinRoom(room, asHost ? 'h' : me.key, asHost ? hostGot : guestGot, n => { relays = n; if (n && !hosting) hello(); if (hosting && n) push(); paint(); }); if (asHost) push(); else hello();
}
const send = m => { m.ph = v.ph; if (hosting) { if (G.act(g, keys[me.key], m)) push(); return; } const msg = { t: 'act', k: me.key, m }; net.send('h', msg); resend.forEach(clearTimeout); if (m.a !== 'say') resend = [900, 2400].map(d => setTimeout(() => { if (v && v.ph === m.ph && !v.done) net?.send('h', msg); }, d)); };
function leave(quiet) { hold(false); if (net) { if (hosting) Object.keys(keys).forEach(k => k !== me.key && net.send(k, { t: 'end' })); else if (!quiet) net.send('h', { t: 'bye', k: me.key }); const n = net; setTimeout(() => n.close(), 500); } net = null; if (hosting) store.set('host', null); store.set('room', null); g = null; v = null; hosting = false; room = ''; keys = {}; unstory(); history.replaceState(null, '', location.pathname); X.stop(); X.setPlayers([]); X.mood('night'); X.prowl(); X.view('title'); scr = 'title'; $('sheet').close(); paint(); }
const say = t => { banner('', ''); $('banner').innerHTML = `<span><small class="note">${E(t)}</small></span>`; setTimeout(banner, 4200); };
let editing = false; const preview = () => { X.stop(); X.setMe('me'); X.setPlayers([{ id: 'me', n: me.n || 'You', ch: me.ch, col: me.col }], true); X.view('focus', 'me', 4.6, .35, 1.25); };

/* ---------- sheets ---------- */
let sheetFn; const sheet = f => { sheetFn = f; const d = $('sheet'), y = d.scrollTop; d.innerHTML = '<div>' + f() + '</div>'; if (!d.open) d.showModal(); d.scrollTop = y; };
const head = t => `<div class="row sp"><h2>${t}</h2>${btn('close', 'Done')}</div>`;
const tg = (a, val, on, t, s) => `<button class="tg" role="switch" aria-checked="${!!on}" data-a="${a}" data-v="${val}"><span><b>${t}</b><small>${s}</small></span><i></i></button>`;
const SH = {
  rules: () => `${head('How to play')}<ol><li>One person starts a camp. Everyone else scans the code and joins on their own phone.</li><li>Hold the button to see your secret role. Let go and it\u2019s hidden. Most of you are campers. A few are wolves.</li><li>At night, everyone acts at once on their own phone. The wolves choose who to eat, from the very first night.</li><li>The wolves also see which roles nobody got, so they can safely pretend to be one. Don\u2019t believe everyone who says they\u2019re the Hunter.</li><li>By day, talk. Tap a player to point at them.</li><li>Vote. The player with the most votes leaves the camp, and everyone sees who voted for whom.</li><li>If you\u2019re out, keep talking. You never see the others\u2019 roles, so you can still help.</li><li>The camp wins when every wolf is gone. The wolves win once they are half the camp.</li></ol><p class="dim">You need at least 4. Bots can fill the empty seats, so two friends can play.</p><h2>The roles</h2>${Object.values(G.ROLE).map(r => `<p class="ro"><b>${r[0]}</b><small>${r[1]}</small></p>`).join('')}<h2>Credits</h2><p class="dim">Characters and props: KayKit by Kay Lousberg (CC0). Wolf: Fox model by PixelMannen (CC0), rigged and animated by tomkranis (CC BY 4.0), recolored. Built with three.js.</p>`,
  menu: () => `${head('Menu')}${tg('sound', '', me.sound, 'Sound', 'Fire, howls and effects.')}${tg('voice', '', me.voice ?? hosting, 'Narrator voice', 'Best on one phone only, so voices don\u2019t overlap.')}${btn('rules', 'How to play')}${hosting && ['roles', 'night', 'vote'].includes(v?.phase) ? btn('skip', 'Move on without waiting') : ''}${btn('leave', hosting ? 'Close the camp for everyone' : 'Leave the camp', 'txt')}`,
  votes: () => `${head('Day ' + v.last.day + ' vote')}${votesList(v.last)}`,
  log: () => `${head('What really happened')}<ul>${(v?.log || []).map(l => `<li>${E(l)}</li>`).join('')}</ul>`,
  who: () => `${head('Players')}${g.players.map(p => `<div class="row"><b class="gr" dir="auto">${E(p.n)}</b>${p.id === g.host ? '<span class="dim">Host</span>' : btn('kick', 'Remove', '', p.id)}</div>`).join('')}`,
  roles: () => { const n = g.players.length, o = g.opt, pr = G.problem(n, o); return `${head('Roles for ' + n)}${pr ? `<p class="note">${pr}</p>` : ''}${tg('auto', '', o.auto, 'Pick for me', 'A fair mix, drawn in secret when the night starts. Not even you know which roles are out.')}<div class="row"><b class="gr">Werewolves</b><span class="step">${btn('wolves', '\u2212', '', -1, 'aria-label="Fewer wolves"')}<b>${o.wolves}</b>${btn('wolves', '+', '', 1, 'aria-label="More wolves"')}</span></div>${tg('shadow', '', o.shadow, 'Shadow wolf', 'Replaces one wolf. The Seer sees a role nobody got instead.')}${o.auto ? `<p><b>Seer${o.on.length > 1 ? `, plus ${o.on.length - 1} more</b> drawn from ${G.SPEC.slice(1, -1).map(r => G.ROLE[r][0]).join(', ')} and ${G.ROLE[G.SPEC.at(-1)][0]}.` : '</b> only, in a camp this small.'}</p><p class="dim">Turn off Pick for me to choose them yourself. Then you\u2019ll know which roles are out, so a wolf can\u2019t fool you as easily.</p>` : G.SPEC.map(r => tg('spec', r, o.on.includes(r), ...G.ROLE[r])).join('')}<h2>House rules</h2>${tg('opt', 'reveal', o.reveal, 'Reveal roles on death', 'Turn off for a harder game.')}<div class="row"><b class="gr">Talking time</b><span class="step">${btn('mins', '\u2212', '', -1, 'aria-label="Less time"')}<b style="min-width:62px">${o.mins} min</b>${btn('mins', '+', '', 1, 'aria-label="More time"')}</span></div>`; }
};

/* ---------- taps ---------- */
const opt = f => { f(g.opt); push(); sheet(SH.roles); };
const A = {
  title() { if (editing) { editing = false; scr = 'room'; v = null; hosting ? push() : hello(); return; } scr = 'title'; X.setPlayers([]); X.view('title'); }, host() { hosting = true; room = newCode(); scr = 'me'; preview(); }, join() { hosting = false; room = ''; scr = 'code'; }, code() { const c = cleanCode($('code').value); if (c.length < 5) return say('The code has 5 letters.'); room = c; scr = 'me'; preview(); },
  back() { const h = store.get('host', null), r = store.get('room', null); room = r.code; if (h && h.g.code === room) { g = h.g; keys = h.keys; if (g.end) g.end = Math.max(g.end, Date.now() + 8000); g.players.forEach(p => p.seen = Date.now()); connect(true); } else connect(false); },
  ch(d) { me.ch = (me.ch + +d + 5) % 5; saveMe(); preview(); }, col(c) { me.col = +c; saveMe(); preview(); }, edit() { editing = true; scr = 'me'; preview(); },
  enter() { me.n = $('name').value.trim(); if (!me.n) { $('name').focus(); return say('Pick a name first.'); } saveMe(); $('name').blur(); X.setPlayers([]); if (editing) { editing = false; scr = 'room'; v = null; if (hosting) { G.join(g, keys[me.key], me.n, me.ch, me.col); push(); } else hello(); return; } if (hosting) { const id = 'p' + rid().slice(0, 6); keys = { [me.key]: id }; g = G.newGame(room, id); G.join(g, id, me.n, me.ch, me.col); store.set('room', { code: room, t: Date.now() }); S.setVoice(me.voice ?? true); connect(true); } else { S.setVoice(!!me.voice); connect(false); } },
  async share() { const d = { title: 'Wolves at camp', text: `Join my camp: ${room}`, url: link() }; try { if (navigator.share) await navigator.share(d); else { await navigator.clipboard.writeText(link()); say('Link copied.'); } } catch { } },
  bot() { G.addBot(g); push(); }, kick(id) { const k = Object.keys(keys).find(k => keys[k] === id); if (k) { net.send(k, { t: 'end' }); delete keys[k]; } G.remove(g, id); push(); sheet(SH.who); }, begin() { G.begin(g); push(); }, again() { G.lobby(g); push(); },
  ready() { send({ a: 'ready' }); }, vready() { send({ a: 'ready', v: !v.done }); }, say(i) { send({ a: 'say', v: +i }); }, skip() { G.skip(g); G.tick(g); push(); $('sheet').close(); }, life() { life = !life; },
  pick(id) { tapPlayer(id); }, act() { send({ a: 'pick', v: v.role === 'witch' && v.phase === 'night' && !v.poison ? null : sel, life }); sfx('go'); }, skipvote() { send({ a: 'pick', v: v.phase === 'vote' ? '-' : null }); },
  menu() { sheet(SH.menu); return 1; }, votes() { sheet(SH.votes); return 1; }, rules() { sheet(SH.rules); return 1; }, who() { sheet(SH.who); return 1; }, log() { sheet(SH.log); return 1; }, roles() { sheet(SH.roles); return 1; }, close() { $('sheet').close(); }, leave() { leave(); },
  sound() { me.sound = !me.sound; S.setSound(me.sound); saveMe(); sheet(SH.menu); return 1; }, voice() { me.voice = !(me.voice ?? hosting); S.setVoice(me.voice); saveMe(); sheet(SH.menu); return 1; },
  auto() { opt(o => { o.auto = !o.auto; if (o.auto) Object.assign(o, G.suggest(g.players.length)); }); }, wolves(d) { opt(o => { o.auto = false; o.wolves = Math.max(1, Math.min(5, o.wolves + +d)); }); }, shadow() { opt(o => { o.auto = false; o.shadow = !o.shadow; }); }, spec(r) { opt(o => { o.auto = false; o.on = o.on.includes(r) ? o.on.filter(x => x !== r) : [...o.on, r]; }); }, opt(k) { opt(o => o[k] = !o[k]); }, mins(d) { opt(o => o.mins = Math.max(1, Math.min(15, o.mins + +d))); }
};
function tapPlayer(id) {
  if (!v || !targets().some(p => p.id === id)) return; sfx('tap'); if (v.phase === 'day') { send({ a: 'point', v: v.acc[v.id] === id ? null : id }); return; }
  sel = sel === id ? null : id; if (sel) X.view('focus', id, v.phase === 'night' ? 5.6 : 5, .5, v.phase === 'night' ? .7 : 1.2); else X.view('home'); if (sel && v.phase === 'night' && G.isW(v.role)) send({ a: 'aim', v: sel }); paint(); marks();
}
document.addEventListener('click', e => { S.wake(); const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const s = A[b.dataset.a](b.dataset.v); if (!['pick', 'act'].includes(b.dataset.a)) sfx('tap'); if (!s) { paint(); marks(); } });
for (const [t, on] of [['pointerdown', 1], ['pointerup', 0], ['pointercancel', 0]]) document.addEventListener(t, e => { if (!on) hold(false); else if (e.isPrimary && e.button === 0 && e.target.closest('[data-hold]')) hold(true); });
document.addEventListener('contextmenu', e => { if (e.target.closest('[data-hold]')) e.preventDefault(); });
document.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && e.target.closest?.('[data-hold]')) { e.preventDefault(); hold(true); } }); document.addEventListener('keyup', () => hold(false));
addEventListener('blur', () => hold(false)); document.addEventListener('visibilitychange', () => { if (document.hidden) hold(false); });
document.addEventListener('input', e => { if (e.target.id === 'name') { me.n = e.target.value; const t = X.people.get('me'); if (t) t.el.children[1].textContent = me.n || 'You'; } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'name') A.enter(), paint(); if (e.key === 'Enter' && e.target.id === 'code') A.code(), paint(); });

setInterval(() => { if (hosting && g) { if (G.tick(g)) push(); } }, 500);
setInterval(() => { if (hosting && g) { onView(G.viewFor(g, keys[me.key])); saveHost(); } else if (net) { hello(); if (v && Date.now() - lastView > 11000) paint(); } }, 3000);
setInterval(() => { const c = $('clk'), tb = $('tbar'); tb.hidden = !c || !leftAt; if (!c || !leftAt) return; tb.firstChild.style.transform = `scaleX(${Math.min(1, Math.max(0, (leftAt - Date.now()) / (total || 1)))})`; const s = Math.max(0, Math.ceil((leftAt - Date.now()) / 1000)); c.textContent = (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); if (s <= 10 && s > 0 && s !== lastTick && !v.done) sfx('tick'); lastTick = s; }, 250);

/* ---------- start ---------- */
try {
  const gl = (() => { try { const c = document.createElement('canvas'); return !!c.getContext('webgl2'); } catch { return false; } })();
  // without 3D graphics the game still plays, using the buttons below the picture
  flat = !gl; X = !gl ? new Proxy({ people: new Map() }, { get: (t, k) => k === 'then' ? undefined : t[k] ?? (() => { }) }) : await createScene($('c'), $('tags'), p => $('bar').style.width = 4 + p * 96 + '%'); X.onTap(tapPlayer); S.setSound(me.sound); $('load').classList.add('gone');
  if (!gl) say('This phone can\u2019t show the 3D camp, but you can still play.');
  const c = cleanCode(location.hash.slice(1)), r = store.get('room', null); if (c.length === 5 && !(r && r.code === c)) { room = c; scr = 'me'; preview(); } paint();
  addEventListener('hashchange', () => { const h = cleanCode(location.hash.slice(1)); if (h.length === 5 && h !== room && !net) { room = h; hosting = false; scr = 'me'; preview(); paint(); } });
} catch (e) { console.error(e); $('loadt').innerHTML = 'The 3D camp couldn\u2019t load on this phone. Check your signal and reload, or play the <a href="one-phone.html" style="color:inherit">one-phone version</a>.'; }
