// Procedural canvas textures for the low-poly look. No photos are used as textures.
import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function toTexture(canvas, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  return t;
}

const cache = new Map();
function cached(key, fn) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

// Speckled grey counter top
export function speckleTexture() {
  return cached('speckle', () => {
    const c = makeCanvas(256, 256);
    const g = c.getContext('2d');
    g.fillStyle = '#8d8f91';
    g.fillRect(0, 0, 256, 256);
    const r = rng(7);
    const cols = ['#5d5f62', '#b8babc', '#e2e2e0', '#3e3f41', '#a39f98'];
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = cols[(r() * cols.length) | 0];
      const s = r() * 2.2 + 0.6;
      g.fillRect(r() * 256, r() * 256, s, s);
    }
    return c;
  });
}

export function cherryWoodTexture() {
  return cached('cherry', () => {
    const c = makeCanvas(256, 256);
    const g = c.getContext('2d');
    g.fillStyle = '#6e2a1b';
    g.fillRect(0, 0, 256, 256);
    const r = rng(3);
    for (let y = 0; y < 256; y += 2) {
      g.fillStyle = `rgba(${40 + r() * 40},${10 + r() * 15},${5 + r() * 10},${0.15 + r() * 0.25})`;
      g.fillRect(0, y + Math.sin(y * 0.1) * 2, 256, 1 + r() * 2);
    }
    return c;
  });
}

export function concreteTexture() {
  return cached('concrete', () => {
    const c = makeCanvas(512, 512);
    const g = c.getContext('2d');
    g.fillStyle = '#6b4a33';
    g.fillRect(0, 0, 512, 512);
    const r = rng(11);
    for (let i = 0; i < 260; i++) {
      const x = r() * 512, y = r() * 512, rad = 20 + r() * 70;
      const grd = g.createRadialGradient(x, y, 0, x, y, rad);
      const dark = r() > 0.5;
      grd.addColorStop(0, dark ? 'rgba(60,35,20,0.25)' : 'rgba(150,110,80,0.18)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 3000; i++) {
      g.fillStyle = `rgba(30,20,10,${r() * 0.2})`;
      g.fillRect(r() * 512, r() * 512, 1, 1);
    }
    return c;
  });
}

export function tinCeilingTexture() {
  return cached('tin', () => {
    const c = makeCanvas(256, 256);
    const g = c.getContext('2d');
    g.fillStyle = '#f3f2ee';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#cfcdc6';
    g.lineWidth = 6;
    g.strokeRect(3, 3, 250, 250);
    g.lineWidth = 3;
    g.strokeRect(40, 40, 176, 176);
    g.beginPath();
    g.arc(128, 128, 50, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(128, 128, 22, 0, Math.PI * 2);
    g.stroke();
    for (const [x, y] of [[40, 40], [216, 40], [40, 216], [216, 216]]) {
      g.beginPath();
      g.arc(x, y, 14, 0, Math.PI * 2);
      g.stroke();
    }
    return c;
  });
}

export function brickTexture() {
  return cached('brick', () => {
    const c = makeCanvas(256, 256);
    const g = c.getContext('2d');
    g.fillStyle = '#d8cfc0';
    g.fillRect(0, 0, 256, 256);
    const r = rng(5);
    const bh = 32, bw = 64;
    for (let row = 0; row < 8; row++) {
      const off = row % 2 ? bw / 2 : 0;
      for (let col = -1; col < 5; col++) {
        const x = col * bw + off, y = row * bh;
        const v = 0.8 + r() * 0.35;
        g.fillStyle = `rgb(${(150 * v) | 0},${(52 * v) | 0},${(38 * v) | 0})`;
        g.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      }
    }
    return c;
  });
}

export function subwayTileTexture() {
  return cached('subway', () => {
    const c = makeCanvas(256, 256);
    const g = c.getContext('2d');
    g.fillStyle = '#d4d6d6';
    g.fillRect(0, 0, 256, 256);
    const th = 32, tw = 64;
    for (let row = 0; row < 8; row++) {
      const off = row % 2 ? tw / 2 : 0;
      for (let col = -1; col < 5; col++) {
        const x = col * tw + off, y = row * th;
        const grd = g.createLinearGradient(x, y, x, y + th);
        grd.addColorStop(0, '#ffffff');
        grd.addColorStop(1, '#eceeee');
        g.fillStyle = grd;
        g.fillRect(x + 1.5, y + 1.5, tw - 3, th - 3);
      }
    }
    return c;
  });
}

export function stainlessTexture() {
  return cached('steel', () => {
    const c = makeCanvas(256, 256);
    const g = c.getContext('2d');
    g.fillStyle = '#b7bcc0';
    g.fillRect(0, 0, 256, 256);
    const r = rng(9);
    for (let y = 0; y < 256; y++) {
      g.fillStyle = `rgba(255,255,255,${r() * 0.12})`;
      g.fillRect(0, y, 256, 1);
    }
    return c;
  });
}

export function textSignTexture(text, sub, bg = '#7a1a14', fg = '#ffffff') {
  const c = makeCanvas(1024, 256);
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 1024, 256);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.font = 'bold 120px Georgia, "Times New Roman", serif';
  g.fillText(text, 512, sub ? 140 : 170);
  if (sub) {
    g.font = 'italic 44px Georgia, serif';
    g.fillText(sub, 512, 210);
  }
  return toTexture(c);
}

export function tex(name, rx = 1, ry = 1) {
  const map = {
    speckle: speckleTexture,
    cherry: cherryWoodTexture,
    concrete: concreteTexture,
    tin: tinCeilingTexture,
    brick: brickTexture,
    subway: subwayTileTexture,
    steel: stainlessTexture,
  };
  return toTexture(map[name](), rx, ry);
}
