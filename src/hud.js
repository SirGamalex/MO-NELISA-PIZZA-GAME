// DOM overlay: top bar, tickets, prompts, recipe card, station toolbar, overlays.
import { pizza, ingredient, money, item, isSide } from './data.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.toastArea = $('toasts');
  }

  esc(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  }

  toast(msg, kind = '') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = msg;
    this.toastArea.appendChild(el);
    while (this.toastArea.children.length > 4) this.toastArea.firstChild.remove();
    setTimeout(() => el.classList.add('fade'), 2600);
    setTimeout(() => el.remove(), 3200);
  }

  top(dayLabel, clock, cash, name = '', workers = 0) {
    $('day').textContent = dayLabel;
    $('clock').textContent = clock;
    $('money').textContent = money(cash);
    $('who').textContent = `${name}${workers ? ` + ${workers} worker${workers > 1 ? 's' : ''}` : ''}`;
  }

  padCursor(show, x = 0, y = 0) {
    const el = $('pad-cursor');
    el.style.display = show ? 'block' : 'none';
    if (show) { el.style.left = `${x}px`; el.style.top = `${y}px`; }
  }

  tickets(orders) {
    const html = orders.map((o) => {
      const p = item(o.pizzaId);
      const frac = o.patience === Infinity ? 1 : Math.max(0, o.timeLeft / o.patience);
      const col = frac > 0.5 ? '#3fbf5a' : frac > 0.25 ? '#e6b422' : '#d23c2c';
      if (o.needsCup && o.status === 'done') {
        return `<div class="ticket reg"><div class="tk-top"><b>#${o.id}</b> <span>AT THE REGISTER · cup</span></div><div class="tk-name">Hand them a soda cup</div></div>`;
      }
      if (o.status === 'seating') {
        const st = o.customer?.state;
        const what = st === 'host' || st === 'entering' ? 'Waiting to be seated' : o.customer?.hasMenu ? 'Reading the menu' : 'Needs a menu';
        return `<div class="ticket dine"><div class="tk-top"><b>#${o.id}</b> <span>DINING ROOM · table</span></div><div class="tk-name">${what}</div><div class="bar"><i style="width:${frac * 100}%;background:${col}"></i></div></div>`;
      }
      const tag = o.status === 'register' ? 'AT THE REGISTER · ring up' : o.type === 'togo' ? 'TAKE-OUT · box' : o.type === 'dine' ? 'DINING ROOM · plate' : 'SLICE · case';
      const name = o.status === 'register' ? (o.type === 'soda' ? 'Wants a soda cup' : 'Waiting to order') : `${p.name}${o.type === 'slice' ? ' slice' : ''}`;
      return `<div class="ticket ${o.status === 'register' ? 'reg' : o.type}"><div class="tk-top"><b>#${o.id}</b> <span>${tag}</span></div><div class="tk-name">${this.esc(name)}${o.soda && o.status !== 'register' ? (o.needsCup ? ' <small>+ soda: HAND THEM A CUP</small>' : ' <small>+ soda</small>') : ''}</div><div class="bar"><i style="width:${frac * 100}%;background:${col}"></i></div></div>`;
    }).join('');
    if (html !== this._lastTickets) {
      $('tickets').innerHTML = html || '<div class="ticket empty">No orders yet</div>';
      this._lastTickets = html;
    }
  }

  prompt(text) {
    const el = $('prompt');
    el.textContent = text || '';
    el.style.display = text ? 'block' : 'none';
  }

  crosshair(show) {
    $('crosshair').style.display = show ? 'block' : 'none';
  }

  recipe(pie) {
    const el = $('recipe');
    if (!pie) { el.style.display = 'none'; return; }
    if (pie.kind === 'knots') return this.knotsCard(pie);
    const p = pizza(pie.targetPizzaId);
    if (!p) { el.style.display = 'none'; return; }
    const used = new Set(pie.usedIngredients());
    const line = (txt, done, sub = '') => `<li class="${done ? 'done' : ''}">${done ? '✔' : '○'} ${txt}${sub ? ` <small>${sub}</small>` : ''}</li>`;
    const ingLine = (id) => {
      const ing = ingredient(id);
      const amt = pie.amountScore(id);
      return line(this.esc(ing.name), used.has(id) && amt >= 1, used.has(id) && amt < 1 ? `${Math.round(amt * 100)}%` : '');
    };
    let h = `<div class="rc-title">${this.esc(p.name)} ${p.recipe.status === 'inferred' ? '<span class="guess" title="This recipe is a guess until a photo or the pizza maker confirms it">guess</span>' : '<span class="confirmed">confirmed</span>'}</div>`;
    h += `<div class="rc-sub">${p.shape === 'square' ? 'Square pan pie' : 'Round pie'} · ${money(p.price.pie18)}${p.price.slice != null ? ` · slice ${money(p.price.slice)}` : ''}</div><ol>`;
    h += line(p.shape === 'square' ? 'Grab a pan' : 'Grab a dough ball', pie.base === (p.shape === 'square' ? 'pan' : 'dough_ball'));
    h += line('Into the flour', pie.floured);
    h += line('Press the middle first', pie.pressed && pie.centerFirst);
    h += line('Work it out, leave a rim', pie.stretchDone);
    p.recipe.layers.forEach((layer, i) => {
      h += `<li class="layer">Layer ${i + 1}${layer.length > 1 ? ' (any order)' : ''}</li>`;
      layer.forEach((id) => (h += ingLine(id)));
    });
    h += line('Oven (pull in the green)', pie.baked && pie.bake >= 0.9 && pie.bake <= 1.12, pie.bake > 0 ? `${Math.round(pie.bake * 100)}%` : '');
    if (p.recipe.finish.length) {
      h += '<li class="layer">After the oven</li>';
      p.recipe.finish.forEach((id) => (h += ingLine(id)));
    }
    h += line(`Cut into ${p.recipe.cut}`, pie.slices() === p.recipe.cut, pie.cuts.length ? `${pie.slices()}` : '');
    h += '</ol>';
    if (p.menuText) h += `<div class="rc-menu">“${this.esc(p.menuText)}”</div>`;
    el.innerHTML = h;
    el.style.display = 'block';
  }

  knotsCard(t) {
    const el = $('recipe');
    const line = (txt, done, sub = '') => `<li class="${done ? 'done' : ''}">${done ? '✔' : '○'} ${txt}${sub ? ` <small>${sub}</small>` : ''}</li>`;
    const k = item('garlic_knots');
    let h = `<div class="rc-title">Garlic Knots <span class="guess">guess</span></div><div class="rc-sub">${t.count} knots · ${money(k.price.order)}</div><ol>`;
    h += line('Grab knot dough', true);
    h += line('Into the flour', t.floured);
    h += line(`Cut the log into ${t.count}`, t.cuts.length >= t.count - 1, `${t.cuts.length + 1}`);
    h += line('Tie every piece', t.tied.length === t.count, `${t.tied.length}/${t.count}`);
    h += line('Oven (pull in the green)', t.baked && t.bake >= 0.9 && t.bake <= 1.12, t.bake > 0 ? `${Math.round(t.bake * 100)}%` : '');
    h += '<li class="layer">After the oven</li>';
    t.recipe.finish.forEach((id) => (h += line(this.esc(ingredient(id).name), t.amountScore(id) >= 1, `${Math.round(t.amountScore(id) * 100)}%`)));
    h += '</ol>';
    el.innerHTML = h;
    el.style.display = 'block';
  }

  station(station, padIndex = -1) {
    const bar = $('toolbar');
    const help = $('help');
    if (!station) {
      bar.style.display = 'none';
      help.style.display = 'none';
      return;
    }
    const tools = station.tools();
    let keyN = 0;
    let lastGroup = null;
    bar.innerHTML = '';
    for (const t of tools) {
      if (t.group && t.group !== lastGroup) {
        const g = document.createElement('div');
        g.className = 'tool-group';
        g.textContent = t.group;
        bar.appendChild(g);
        lastGroup = t.group;
      }
      const b = document.createElement('button');
      const k = t.key ? ++keyN : null;
      b.className = `tool${t.active ? ' active' : ''}${k && k - 1 === padIndex ? ' pad-focus' : ''}`;
      b.disabled = !!t.disabled;
      b.innerHTML = `${k && k <= 10 ? `<kbd>${k % 10}</kbd>` : ''}${t.color ? `<span class="sw" style="background:${t.color}"></span>` : ''}${this.esc(t.label)}`;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        t.onClick();
        station.game.refreshStationUI();
      });
      bar.appendChild(b);
    }
    bar.style.display = tools.length ? 'flex' : 'none';
    help.style.bottom = `${(tools.length ? bar.offsetHeight : 0) + 20}px`;
    const keys = padIndex >= 0 ? 'Stick: move cursor · A: press · LB/RB: pick · Y: use · B: step back' : 'E / Esc: step back';
    help.innerHTML = `<b>${this.esc(station.name)}</b> · ${this.esc(station.help())} <span class="dim">· ${keys}</span>`;
    help.style.display = 'block';
  }

  oven(decks) {
    const el = $('oven');
    if (!decks.some(Boolean)) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    el.innerHTML = '<div class="ov-title">Oven</div>' + decks.map((p, i) => {
      if (!p) return `<div class="ov-row"><span>${i + 1}</span><div class="meter empty"></div></div>`;
      const pct = Math.min(100, (p.bake / 1.6) * 100);
      return `<div class="ov-row"><span>${i + 1}</span><div class="meter"><div class="zone"></div><i style="left:${pct}%"></i></div><em>${this.esc(pizza(p.targetPizzaId)?.name ?? '')}</em></div>`;
    }).join('');
  }

  show(id, on) {
    $(id).style.display = on ? 'flex' : 'none';
  }

  result(res, pz, pay, tip, orderType, prepaid = false) {
    const el = $('result');
    const stars = '★'.repeat(res.stars) + '☆'.repeat(3 - res.stars);
    el.innerHTML = `<div class="rs-stars">${stars}</div><div class="rs-title">${this.esc(pz.name)} ${orderType === 'togo' ? 'boxed' : 'plated'}</div>
      <div class="rs-pay">${!res.stars ? 'Customer sent it back. Make it again!' : prepaid ? (tip ? `Tip +${money(tip)}` : 'Paid at the register') : `+${money(pay)}${tip ? ` &nbsp;tip +${money(tip)}` : ''}`}</div>
      <ul>${res.parts.map((p) => `<li><span>${p.label}</span><b>${Math.round(p.got)}/${p.max}</b></li>`).join('')}</ul>
      ${res.notes.length ? `<div class="rs-notes">${res.notes.map((n) => this.esc(n)).join('<br>')}</div>` : ''}`;
    el.style.display = 'block';
    clearTimeout(this._rt);
    this._rt = setTimeout(() => (el.style.display = 'none'), 6000);
  }

  summary(day, stats, cash, unlocked) {
    $('summary-body').innerHTML = `
      <h2>Day ${day} is done</h2>
      <p>Orders served: <b>${stats.served}</b> (${stats.pies} pies, ${stats.slices} slices, ${stats.knots} knots, ${stats.sodas || 0} sodas) · walked out: <b>${stats.missed}</b></p>
      <p>Sales: <b>${money(stats.earned)}</b> + tips <b>${money(stats.tips)}</b>${stats.wages ? ` − workers <b>${money(stats.wages)}</b>` : ''}</p>
      ${stats.merch ? `<p>Merch sold: <b>${money(stats.merch)}</b></p>` : ''}
      ${stats.shops?.length ? `<p>Your other shops and locations: ${stats.shops.map(([n, v]) => `${this.esc(n)} <b>${money(v)}</b>`).join(', ')}</p>` : ''}
      <p>Profit today: <b>${money(stats.earned + stats.tips - (stats.wages || 0) + (stats.shops || []).reduce((a, [, v]) => a + v, 0))}</b>${stats.refunds ? ` <small>(refunds ${money(stats.refunds)})</small>` : ''}</p>
      <p>Average stars: <b>${stats.served ? (stats.stars / stats.served).toFixed(1) : '0'}</b></p>
      <p>Bank: <b>${money(cash)}</b></p>
      ${unlocked.length ? `<p class="new">New on the menu tomorrow: <b>${unlocked.map((p) => this.esc(p.name)).join(', ')}</b></p>` : ''}`;
    this.show('summary', true);
  }
}
