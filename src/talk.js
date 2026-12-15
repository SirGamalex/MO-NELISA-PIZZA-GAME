// NPC chatter: every worker and customer is a little "agent" with a personality and a mood.
// They react to what's happening (getting blocked, pies coming out, long waits, rushes) and
// answer each other. All lines are written here (no internet or AI service needed).
// Characters are made-up people, never real staff.
import * as THREE from 'three';

const pick = (a) => a[(Math.random() * a.length) | 0];

// ---------- personalities ----------
export const WORKER_TYPES = {
  oldschool: { label: 'old-school', lines: {
    behind: ['Behind! Behind!', 'Hot pie, comin\' through!', 'Watch your back, kid!', 'Corner! Move it!'],
    makeway: ['Go ahead, go ahead.', 'Yeah yeah, I see ya.', 'Easy, easy!'],
    pull: ['Pie\'s out! Look at that crust.', 'Perfect. Thirty years, baby.', 'Now THAT\'S a pie.'],
    give: ['Here, take it. Don\'t drop it.', 'This one\'s yours, {to}.', 'Hands, {to}! Hot!'],
    take: ['Got it.', 'Heard!', 'Gimme.'],
    idle: ['Back in my day we had ONE oven.', 'You call that a rush? Ha!', 'Fold your slice. Always fold.', 'Nobody touches my dough.'],
    rush: ['Here we go. Everybody focus!', 'Rush is on! Heads down!'],
    cup: ['Cup\'s right here, boss.', 'Fill it up, free refills today.'],
    menu: ['Here\'s your menu. Take your time.', 'Menus! Specials are on the back.'],
  } },
  sarcastic: { label: 'sarcastic', lines: {
    behind: ['Excuse me, pizza person coming through.', 'Behind you. Like, right behind you.', 'Wow, great spot to stand.'],
    makeway: ['Oh sure, I\'ll just teleport.', 'Fine, fine. Go.', 'After you, your majesty.'],
    pull: ['Oh look, I didn\'t burn it. Again.', 'Pie\'s out. Hold your applause.'],
    give: ['Your problem now, {to}.', 'Tag, {to}, you\'re it.', 'Special delivery for {to}.'],
    take: ['Oh great, more pizza.', 'Yep. On it.', 'Living the dream.'],
    idle: ['Is it closing time yet?', 'I smell like garlic. Forever.', 'Ten more minutes and I\'m a legend.'],
    rush: ['Oh good, everybody\'s hungry at once.', 'Cool. Cool cool cool.'],
    cup: ['Here\'s your cup. Try not to spill it.'],
    menu: ['Menu. It has words on it.', 'Here you go. Spoiler: pizza.'],
  } },
  hype: { label: 'hype', lines: {
    behind: ['BEHIND! Let\'s GO!', 'Make a hole, make a hole!', 'Coming in hot!'],
    makeway: ['You got it, fam!', 'All yours, go go go!'],
    pull: ['OHHH look at that cheese pull!', 'Pie is OUT! Clean!', 'Chef\'s kiss! Mwah!'],
    give: ['{to}! Catch! ...Kidding, here.', 'Teamwork, {to}! Here you go!'],
    take: ['LET\'S GO!', 'Heard! I got it!', 'On it like pepperoni!'],
    idle: ['We are CRUSHING it today!', 'Best pizza on the island, no cap.', 'Who\'s ready for the dinner rush?!'],
    rush: ['RUSH TIME BABY!', 'This is what we train for!'],
    cup: ['Cup for you! Refills on me!'],
    menu: ['MENUS! The Grandma pie is FIRE!', 'Here you go, enjoy!'],
  } },
  sweet: { label: 'sweet', lines: {
    behind: ['Behind you, sorry!', 'Excuse me, hot pie!', 'Sorry, sorry, coming through!'],
    makeway: ['Oh! Go ahead, hon.', 'Sorry! All yours.'],
    pull: ['It came out so pretty!', 'Ooh, golden brown!'],
    give: ['Here you go, {to}!', 'For you, {to}. Careful, it\'s hot!'],
    take: ['Thank you!', 'Got it, thanks!'],
    idle: ['Everybody drink some water!', 'I love the smell in here.', 'Look how busy we are, that\'s good!'],
    rush: ['Oh my gosh, here they come!', 'Okay! We can do this!'],
    cup: ['Here\'s your cup, enjoy!', 'Free refills today, sweetie!'],
    menu: ['Here are your menus, hon!', 'Welcome! Here\'s the menu.'],
  } },
  dadjoke: { label: 'jokester', lines: {
    behind: ['Behind! That\'s my best side.', 'Coming through, saucy business!', 'Pardon my crust!'],
    makeway: ['Go ahead, I\'m just loafing.', 'Slice to see you, go on.'],
    pull: ['This pie is on a roll. Well, a crust.', 'Pie\'s out! It\'s oven-whelming!'],
    give: ['{to}, this is a pizza my heart.', 'Hand-tossed to you, {to}!'],
    take: ['Cheesy, but I\'ll take it.', 'I knead this.'],
    idle: ['Why did the pizza go to the doctor? It felt crumby.', 'I\'d tell a pizza joke but it\'s too cheesy.', 'Our dough is like my jokes. Rising.'],
    rush: ['Uh oh, the line is crustier than me!', 'Rush hour? More like slice hour!'],
    cup: ['Here\'s your cup. It\'s soda-licious.'],
    menu: ['Menus! Read \'em and eat.', 'I recommend the pizza. Shocking, I know.'],
  } },
};
const WORKER_TYPE_KEYS = Object.keys(WORKER_TYPES);
export const workerType = (i) => WORKER_TYPE_KEYS[i % WORKER_TYPE_KEYS.length];

const CUSTOMER = {
  arrive: ['Smells amazing in here!', 'Just came off the beach, I\'m starving.', 'Best pie on Lido Blvd, my cousin says.', 'Is it always this busy?', 'Hi! I\'m in a rush.', 'One of everything. Just kidding.'],
  waitLong: ['Uh... is my pie coming?', 'Hello? Anybody?', 'My parking meter is running!', 'I could\'ve made it myself by now.', 'I\'m not mad. I\'m just hungry.'],
  happy: ['That was incredible!', 'See ya tomorrow!', 'Best slice ever!', 'Ten out of ten!', 'I\'m telling all my friends.'],
  angry: ['Forget it, I\'m going to the beach.', 'Unbelievable.', 'I\'m leaving a review!', 'Never mind!'],
  blocked: ['Excuse me!', 'Pardon me.', 'Coming through!', 'Oops, sorry!'],
  makeway: ['Oh, sorry!', 'Go ahead.', 'My bad!'],
  chatA: ['Did you try the Grandma pie?', 'The water was freezing today.', 'I always get the pepperoni.', 'This place has been here forever.'],
  chatB: ['Oh it\'s the best!', 'Right?! So cold!', 'Classic choice.', 'Love it here.'],
  cup: ['Ooh, free refills!', 'Thanks for the cup!'],
  seated: ['Ooh, nice table.', 'Thank you!', 'Can we sit by the window?'],
};

// ---------- speech bubbles ----------
function bubbleSprite() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  s.renderOrder = 10;
  s.scale.set(2.0, 0.5, 1);
  s.position.y = 2.25;
  s.userData.canvas = c;
  return s;
}

function draw(s, text, kind) {
  const c = s.userData.canvas;
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  g.font = 'bold 30px system-ui, sans-serif';
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if (g.measureText(line + w).width > 460 && line) { lines.push(line.trim()); line = ''; }
    line += w + ' ';
  }
  lines.push(line.trim());
  const h = lines.length * 36 + 18;
  const wMax = Math.max(...lines.map((l) => g.measureText(l).width)) + 34;
  const x0 = (c.width - wMax) / 2, y0 = c.height - h - 12;
  g.fillStyle = kind === 'worker' ? 'rgba(255,253,246,0.96)' : 'rgba(235,244,255,0.96)';
  g.strokeStyle = kind === 'worker' ? '#b3201c' : '#2f5d8a';
  g.lineWidth = 4;
  g.beginPath();
  g.roundRect(x0, y0, wMax, h, 18);
  g.moveTo(c.width / 2 - 12, y0 + h); g.lineTo(c.width / 2, y0 + h + 12); g.lineTo(c.width / 2 + 12, y0 + h);
  g.fill(); g.stroke();
  g.fillStyle = '#222';
  g.textAlign = 'center';
  lines.forEach((l, i) => g.fillText(l, c.width / 2, y0 + 40 + i * 36));
  s.material.map.needsUpdate = true;
}

export class Talk {
  constructor() {
    this.speakers = new Set();
    this.queue = []; // delayed replies
    this.banterT = 12;
    this.enabled = true;
  }

  // npc: { group, kind: 'worker'|'customer', type?, name? }
  say(npc, text, secs = 2.6) {
    if (!this.enabled || !npc?.group?.parent || !text) return false;
    if (npc.saidT > 0 && npc.saying && npc.priority) return false;
    if (!npc.bubble2) { npc.bubble2 = bubbleSprite(); npc.group.add(npc.bubble2); }
    draw(npc.bubble2, text, npc.kind);
    npc.bubble2.visible = true;
    npc.saidT = secs;
    npc.saying = text;
    npc.lastSaid = performance.now();
    this.speakers.add(npc);
    return true;
  }

  // a line from this npc's personality for an event (with {to} filled in)
  line(npc, event, to) {
    const pool = npc.kind === 'worker' ? WORKER_TYPES[npc.type]?.lines[event] : CUSTOMER[event];
    if (!pool) return null;
    return pick(pool).replace('{to}', to?.name ?? 'pal');
  }

  // say something for an event, but not too often (cooldown in seconds)
  react(npc, event, { to, cooldown = 4, chance = 1 } = {}) {
    if (!npc || Math.random() > chance) return false;
    if (npc.lastSaid && performance.now() - npc.lastSaid < cooldown * 1000) return false;
    return this.say(npc, this.line(npc, event, to));
  }

  // two people talk: a says something, b answers a moment later
  exchange(a, eventA, b, eventB, delay = 1.3) {
    if (!this.react(a, eventA, { to: b })) return;
    this.queue.push({ t: delay, npc: b, event: eventB, to: a });
  }

  update(dt, camera) {
    for (const q of [...this.queue]) {
      q.t -= dt;
      if (q.t <= 0) {
        this.queue.splice(this.queue.indexOf(q), 1);
        this.react(q.npc, q.event, { to: q.to, cooldown: 0 });
      }
    }
    for (const n of [...this.speakers]) {
      n.saidT -= dt;
      if (n.saidT <= 0 || !n.group.parent) {
        if (n.bubble2) n.bubble2.visible = false;
        n.saying = null;
        this.speakers.delete(n);
      }
    }
  }

  // now and then, two idle workers (or two customers waiting near each other) chat
  banter(dt, workers, customers) {
    this.banterT -= dt;
    if (this.banterT > 0) return;
    this.banterT = 14 + Math.random() * 16;
    const idle = workers.filter((w) => !w.job && !w.saying);
    if (idle.length && Math.random() < 0.6) {
      const a = pick(idle);
      const b = pick(workers.filter((w) => w !== a)) || null;
      if (b) this.exchange(a, 'idle', b, Math.random() < 0.5 ? 'take' : 'idle', 1.8);
      else this.react(a, 'idle', { cooldown: 0 });
      return;
    }
    const waiting = customers.filter((c) => (c.state === 'waiting' || c.state === 'seated') && !c.saying);
    if (waiting.length >= 2) {
      const a = pick(waiting);
      const b = waiting.filter((c) => c !== a).sort((x, y) => x.group.position.distanceTo(a.group.position) - y.group.position.distanceTo(a.group.position))[0];
      this.exchange(a, 'chatA', b, 'chatB', 1.6);
    }
  }

  clear() {
    for (const n of this.speakers) if (n.bubble2) n.bubble2.visible = false;
    this.speakers.clear();
    this.queue = [];
  }
}
