import { createScene, CHARS } from './scene.js';
import { joinRoom, newCode, cleanCode } from './net.js';
import * as G from './rules.js';
import * as S from './sound.js';
import qrcode from './qr.js';

const $ = id => document.getElementById(id), E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('wac3-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { v === null ? localStorage.removeItem('wac3-' + k) : localStorage.setItem('wac3-' + k, JSON.stringify(v)); } catch { } } };
const rid = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
let me = store.get('me', { key: rid(), n: '', ch: Math.random() * 5 | 0, col: Math.random() * 8 | 0, sound: true }); const saveMe = () => me.tmp || store.set('me', me); saveMe();
if (store.get('rules', 0) !== 7) { store.set('host', null); store.set('room', null); store.set('rules', 7); } // a round saved under older rules can't go on
const HUES = ['#c4452f', '#d9902f', '#8fb03a', '#3fa05a', '#35a0a0', '#4a6fd0', '#8a52c8', '#c8489a'];
const LOOKS = ['Wanderer', 'Mage', 'Knight', 'Barbarian', 'Scout'];
const D = { menu: 'M4 6h16M4 12h16M4 18h16', wolf: 'M4 3l4 4h8l4-4-1 10-7 8-7-8zM9 12h.01M15 12h.01', villager: 'M12 4L3 20h18zM12 11l-3 9M12 11l3 9', seer: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', healer: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM12 9v6M9 12h6', hunter: 'M9 3a15 15 0 0 1 12 12M9 3l12 12M3 21L17 7M3 21v-5M3 21h5', witch: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9', jester: 'M5 18L3 8l6 4 3-8 3 8 6-4-2 10zM5 21h14', elder: 'M12 21v-8M12 13l-4-3M12 15l4-3M12 3a6 6 0 0 0-5 9 4 4 0 0 0 5 1 4 4 0 0 0 5-1 6 6 0 0 0-5-9z' }; D.shadow = D.wolf; const ICON = Object.fromEntries(Object.entries(D).map(([k, d]) => [k, `<path d="${d}"/>`])), svg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

let flat = false, X, scr = 'title', v = null, prev = null, sel = null, life = false, net = null, g = null, hosting = false, room = '', lastView = 0, story = '', storyT = [], lastTick = 0, leftAt = 0, dreadful = '', relays = 0, resend = [], tox = false, picked = null, asked = 0, holdId = null, held = false, showVotes = false, total = 0;

/* ---------- small helpers ---------- */
const btn = (a, t, c = '', val = '', x = '') => `<button class="${c}" data-a="${a}" data-v="${E(val)}" ${x}>${t}</button>`;
const mark = r => `<i class="mk ${G.isW(r) ? 'bad' : ''}">${svg(r)}</i>`;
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
let warn = ''; const hint = t => warn || (sel ? 'Choice saved. Hold to check it.' : t); // the same words on every phone
let pressing = false; const lift = () => { if (pressing) { pressing = false; setTimeout(paint); } };
document.addEventListener('pointerdown', e => { pressing = !!e.target.closest?.('#panel button'); }, true); for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => setTimeout(lift), true); addEventListener('blur', lift);
function paint() {
  const p = $('panel'), sc = p.querySelector('.chips')?.scrollLeft || 0, py = p.scrollTop, html = panel(); const th = topbar(); if ($('top')._h !== th) $('top').innerHTML = $('top')._h = th; if (held) { showCard(); if (!v?.role) hold(false); return; } // never swap the button under a finger
  if (pressing && html !== p._h) return; // it repaints as soon as the finger lifts
  if (html !== p._h) { p._h = html; p.innerHTML = html; const c = p.querySelector('.chips'); if (c) c.scrollLeft = sc; p.scrollTop = py; }
  const l = p.querySelector('.chips,.cast,.votes'); if (l) { const f = () => l.classList.toggle('more', l.scrollHeight - l.clientHeight - l.scrollTop > 6); l.onscroll = f; f(); }
  p.className = scr === 'title' ? 'bare' : ''; layout();
}
const layout = () => X?.setInset(innerWidth >= 900 ? 0 : Math.min(innerHeight * .62, $('panel').offsetHeight) * (scr === 'title' ? .72 : .86)); addEventListener('resize', layout);
function topbar() {
  if (scr !== 'room' || !v) return scr === 'title' ? '' : `<span></span>`;
  const t = { lobby: ['At the fire', `${v.players.length} of 16`], roles: ['Your secret', ''], ask: ['A question', `${v.count} of ${v.players.filter(p => p.up).length} are done`], night: ['Night ' + v.night, `${v.count} of ${v.players.filter(p => p.up).length} are done`], dawn: ['Morning', ''], day: ['Day ' + (v.night + 1), 'Find the wolves'], vote: ['The vote', `${v.count} of ${v.players.filter(p => p.up).length} voted`], verdict: ['The vote', ''], hunter: ['One last shot', ''], shot: ['One last shot', ''], end: ['Game over', ''] }[v.phase];
  return `<div><b class="clock">${t[0]}</b><small>${t[1]}</small></div><div class="row">${['ask', 'day', 'night', 'vote', 'hunter'].includes(v.phase) ? '<b class="clock" id="clk"></b>' : ''}${btn('menu', svg('menu'), 'round', '', 'aria-label="Menu"')}</div>`;
}
const quiet = () => ['night', 'ask'].includes(v?.phase); // choices nobody else may see
const chips = (list, sub = () => '', a = 'pick') => `<div class="chips">${list.map(p => btn(a, `<span dir="auto"><i style="background:${HUES[p.col] || '#888'}"></i>${E(p.n)}</span>${sub(p) ? `<small>${sub(p)}</small>` : ''}`, sel === p.id && !quiet() ? 'on' : '', p.id, quiet() ? '' : `aria-pressed="${sel === p.id}"`)).join('')}</div>`;
const bluff = () => !v?.free ? '' : `<p>${v.free.length ? `<b>Nobody got these roles:</b> ${v.free.map(r => G.ROLE[r][0]).join(', ')}. Say you\u2019re one of them. The real one can\u2019t speak up, because there isn\u2019t one.` : 'Every special role is taken, so say you\u2019re a Villager.'}</p>${v.mask ? `<p>If the Seer looks at you, they see <b>${was(v.mask)}</b>.</p>` : ''}`;
/* Everything secret lives on one card that only shows while a finger is down, so at night a neighbor sees the same screen on every phone. */
const NIGHT = { wolf: 'Choose who your pack eats. Most picks wins.', shadow: 'Choose who your pack eats. Most picks wins.', seer: 'Choose someone. If you live until morning, hold again to learn their role.', healer: 'Choose who to guard.' };
const badPick = id => !id || v?.phase !== 'night' ? '' : id === v.id && pl(v.id)?.up && v.role !== 'healer' ? 'You can\u2019t choose yourself.' : G.isW(v.role) && G.isW(pl(id)?.r) ? `${nm(id)} is in your pack. Choose someone else.` : v.role === 'healer' && id === v.heal ? `You guarded ${nm(id)} last night. Choose someone else.` : '';
const tip = c => c.k === 'free' ? `Nobody in this game is the <b>${G.ROLE[c.r][0]}</b>.` : c.k === 'spec' ? `One of <b>${nm(c.a[0])}</b> and <b>${nm(c.a[1])}</b> has a special role. The other doesn\u2019t.` : `One of <b>${nm(c.a[0])}</b>, <b>${nm(c.a[1])}</b> and <b>${nm(c.a[2])}</b> is a wolf.`;
function secret() {
  if (!v?.role) return ''; if (v.phase === 'ask') return `<h2>Your question</h2><p class="big">${v.ask.q}</p><p>Tap the person who fits best. Some of you have a different question.</p>${sel || picked?.id ? `<p class="pick">${v.done ? 'Locked in' : 'Your choice'}: <b>${nm(v.done ? picked?.id : sel)}</b></p>` : ''}`;
  const r = v.role, o = v.players, up = pl(v.id)?.up, mates = o.filter(p => p.id !== v.id && G.isW(p.r)), li = []; let t = '', acts = '';
  if (G.isW(r)) t += `<p>${mates.length ? 'Your pack: <b>' + mates.map(p => E(p.n) + (p.up ? '' : ' (gone)')).join(', ') + '</b>' : 'You hunt alone.'}</p>`;
  if (v.hit) t += '<p><b>The wolves came for you once. You won\u2019t survive another attack.</b></p>';
  if (v.phase === 'night' && up) {
    const c = v.done ? picked : { id: sel, life, tox }, bad = !v.done && badPick(sel);
    if (r === 'witch') { const can = !v.done; t += `<p><b>Your choice alone does nothing.</b> ${can && (v.life || v.poison) ? 'To use a potion, slide your finger up to it and let go.' : ''}</p>`; if (can) acts = `<div class="acts">${v.life ? `<button data-opt="life" class="${life ? 'yes' : ''}">Save tonight\u2019s victim<b>${life ? 'Yes' : 'No'}</b></button>` : ''}${v.poison ? `<button data-opt="tox" class="${tox ? 'yes' : ''}">${sel ? 'Poison ' + nm(sel) : 'Poison: tap a name first'}<b>${tox ? 'Yes' : 'No'}</b></button>` : ''}</div>`; if (!v.life && !v.poison) t += '<p>Both potions are gone.</p>'; }
    else t += `<p><b>${NIGHT[r] || 'You have no power at night. Tap who you suspect most. The story at the end shows who was right.'}</b></p>`;
    if (c?.id) t += `<p class="pick">${v.done ? 'Locked in' : 'Your choice'}: <b>${nm(c.id)}</b>${v.done && r === 'witch' ? `<br>${[c.life && 'You saved tonight\u2019s victim.', c.tox && 'You poisoned them.'].filter(Boolean).join(' ') || 'You used no potion.'}` : ''}${bad ? `<br>${bad}` : ''}</p>`;
    if (v.bite) for (const [a, b] of Object.entries(v.bite)) if (a !== v.id) li.push(`${nm(a)} picked <b>${nm(b)}</b>`);
  }
  if (v.phase === 'day' && v.ask?.mine) t += `<p class="pick"><b>Your question was different:</b> ${v.ask.mine}</p>`;
  if (v.phase === 'day' && v.clue && up) t += `<p class="pick">${v.tip ? `<b>You found a clue.</b> ${tip(v.tip)} Share it, hide it or lie about it.` : 'No clue for you this morning.'}</p>`;
  if (v.sure && !v.seen?.[v.sure]) li.push(`<b>${nm(v.sure)}</b> isn\u2019t a wolf. You knew that from the start`);
  if (r === 'seer') for (const [id, x] of Object.entries(v.seen || {}).reverse()) li.push(`<b>${nm(id)}</b> is ${was(x)}${v.opt.shadow && !G.isW(x) && id !== v.sure ? ', or the Shadow wolf in disguise' : ''}`);
  return `<div class="row">${mark(r)}<h2>You\u2019re ${was(r)}</h2></div><p>${G.ROLE[r][1]}</p>${t}${li.length ? `<ul>${li.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}${G.isW(r) && up ? bluff() : ''}${acts}`;
}
const holdBtn = (t = 'Hold to see your role') => `<button class="hold" data-hold>${t}</button>`;
function showCard(h = secret()) { const c = $('secret'); if (c._h !== h) c.innerHTML = c._h = h; }
function hold(on) {
  if (on === held || on && !v?.role) return; held = on; $('secret').hidden = !on; showCard(on ? secret() : '');
  if (on) { const r = document.querySelector('[data-hold]').getBoundingClientRect(), c = $('secret').style; c.left = r.left + r.width / 2 + 'px'; c.bottom = innerHeight - r.top + 12 + 'px'; c.maxHeight = r.top - 70 + 'px'; c.minHeight = Math.min(r.top - 70, 300) + 'px'; } // right above the finger, where a hand can shield it
  if (!on) { if (v?.phase === 'roles') story = 'shown'; paint(); }
}
const votesList = e => { const by = {}; for (const [a, b] of Object.entries(e.votes)) (by[b] ||= []).push(a); const row = (t, l, c = '') => `<li class="${c}"><b dir="auto">${t}</b><span dir="auto">${l.map(id => `<i style="--k:${HUES[pl(id)?.col] || '#888'}">${nm(id)}</i>`).join('')}</span></li>`;
  return `<ul class="votes">${Object.keys(by).filter(k => k !== '-').sort((a, b) => by[b].length - by[a].length).map(k => row(`${nm(k)} <em>${by[k].length}</em>`, by[k], k === e.out ? 'out' : '')).join('')}${by['-'] ? row(`Skipped <em>${by['-'].length}</em>`, by['-']) : ''}${e.miss?.length ? row('Didn\u2019t vote', e.miss) : ''}</ul>`; };
function targets() { // who this player may tap right now
  if (!v || scr !== 'room') return []; const o = v.players.filter(p => p.up && p.id !== v.id), mine = pl(v.id); if (v.done && v.phase !== 'day') return []; if (v.phase === 'ask') return mine?.up ? o : []; if (v.phase === 'vote' && v.final) return mine?.up || v.ghost ? o.filter(p => v.final.includes(p.id)) : []; if (!mine?.up && (v.phase === 'night' || v.phase === 'vote' && v.ghost)) return o; if (v.phase === 'hunter') return v.ev.by === v.id ? o : []; if (!mine?.up) return []; if (v.phase === 'day') return o; if (v.done) return [];
  if (v.phase === 'vote') return o; if (v.phase === 'night') return v.players.filter(p => p.up); return []; // the same names on every phone; the card says who doesn't work
}
function talk() { // something to start the conversation
  const s = v.starter, a = v.ask, t = a?.pick[s?.id]; if (!s) return '';
  return `${a ? `<p>Most of you were asked: <b>${a.q}</b></p><ul class="asks">${v.players.filter(p => a.pick[p.id]).map(p => `<li><b dir="auto">${E(p.n)}</b><span>\u2192</span><b dir="auto">${nm(a.pick[p.id])}</b></li>`).join('')}</ul><p class="dim">Some had a different question. Wolves get it more often, but campers do too.</p>` : v.clue ? '<p class="dim">One of you woke up with a clue. Hold to see if it\u2019s you.</p>' : ''}<p class="first"><b>${nm(s.id)} starts:</b> ${t ? `why did you point at ${nm(t)}?` : G.START[s.q]}</p>`;
}
function panel() {
  if (scr === 'title') { const back = store.get('room', null); return `<h1 class="c">Wolves at camp</h1><p class="c">Everyone on their own phone. Someone at the fire is lying.</p>${back && Date.now() - back.t < 3 * 36e5 ? btn('back', `Return to camp ${E(back.code)}`, 'go') : ''}${btn('host', 'Start a camp', back ? '' : 'go')}${btn('join', 'Join a camp')}<div class="row" style="justify-content:center">${btn('rules', 'How to play', 'txt')}<a class="btn txt" href="one-phone.html">Play on one phone</a></div>`; }
  if (scr === 'code') return `<div class="row sp"><h2>Join a camp</h2>${btn('title', 'Back', 'txt')}</div><p class="dim">Scan the QR code on your friend\u2019s phone, or type the code.</p><input class="code" id="code" type="text" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODE" aria-label="Camp code" value="${E(room)}">${btn('code', 'Next', 'go')}`;
  if (scr === 'me') return `<div class="row sp"><h2>Who are you?</h2>${btn('title', 'Back', 'txt')}</div><input id="name" type="text" maxlength="14" autocomplete="off" placeholder="Your name" aria-label="Your name" dir="auto" value="${E(me.n)}"><div class="row">${btn('ch', '\u2039', '', -1, 'aria-label="Previous character"')}<b class="gr c">${LOOKS[me.ch]}</b>${btn('ch', '\u203a', '', 1, 'aria-label="Next character"')}</div><div class="sw">${HUES.map((h, i) => btn('col', '', me.col === i ? 'on' : '', i, `style="background:${h};--k:${h}" aria-label="Color ${i + 1}"`)).join('')}</div>${btn('enter', hosting ? 'Light the fire' : 'Join camp ' + E(room), 'go')}`;
  if (!v && !hosting && relays && asked && Date.now() - asked > 9000) return `<h2>No answer from ${E(room)}</h2><p class="dim">Check the code on the host\u2019s phone. If it\u2019s right, ask them to keep the game open. We\u2019re still trying.</p>${btn('recode', 'Change the code', 'go')}${btn('leave', 'Cancel')}`;
  if (!v) return `<h2>Walking to camp ${E(room)}\u2026</h2><p class="dim" id="wait">${relays ? 'Looking for the host. They need to have the game open.' : 'Connecting. This needs a little signal.'}</p>${btn('leave', 'Cancel')}`;
  const o = v.players, mine = pl(v.id), T = targets(), up = o.filter(p => p.up), dead = mine && !mine.up, lost = !hosting && Date.now() - lastView > 11000 ? `<p class="note">Lost the host\u2019s phone. Ask them to keep the game open.</p>` : '';
  const ghost = `<p><b>You\u2019re a ghost now.</b> Argue, accuse and help the living, but never share what you learned at night.</p>`;
  if (v.phase === 'lobby') { const pr = v.host && G.problem(o.length, v.opt); return `${lost}<div class="row"><div class="gr"><p class="net ${relays ? 'ok' : ''}">${relays ? 'Connected' : 'Connecting\u2026 needs signal'}</p><p class="dim">Friends scan this, or enter</p><div class="code">${E(v.code)}</div><div style="margin-top:8px">${btn('share', 'Share link')}</div></div><div class="qr">${QR()}</div></div>${v.host ? `<div class="row">${btn('bot', 'Add a bot', 'gr', '', o.length > 15 ? 'disabled' : '')}${btn('roles', 'Roles', 'gr')}${btn('who', 'Players', 'gr')}</div>${pr ? `<p class="dim c">${pr}</p>` : ''}${btn('begin', 'Start the game', 'go beat', '', pr ? 'disabled' : '')}` : `<p class="c">You\u2019re in. Waiting for the host to start.</p>${btn('edit', 'Change my look')}`}`; }
  if (v.phase === 'roles') return `<h2>Your secret role</h2><p class="dim">Hold the button to see it. Let go and it\u2019s hidden again.</p>${holdBtn()}${v.done ? '<p class="dim c">Waiting for the others.</p>' : story === 'shown' ? btn('ready', 'Got it', 'go') : ''}`;
  if (v.phase === 'ask') return dead ? ghost : v.done ? `<h2>Answer locked in</h2><p class="dim">Everyone\u2019s answers show at the same moment.</p>${holdBtn('Hold to read your question')}${lost}` : `<h2>Who fits best?</h2><p class="dim">${hint('Hold to read your question, then tap a name. Don\u2019t read it out loud.')}</p>${chips(T)}${btn('act', 'Lock it in', 'go')}${holdBtn('Hold to read your question')}${lost}`;
  if (v.phase === 'night') { if (dead) return v.done ? `<h2>Watching\u2026</h2><p class="dim">The end screen shows if you were right.</p>${holdBtn()}${lost}` : `<h2>Who\u2019s the wolf?</h2><p class="dim">${sel ? `Your guess: <b>${nm(sel)}</b>` : 'Ghosts guess too. The end screen shows who had the best nose.'}</p>${chips(T)}${btn('act', 'Lock it in', 'go')}${lost}`; if (v.done) return `<h2>Eyes shut\u2026</h2><p class="dim">Locked in. Waiting for the rest of the camp.</p>${holdBtn()}${lost}`;
    return `<h2>Choose someone</h2><p class="dim">${hint('Everyone taps a name, so nobody stands out.')}</p>${chips(T)}${btn('act', 'Lock it in', 'go')}${holdBtn('Hold for your role and choice')}${lost}`; }
  if (v.phase === 'day') { const mineP = v.acc[v.id]; return `${lost}${talk()}${dead ? ghost : `<p>${mineP ? `You\u2019re pointing at <b>${nm(mineP)}</b>. Tap them again to stop.` : 'Tap a player to point at them.'}</p>`}${flat && !dead ? chips(T) : ''}${dead ? '' : btn('vready', v.done ? `Waiting for others (${v.ready} of ${v.need})` : `Ready to vote (${v.ready} of ${v.need})`, v.done ? 'on' : 'go')}${holdBtn('Hold for your role and notes')}<div class="row" style="justify-content:center">${v.last ? btn('votes', 'Last vote', 'txt') : ''}${v.host ? btn('skip', 'Start the vote now', 'txt') : ''}</div>`; }
  if (v.phase === 'vote') { if (dead) return v.ghost && !v.done ? `<h2>Use your ghost vote?</h2><p class="dim">You have one vote left for the whole game.</p>${chips(T)}${btn('act', sel ? 'Vote for ' + nm(sel) : 'Tap someone', 'go', '', sel ? '' : 'disabled')}${btn('skipvote', 'Save it for later', 'txt')}${lost}` : ghost; if (v.done) return `<h2>Vote sealed</h2><p class="dim">${v.vote === '-' ? 'You skipped.' : 'You chose ' + nm(v.vote) + '.'} Waiting for the others.</p>${lost}`; return `<h2>${v.final ? 'Final vote' : 'Who should go?'}</h2><p class="dim">${v.final ? 'Nobody had enough votes. Choose between the top names. ' : ''}Someone leaves with ${Math.floor(up.length / 2) + 1} votes or more.</p>${chips(T, p => { const n = Object.values(v.acc || {}).filter(x => x === p.id).length; return n ? n + ' pointed' : ''; })}${btn('act', sel ? 'Vote for ' + nm(sel) : 'Tap someone', 'go', '', sel ? '' : 'disabled')}${btn('skipvote', 'Skip my vote', 'txt')}${lost}`; }
  if (v.phase === 'hunter') return v.ev.by === v.id ? `<h2>Take your last shot</h2><p class="dim">You were the Hunter. Bring someone with you.</p>${chips(T)}${btn('act', sel ? 'Shoot ' + nm(sel) : 'Tap someone', 'go', '', sel ? '' : 'disabled')}${btn('skipvote', 'Lower the bow', 'txt')}` : `<h2>${nm(v.ev.by)} was the Hunter</h2><p class="dim">And the Hunter has one arrow left.</p>`;
  if (v.phase === 'end') { const w = v.ev.win, L = [...o].sort((a, b) => G.isW(b.r) - G.isW(a.r) || (b.r !== 'villager') - (a.r !== 'villager')), won = p => w === 'jester' ? p.r === 'jester' : w === 'wolves' ? G.isW(p.r) : w === 'camp' && !G.isW(p.r) && p.r !== 'jester';
    return `<div class="row sp"><h2>${WIN[w]}</h2>${btn('log', 'The story', 'txt')}</div>${v.ev.doom ? '<p class="dim">Nobody left could stop them at night.</p>' : ''}<ul class="cast">${L.map(p => `<li class="${won(p) ? 'won' : ''} ${p.up ? '' : 'out'}">${mark(p.r)}<span><b dir="auto">${E(p.n)}</b><small>${G.ROLE[p.r]?.[0] || ''}${v.nose?.[p.id] ? `, ${v.nose[p.id][0]} of ${v.nose[p.id][1]} hunches right` : ''}</small></span>${v.score?.[p.id] ? `<em aria-label="${v.score[p.id]} wins">${v.score[p.id]}</em>` : ''}</li>`).join('')}</ul><p class="dim c">The number is how many rounds each player has won.</p>${v.host ? btn('again', 'Play again', 'go') : '<p class="dim c">The host can start another round.</p>'}`; }
  return story ? `<p class="c">${story}</p>${showVotes ? votesList(v.ev) : ''}` : '';
}
const WIN = { camp: 'The camp survives', wolves: 'The wolves feast', jester: 'The Jester fooled you all', none: 'Nobody is left' };
let qrFor = '', qrSvg = ''; const QR = () => { if (qrFor !== room) { const q = qrcode(0, 'M'); q.addData(link()); q.make(); qrSvg = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); qrFor = room; } return qrSvg; };

/* ---------- the story: what the 3D camp does as the game moves ---------- */
function marks() { // name tags, rings and pointing
  if (!X || !v) return; const T = new Set(targets().map(p => p.id)), acc = v.phase === 'day' ? Object.values(v.acc) : []; for (const p of v.players) { const q = X.people.get(p.id); if (!q) continue; q.sel = v.phase === 'day' ? v.acc[v.id] === p.id && '#ff4a2a' : !quiet() && sel === p.id; q.hint = !quiet() && T.has(p.id) && !sel; q.el.classList.toggle('me', p.id === v.id); q.el.classList.toggle('off', !p.on);
    const n = acc.filter(x => x === p.id).length; q.el.lastChild.textContent = !p.on ? 'Offline' : n ? n + (n > 1 ? ' fingers' : ' finger') : v.phase === 'verdict' && story ? tally(p.id) : v.phase === 'end' ? G.ROLE[p.r]?.[0] || '' : !p.up && p.pub ? G.ROLE[p.pub][0] : ''; }
}
const tally = id => { const n = Object.values(v.ev.votes).filter(x => x === id).length; return n ? n + (n > 1 ? ' votes' : ' vote') : ''; };
function stand() { // put everybody where they belong, without a film
  const hide = new Set(); if (['dawn', 'verdict', 'shot'].includes(v.phase)) [...(v.ev.dead || []).map(d => d.id), v.ev.out, v.phase === 'shot' && v.ev.id].forEach(i => i && hide.add(i)); if (v.phase === 'hunter' || v.phase === 'shot') hide.add(v.ev.by);
  for (const p of v.players) { const q = X.people.get(p.id); if (!q || hide.has(p.id)) continue; if (!p.up) { q.dress(p.pub || null); X.setDead(q, true); } else { X.setDead(q, false); q.dress(null); } }
}
function enter() {
  const ph = v.phase, dead = !pl(v.id).up; unstory(); sel = null; life = tox = false; picked = null; warn = ''; X.stop(); leftAt = v.left ? Date.now() + v.left : 0; stand(); total = v.left;
  const M = (m, s) => { X.mood(m, s); S.mood(m); };
  if (ph === 'lobby') { M('night'); X.sitAll(); X.prowl(); X.view('orbit'); }
  if (ph === 'roles') { M('night'); X.sitAll(); X.view('home'); sfx('go'); S.speak('Look at your secret role. Show nobody.'); if (v.done) story = 'shown'; }
  if (ph === 'ask') { M('night'); X.sitAll(); X.view('home'); sfx('go'); banner('Who fits best?'); later(1.6, () => banner()); S.speak('Hold to read your question. Then tap a name.'); }
  if (ph === 'night') { M('night', .8); X.prowl(); X.sleepAll(dead ? [] : [v.id]); X.view('moon'); sfx('howl'); banner('Night falls'); S.speak('Night falls. Everyone, look at your own phone.'); later(1.6, () => { banner(); X.view('home'); }); }
  if (ph === 'dawn') { M('night', 3); const e = v.ev, big = e.dead.length || e.saved; story = 'Something moves between the trees\u2026'; S.speak(big ? 'Something moves between the trees.' : 'The night is quiet.'); X.attack(e, sfx); S.mood('dawn'); later(big ? 6.2 + (e.dead.length > 1 ? 2.2 : 0) : 1.4, () => { const d = e.dead; story = d.length ? d.map(x => `<b>${nm(x.id)}</b> ${x.r ? 'was ' + was(x.r) : 'is out'}.`).join('<br>') : e.saved ? 'Claw marks on a tent, but nobody was hurt.' : 'Not a scratch. For now.'; banner(d.length ? d.map(x => nm(x.id)).join(' and ') + (d.length > 1 ? ' are gone' : ' is gone') : 'Everyone woke up'); S.speak(d.length ? d.map(x => pl(x.id).n).join(' and ') + ' did not wake up.' : 'Everyone woke up.'); if (d.some(x => x.id === v.id)) flash(); paint(); marks(); }); }
  if (ph === 'day') { M('day'); X.sitAll(); X.view('home'); sfx('go'); banner(v.night ? 'Find the wolves' : 'Look who pointed at whom'); later(v.night ? 1.6 : 2.6, () => banner()); if (!v.night && v.ask) { for (const [a, b] of Object.entries(v.ask.pick)) { const p = X.people.get(a), q = X.people.get(b); if (p && q && !p.dead) { X.stand(p); p.face(q.pos); p.play('Interact', true); } } later(4, () => { X.sitAll(); }); } S.speak(v.night ? 'The camp is awake. Find the wolves.' : 'Look who pointed at whom. Then find the wolves.'); }
  if (ph === 'vote') { M('dusk'); X.sitAll(); X.view('home'); sfx('drum'); banner(v.final ? 'Final vote' : 'Time to vote', v.final ? v.final.map(nm).join(' or ') : ''); later(1.8, () => banner()); S.speak(v.final ? 'Final vote.' : 'Time to vote.'); }
  if (ph === 'verdict') { S.mood('dusk'); const e = v.ev; X.verdict(e, sfx); story = 'The camp has decided\u2026'; later(2.1, () => { showVotes = true; paint(); }); if (e.out) { later(2.1, () => banner(nm(e.out))); later(4.5, () => { story = e.r ? G.isW(e.r) ? 'Good nose, everyone.' : 'That was not a wolf.' : 'You\u2019ll find out who they were at the end.'; banner(nm(e.out), e.r ? 'was ' + was(e.r) : 'walks into the dark'); S.speak(pl(e.out).n + (e.r ? ' was ' + was(e.r) : ' walks into the dark')); paint(); marks(); }); } else later(2, () => { story = { tie: 'It\u2019s a tie, so nobody leaves.', even: 'As many people skipped as voted for one player, so nobody leaves.', skip: 'Most of you skipped, so nobody leaves.', none: 'Nobody voted, so nobody leaves.', few: 'More than half of you must agree, so nobody leaves.' }[e.why] || ''; banner(e.why === 'tie' ? 'It\u2019s a tie' : 'Nobody leaves'); paint(); marks(); }); }
  if (ph === 'hunter') { M('dusk'); const q = X.people.get(v.ev.by); if (q) { q.ghost(false); q.dress('hunter'); q.dead = false; q.stone.visible = false; X.stand(q, 'hunter'); } X.sitAll(); if (q) X.stand(q, 'hunter'); v.ev.by === v.id ? X.view('home') : X.view('focus', v.ev.by, 5, .5, 1.3); sfx('drum'); S.speak(pl(v.ev.by).n + ' was the Hunter.'); }
  if (ph === 'shot') { X.shot(v.ev, sfx); const e = v.ev; story = e.id ? 'The arrow flies\u2026' : 'The Hunter lowers the bow.'; if (e.id) later(3, () => { banner(nm(e.id) + ' is hit', e.r ? 'and was ' + was(e.r) : ''); story = e.r && G.isW(e.r) ? 'A perfect last shot.' : 'The camp falls silent.'; paint(); }); }
  if (ph === 'end') { const w = v.ev.win; X.finale(v.ev, sfx); S.mood(w === 'wolves' ? 'night' : 'day'); const t = WIN[w]; banner(t); later(3.5, () => banner()); S.speak(t); }
}
function onView(n) {
  lastView = Date.now(); const fresh = !v; prev = v; v = n; if (v.gone) { v = null; return; } if (scr !== 'room' && scr !== 'me') scr = 'room'; if (scr === 'me' && !editing) scr = 'room'; if (v.left) leftAt = Date.now() + v.left;
  if (!hosting) store.set('room', { code: room, t: Date.now() }); if (scr === 'me') return;
  X.setMe(v.id); X.setPlayers(v.players); if (prev && v.phase === 'lobby' && v.players.length > prev.players.length) sfx('pop');
  if (fresh || prev.ph !== v.ph) enter(); else { if (quiet() && v.done && !prev.done) sel = null;
    if (v.phase === 'day') for (const [a, b] of Object.entries(v.acc)) if (prev.acc?.[a] !== b) { const p = X.people.get(a), q = X.people.get(b); if (p && q && !p.dead) { X.stand(p); p.face(q.pos); p.play('Interact', true, .2, 1.1); setTimeout(() => { if (v?.phase === 'day' && !p.dead) { p.pos.copy(p.seat); p.play('Sit_Chair_Idle'); p.face(q.pos); } }, 1500); } } }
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
let conn = 0; async function connect(asHost) {
  const mine = ++conn, only = f => m => mine === conn && f(m); asked = Date.now();
  net?.close(); hosting = asHost; scr = 'room'; v = null; lastView = Date.now(); history.replaceState(null, '', '#' + room); paint(); stayAwake();
  if (!asHost && store.get('host', null)?.g?.code === room) { me = { ...me, key: rid(), tmp: 1 }; } // a second tab on the host's own phone
  if (!crypto.subtle) return say('This browser can\u2019t open a camp. Try Safari or Chrome.');
  const link2 = await joinRoom(room, asHost ? 'h' : me.key, only(asHost ? hostGot : guestGot), n => { if (mine !== conn) return; relays = n; if (n && !hosting) hello(); if (hosting && n) push(); paint(); }); if (mine !== conn) return link2.close(); net = link2; if (asHost) push(); else hello();
}
const send = m => { m.ph = v.ph; if (hosting) { if (G.act(g, keys[me.key], m)) push(); return; } const msg = { t: 'act', k: me.key, m }; net.send('h', msg); resend.forEach(clearTimeout); resend = [900, 2400].map(d => setTimeout(() => { if (v && v.ph === m.ph && !v.done) net?.send('h', msg); }, d)); };
function leave(quiet) { conn++; hold(false); if (net) { if (hosting) Object.keys(keys).forEach(k => k !== me.key && net.send(k, { t: 'end' })); else if (!quiet) net.send('h', { t: 'bye', k: me.key }); const n = net; setTimeout(() => n.close(), 500); } net = null; if (hosting) store.set('host', null); store.set('room', null); g = null; v = null; hosting = false; room = ''; keys = {}; unstory(); history.replaceState(null, '', location.pathname); X.stop(); X.setPlayers([]); X.mood('night'); X.prowl(); X.view('title'); scr = 'title'; $('sheet').close(); paint(); }
const say = t => { banner('', ''); $('banner').innerHTML = `<span><small class="note">${E(t)}</small></span>`; setTimeout(banner, 4200); };
let editing = false; const preview = () => { X.stop(); X.setMe('me'); X.setPlayers([{ id: 'me', n: me.n || 'You', ch: me.ch, col: me.col }], true); X.view('focus', 'me', 4.6, .35, 1.25); };

/* ---------- sheets ---------- */
let sheetFn; const sheet = f => { sheetFn = f; const d = $('sheet'), y = d.scrollTop; d.innerHTML = '<div>' + f() + '</div>'; if (!d.open) d.showModal(); d.scrollTop = y; };
const head = t => `<div class="row sp"><h2>${t}</h2>${btn('close', 'Done')}</div>`;
const tg = (a, val, on, t, s) => `<button class="tg" role="switch" aria-checked="${!!on}" data-a="${a}" data-v="${val}"><span><b>${t}</b><small>${s}</small></span><i></i></button>`;
let gone = ''; const playing = () => v && !['lobby', 'end'].includes(v.phase);
const SH = {
  rules: () => `${head('How to play')}<ol><li>One person starts a camp. Everyone else scans the code and joins on their own phone.</li><li>Hold the button to see your secret role. Let go and it\u2019s hidden. Most of you are campers. A few are wolves.</li><li>First, everyone gets a question and taps the person who fits best. A few of you secretly get a different question, and wolves get it more often. The answers show at once, so there\u2019s something to argue about before anyone gets hurt.</li><li>At night, everyone taps a name and locks it in. Hold the button to check what your choice does. If you have no power, tap who you suspect most.</li><li>The wolves also see which roles nobody got, so they can safely pretend to be one. Don\u2019t believe everyone who says they\u2019re the Hunter.</li><li>By day, talk. Tap a player to point at them. Each morning one of you, maybe a wolf, finds a small clue on their card. Share it, hide it or lie.</li><li>Vote. Someone leaves if more than half of the living vote for them, and everyone sees who voted for whom. If nobody has enough, there\u2019s one quick final vote between the top names. You can skip, and skips count like votes for nobody.</li><li>If you\u2019re out, keep talking, but never share what you learned at night. You also have one ghost vote for the rest of the game, and you can guess the wolf each night.</li><li>The camp wins when every wolf is gone. The wolves win once they are half the camp.</li></ol><p class="dim">You need at least 4. It\u2019s best with 6 or more. Bots can fill the empty seats, so two friends can play.</p><h2>The roles</h2>${Object.entries(G.ROLE).map(([k, r]) => `<div class="ro">${mark(k)}<p><b>${r[0]}</b><small>${r[1]}</small></p></div>`).join('')}<h2>Credits</h2><p class="dim">Heroes and werewolf: made with Higgsfield AI. Animations and props: KayKit by Kay Lousberg (CC0). Built with three.js.</p>`,
  menu: () => `${head('Menu')}${tg('sound', '', me.sound, 'Sound', 'Fire, howls and effects.')}${tg('voice', '', me.voice ?? hosting, 'Narrator voice', 'Best on one phone only, so voices don\u2019t overlap.')}${btn('rules', 'How to play')}${hosting && ['roles', 'ask', 'night', 'vote'].includes(v?.phase) ? btn('skip', 'Move on without waiting') : ''}${hosting && playing() ? btn('who', 'Players') : ''}${btn('quit', hosting ? 'Close the camp for everyone' : 'Leave the camp', 'txt')}`,
  quit: () => `<h2>${hosting ? 'Close the camp?' : 'Leave the camp?'}</h2><p>${hosting ? 'The game ends for everyone.' : 'You\u2019ll be out for the rest of this round.'}</p>${btn('close', 'Stay', 'go')}${btn('leave', hosting ? 'Close it' : 'Leave')}`,
  out: () => `<h2>Take ${nm(gone)} out?</h2><p>They\u2019ll be out for the rest of this round.</p>${btn('who', 'Go back', 'go')}${btn('kick', 'Take them out', '', gone)}`,
  votes: () => `${head('Day ' + v.last.day + ' vote')}${votesList(v.last)}`,
  log: () => `${head('What really happened')}<ul>${(v?.log || []).map(l => `<li>${E(l)}</li>`).join('')}</ul>`,
  who: () => `${head('Players')}${playing() ? '<p class="dim">If someone\u2019s phone has gone, the game stops waiting for them after 30 seconds. You can also take them out.</p>' : ''}${g.players.map(p => `<div class="row"><b class="gr" dir="auto">${E(p.n)}</b>${p.id === g.host ? '<span class="dim">Host</span>' : !p.up ? '<span class="dim">Out</span>' : `${p.bot || Date.now() - p.seen < 16000 ? '' : '<span class="dim">Offline</span>'}${playing() ? btn('takeout', 'Take out', '', p.id) : btn('kick', 'Remove', '', p.id)}`}</div>`).join('')}`,
  roles: () => { const n = g.players.length, o = g.opt, pr = G.problem(n, o); return `${head('Roles for ' + n)}${pr ? `<p class="note">${pr}</p>` : ''}${tg('auto', '', o.auto, 'Pick for me', 'A fair mix, drawn in secret when the game starts. Not even you know which roles are out.')}<div class="row"><b class="gr">Werewolves</b><span class="step">${btn('wolves', '\u2212', '', -1, 'aria-label="Fewer wolves"')}<b>${o.wolves}</b>${btn('wolves', '+', '', 1, 'aria-label="More wolves"')}</span></div>${tg('shadow', '', o.shadow, 'Shadow wolf', o.shadow === 'maybe' ? 'A coin flip decides if the wolf is a Shadow. The Seer sees a harmless role instead.' : 'Replaces one wolf. The Seer sees a harmless role instead.')}${o.auto ? `<p><b>Seer${o.on.length > 1 ? `, plus ${n > 5 ? `${o.on.length - 2} to ${o.on.length}` : o.on.length - 1} more</b> drawn from ${G.SPEC.slice(1, -1).map(r => G.ROLE[r][0]).join(', ')} and ${G.ROLE[G.SPEC.at(-1)][0]}.` : '</b> only, in a camp this small.'}</p><p class="dim">Turn off Pick for me to choose them yourself. Then you\u2019ll know which roles are out, so a wolf can\u2019t fool you as easily.</p>` : G.SPEC.map(r => tg('spec', r, o.on.includes(r), ...G.ROLE[r])).join('')}<h2>House rules</h2>${tg('opt', 'reveal', o.reveal, 'Reveal roles on death', 'Turn off for a harder game.')}<div class="row"><b class="gr">Talking time</b><span class="step">${btn('mins', '\u2212', '', -1, 'aria-label="Less time"')}<b style="min-width:62px">${o.mins} min</b>${btn('mins', '+', '', 1, 'aria-label="More time"')}</span></div>`; }
};

/* ---------- taps ---------- */
const opt = f => { f(g.opt); push(); sheet(SH.roles); };
const A = {
  title() { if (editing) { editing = false; scr = 'room'; v = null; hosting ? push() : hello(); return; } scr = 'title'; X.setPlayers([]); X.view('title'); }, host() { hosting = true; room = newCode(); scr = 'me'; preview(); }, join() { hosting = false; room = ''; scr = 'code'; }, code() { const c = cleanCode($('code').value); if (c.length < 5) return say('The code has 5 letters.'); room = c; scr = 'me'; preview(); },
  back() { const h = store.get('host', null), r = store.get('room', null); room = r.code; if (h && h.g.code === room) { g = h.g; keys = h.keys; g.players.forEach(p => p.seen = Date.now()); connect(true); } else connect(false); },
  ch(d) { me.ch = (me.ch + +d + 5) % 5; saveMe(); preview(); }, col(c) { me.col = +c; saveMe(); preview(); }, edit() { editing = true; scr = 'me'; preview(); },
  enter() { me.n = $('name').value.trim(); if (!me.n) { $('name').focus(); return say('Pick a name first.'); } saveMe(); $('name').blur(); X.setPlayers([]); if (editing) { editing = false; scr = 'room'; v = null; if (hosting) { G.join(g, keys[me.key], me.n, me.ch, me.col); push(); } else hello(); return; } if (hosting) { const id = 'p' + rid().slice(0, 6); keys = { [me.key]: id }; g = G.newGame(room, id); G.join(g, id, me.n, me.ch, me.col); store.set('room', { code: room, t: Date.now() }); S.setVoice(me.voice ?? true); connect(true); } else { S.setVoice(!!me.voice); connect(false); } },
  async share() { const d = { title: 'Wolves at camp', text: `Join my camp: ${room}`, url: link() }; try { if (navigator.share) await navigator.share(d); else { await navigator.clipboard.writeText(link()); say('Link copied.'); } } catch { } },
  bot() { G.addBot(g); push(); }, takeout(id) { gone = id; sheet(SH.out); return 1; }, kick(id) { const k = Object.keys(keys).find(k => keys[k] === id); if (k && g.phase === 'lobby') { net.send(k, { t: 'end' }); delete keys[k]; } G.remove(g, id); push(); sheet(SH.who); }, begin() { G.begin(g); push(); }, again() { G.lobby(g); push(); },
  ready() { send({ a: 'ready' }); }, vready() { send({ a: 'ready', v: !v.done }); }, skip() { G.skip(g); G.tick(g); push(); $('sheet').close(); }, life() { life = !life; },
  pick(id) { tapPlayer(id); }, act() { warn = quiet() && (badPick(sel) ? 'That choice won\u2019t work. Hold to see why.' : !sel && !life ? 'Tap a name first.' : ''); if (warn) return; picked = { id: sel, life, tox }; send({ a: 'pick', v: v.role === 'witch' && v.phase === 'night' && pl(v.id).up && !tox ? null : sel, life }); sfx('go'); }, skipvote() { send({ a: 'pick', v: v.phase === 'vote' ? '-' : null }); },
  menu() { sheet(SH.menu); return 1; }, votes() { sheet(SH.votes); return 1; }, rules() { sheet(SH.rules); return 1; }, who() { sheet(SH.who); return 1; }, log() { sheet(SH.log); return 1; }, roles() { sheet(SH.roles); return 1; }, close() { $('sheet').close(); }, leave() { leave(); }, quit() { if (!hosting && !playing()) return leave(); sheet(SH.quit); return 1; }, recode() { leave(true); hosting = false; scr = 'code'; },
  sound() { me.sound = !me.sound; S.setSound(me.sound); saveMe(); sheet(SH.menu); return 1; }, voice() { me.voice = !(me.voice ?? hosting); S.setVoice(me.voice); saveMe(); sheet(SH.menu); return 1; },
  auto() { opt(o => { o.auto = !o.auto; if (o.auto) Object.assign(o, G.suggest(g.players.length)); }); }, wolves(d) { opt(o => { o.auto = false; o.wolves = Math.max(1, Math.min(5, o.wolves + +d)); }); }, shadow() { opt(o => { o.auto = false; o.shadow = !o.shadow; }); }, spec(r) { opt(o => { o.auto = false; o.on = o.on.includes(r) ? o.on.filter(x => x !== r) : [...o.on, r]; }); }, opt(k) { opt(o => o[k] = !o[k]); }, mins(d) { opt(o => o.mins = Math.max(1, Math.min(15, o.mins + +d))); }
};
function tapPlayer(id) {
  if (!v || !targets().some(p => p.id === id)) return; sfx('tap'); if (v.phase === 'day') { send({ a: 'point', v: v.acc[v.id] === id ? null : id }); return; }
  if (quiet()) { sel = id; tox = false; warn = ''; if (v.phase === 'night' && G.isW(v.role) && !badPick(id)) send({ a: 'aim', v: id }); paint(); return; } // nothing on the screen may show who was tapped
  sel = sel === id ? null : id; if (sel) X.view('focus', id, 5, .5, 1.2); else X.view('home'); paint(); marks();
}
document.addEventListener('click', e => { S.wake(); const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; pressing = false; const s = A[b.dataset.a](b.dataset.v); if (!['pick', 'act'].includes(b.dataset.a)) sfx('tap'); if (!s) { paint(); marks(); } });
// one finger holds the card open; slide it onto a potion and let go, or tap the potion with another finger
const optAt = e => document.elementFromPoint(e.clientX, e.clientY)?.closest('#secret [data-opt]'), flip = o => { if (o === 'life') life = !life; else if (sel && !badPick(sel)) tox = !tox; navigator.vibrate?.(25); };
document.addEventListener('pointerdown', e => { if (held) { const b = optAt(e); if (b) { flip(b.dataset.opt); showCard(); } return; } if (e.isPrimary && e.button === 0 && e.target.closest('[data-hold]')) { holdId = e.pointerId; hold(true); } });
document.addEventListener('pointermove', e => { if (held && e.pointerId === holdId) { const b = optAt(e); $('secret').querySelectorAll('[data-opt]').forEach(o => o.classList.toggle('over', o === b)); } });
document.addEventListener('pointerup', e => { if (!held || e.pointerId !== holdId) return; const b = optAt(e); if (b) flip(b.dataset.opt); hold(false); });
document.addEventListener('pointercancel', e => { if (e.pointerId === holdId) hold(false); });
document.addEventListener('contextmenu', e => { if (e.target.closest('[data-hold]')) e.preventDefault(); });
document.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && e.target.closest?.('[data-hold]')) { e.preventDefault(); hold(true); } }); document.addEventListener('keyup', () => hold(false));
addEventListener('blur', () => hold(false)); document.addEventListener('visibilitychange', () => { if (document.hidden) hold(false); });
document.addEventListener('input', e => { if (e.target.id === 'name') { me.n = e.target.value; const t = X.people.get('me'); if (t) t.el.children[1].textContent = me.n || 'You'; } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'name') A.enter(), paint(); if (e.key === 'Enter' && e.target.id === 'code') A.code(), paint(); });

setInterval(() => { if (hosting && g) { if (G.tick(g)) push(); } }, 500);
setInterval(() => { if (scr === 'room' && !v && !hosting) paint(); if (hosting && g) { onView(G.viewFor(g, keys[me.key])); saveHost(); } else if (net) { hello(); if (v && Date.now() - lastView > 11000) paint(); } }, 3000);
setInterval(() => { const c = $('clk'), tb = $('tbar'); tb.hidden = !c || !leftAt; if (!c || !leftAt) return; tb.firstChild.style.transform = `scaleX(${Math.min(1, Math.max(0, (leftAt - Date.now()) / (total || 1)))})`; const s = Math.max(0, Math.ceil((leftAt - Date.now()) / 1000)); c.textContent = (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); if (s <= 10 && s > 0 && s !== lastTick && !v.done) sfx('tick'); if (s <= 1 && quiet() && !v.done && (sel || life) && !badPick(sel)) A.act(); /* an unlocked choice still counts */ lastTick = s; }, 250);

/* ---------- start ---------- */
try {
  const gl = (() => { try { const c = document.createElement('canvas'); return !!c.getContext('webgl2'); } catch { return false; } })();
  // without 3D graphics the game still plays, using the buttons below the picture
  flat = !gl; X = !gl ? new Proxy({ people: new Map() }, { get: (t, k) => k === 'then' ? undefined : t[k] ?? (() => { }) }) : await createScene($('c'), $('tags'), p => $('bar').style.width = 4 + p * 96 + '%'); X.onTap(id => quiet() || tapPlayer(id)); S.setSound(me.sound); $('load').classList.add('gone');
  if (!gl) say('This phone can\u2019t show the 3D camp, but you can still play.');
  const c = cleanCode(location.hash.slice(1)), r = store.get('room', null); if (c.length === 5 && !(r && r.code === c)) { room = c; scr = 'me'; preview(); } paint();
  addEventListener('hashchange', () => { const h = cleanCode(location.hash.slice(1)); if (h.length === 5 && h !== room && !net) { room = h; hosting = false; scr = 'me'; preview(); paint(); } });
} catch (e) { console.error(e); $('loadt').innerHTML = 'The 3D camp couldn\u2019t load on this phone. Check your signal and reload, or play the <a href="one-phone.html" style="color:inherit">one-phone version</a>.'; }
