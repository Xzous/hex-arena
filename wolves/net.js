// Phones find each other through public MQTT relays. Every message is encrypted with a key made from the room code.
const RELAYS = ['localhost', '127.0.0.1'].includes(location.hostname) ? ['ws://localhost:8125'] : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://mqtt.eclipseprojects.io:443/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const enc = new TextEncoder(), dec = new TextDecoder();
const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
const packet = (type, body) => { const len = []; let n = body.length; do { let d = n % 128; n = n / 128 | 0; if (n) d |= 128; len.push(d); } while (n); return new Uint8Array([type, ...len, ...body]); };

class Relay { // the few parts of MQTT 3.1.1 that this game needs
  constructor(url, topic, onData, onState) { Object.assign(this, { url, topic, onData, onState, up: false, tries: 0 }); this.open(); }
  open() {
    if (this.dead) return; let ws; try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch { return; }
    ws.binaryType = 'arraybuffer'; let buf = new Uint8Array();
    ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 40, ...str('wac' + Math.random().toString(36).slice(2, 14))]));
    ws.onmessage = e => { const a = new Uint8Array(e.data), j = new Uint8Array(buf.length + a.length); j.set(buf); j.set(a, buf.length); buf = j;
      for (; ;) { if (buf.length < 2) return; let n = 0, m = 1, i = 1, b; do { if (i >= buf.length) return; b = buf[i++]; n += (b & 127) * m; m *= 128; } while (b & 128); if (buf.length < i + n) return; const t = buf[0] >> 4, d = buf.slice(i, i + n); buf = buf.slice(i + n);
        if (t === 2) { if (d[1]) return ws.close(); ws.send(packet(0x82, [0, 1, ...str(this.topic), 0])); } else if (t === 9) { this.up = true; this.tries = 0; this.onState(); clearInterval(this.ping); this.ping = setInterval(() => ws.readyState === 1 && ws.send(new Uint8Array([0xC0, 0])), 20000); } else if (t === 3) { const k = d[0] * 256 + d[1]; this.onData(d.slice(2 + k)); } } };
    ws.onclose = () => { clearInterval(this.ping); if (this.ws !== ws) return; const was = this.up; this.up = false; if (was) this.onState(); if (!this.dead) this.timer = setTimeout(() => this.open(), Math.min(15000, 800 * 2 ** this.tries++)); };
  }
  send(topic, bytes) { if (this.up && this.ws.readyState === 1) this.ws.send(packet(0x30, [...str(topic), ...bytes])); }
  wake() { if (!this.up && (!this.ws || this.ws.readyState > 1)) { clearTimeout(this.timer); this.tries = 0; this.open(); } }
  close() { this.dead = true; clearTimeout(this.timer); clearInterval(this.ping); this.ws?.close(); }
}

export const newCode = () => { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return [...crypto.getRandomValues(new Uint8Array(5))].map(x => a[x % a.length]).join(''); };
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

export async function joinRoom(code, mine, onMessage, onState) {
  const base = await crypto.subtle.importKey('raw', enc.encode('wolves-at-camp:' + code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('campfire'), iterations: 60000 }, base, 384));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const room = 'wac3/' + [...bits.slice(32)].map(b => b.toString(16).padStart(2, '0')).join('') + '/', seen = new Set();
  const got = async raw => { try { const m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, key, raw.slice(12)))); if (seen.has(m.i)) return; seen.add(m.i); if (seen.size > 600) seen.delete(seen.values().next().value); onMessage(m.d); } catch { /* not ours */ } };
  const relays = RELAYS.map(u => new Relay(u, room + mine, got, () => onState(relays.filter(r => r.up).length)));
  const wake = () => { if (!document.hidden) relays.forEach(r => r.wake()); }; document.addEventListener('visibilitychange', wake); addEventListener('online', wake);
  return {
    async send(to, d) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify({ i: Math.random().toString(36).slice(2), d })))), b = new Uint8Array(12 + c.length); b.set(iv); b.set(c, 12); relays.forEach(r => r.send(room + to, b)); },
    get up() { return relays.some(r => r.up); }, close() { relays.forEach(r => r.close()); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); }
  };
}
