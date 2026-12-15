// Multiplayer transport. Players connect straight to each other (WebRTC) with Trystero, which uses
// free public relays only to introduce them: no server, no account. A "local" transport over
// BroadcastChannel lets two tabs of the same browser play together (used by the smoke test).
//
// Every transport has the same shape:
//   selfId, send(type, data, to?), on(type, cb(data, fromId)), onJoin(cb(id)), onLeave(cb(id)), leave()
import { joinRoom } from 'trystero';

export const APP_ID = 'monelisa-pizza-game/v1';
export const MAX_PLAYERS = 10;

export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// a shop code is exactly 5 letters/digits from CODE_CHARS (anything else from the network is ignored)
export function validCode(c) {
  return typeof c === 'string' && c.length === 5 && [...c].every((ch) => CODE_CHARS.includes(ch));
}
export function makeCode() {
  const A = CODE_CHARS;
  let s = '';
  for (let i = 0; i < 5; i++) s += A[(Math.random() * A.length) | 0];
  return s;
}

function emitter() {
  const subs = {};
  return {
    on: (t, cb) => { (subs[t] = subs[t] || []).push(cb); },
    emit: (t, ...a) => { for (const cb of subs[t] || []) cb(...a); },
  };
}

// --- Trystero (real internet play) ---
function trysteroTransport(roomName, { maxUsers } = {}) {
  const room = joinRoom({ appId: APP_ID, identity: 'none', ...(maxUsers ? { maxUsers } : {}) }, roomName);
  const ev = emitter();
  const actions = {};
  const action = (type) => {
    if (!actions[type]) {
      // action names are limited in length: keep them short
      actions[type] = room.makeAction(type.slice(0, 12));
      actions[type].onMessage((data, ctx) => ev.emit('msg:' + type, data, ctx.userId));
    }
    return actions[type];
  };
  const t = {
    selfId: null,
    ready: room.getSelf().then((s) => { t.selfId = s.userId; return t; }),
    send: (type, data, to) => action(type).send(data, to ? { target: to } : undefined).catch(() => {}),
    on: (type, cb) => { action(type); ev.on('msg:' + type, cb); },
    onJoin: (cb) => room.onUserJoin(({ userId }) => cb(userId)),
    onLeave: (cb) => room.onUserLeave(({ userId }) => cb(userId)),
    onError: (cb) => room.onError(cb),
    leave: () => room.leave(),
  };
  return t;
}

// --- BroadcastChannel (two tabs on one computer) ---
function localTransport(roomName) {
  const ch = new BroadcastChannel('monelisa-' + roomName);
  const ev = emitter();
  const id = 'L' + Math.random().toString(36).slice(2, 9);
  const peers = new Set();
  const post = (m) => ch.postMessage({ ...m, from: id });
  ch.onmessage = ({ data: m }) => {
    if (m.to && m.to !== id) return;
    if (m.k === 'hi' || m.k === 'hi-back') {
      if (!peers.has(m.from)) { peers.add(m.from); ev.emit('join', m.from); }
      if (m.k === 'hi') post({ k: 'hi-back', to: m.from });
    } else if (m.k === 'bye') {
      if (peers.delete(m.from)) ev.emit('leave', m.from);
    } else if (m.k === 'msg') ev.emit('msg:' + m.type, m.data, m.from);
  };
  const t = {
    selfId: id,
    ready: Promise.resolve().then(() => { post({ k: 'hi' }); return t; }),
    send: (type, data, to) => post({ k: 'msg', type, data, to }),
    on: (type, cb) => ev.on('msg:' + type, cb),
    onJoin: (cb) => ev.on('join', cb),
    onLeave: (cb) => ev.on('leave', cb),
    onError: () => {},
    leave: () => { post({ k: 'bye' }); ch.close(); },
  };
  addEventListener('beforeunload', () => t.leave());
  return t;
}

// ?net=local in the address uses the two-tabs transport (for testing on one computer)
export function connect(roomName, opts) {
  const local = new URLSearchParams(location.search).get('net') === 'local' || window.__netLocal;
  return local ? localTransport(roomName) : trysteroTransport(roomName, opts);
}
