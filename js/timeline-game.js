/* timeline-game.js — "guess the dates", inside the experience timeline.
   "guess the dates ▸" → the computing-milestone pins dissolve, their names
   float up into a sky above the chart and drift while idle. Drag them back onto
   the axis (or: focus one, enter, ←/→ by month — shift by year — enter to
   place). When all are placed they slide to the truth, the timeline returns to
   normal, and accuracy + average days off count up top right. The visitor's
   own lane is never part of the game. Styles: css/site.css. */
(function () {
  var tl  = document.querySelector('.timeline');
  var sec = document.getElementById('experience');
  if (!tl || !sec) return;

  var canvas = tl.querySelector('.timeline__canvas');
  var world  = tl.querySelector('.timeline__world');
  var axis   = tl.querySelector('.timeline__axis');
  var pins   = Array.prototype.slice.call(world.querySelectorAll('.timeline__pin'));
  var REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var CHARS  = 'abcdefghijklmnopqrstuvwxyz.,:;';
  var MON    = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  var FULL_MARKS_WITHIN = 0, ZERO_AT = 24;       // months
  var DAYS_PER_MONTH = 30.44;                     // milestones are month-precise, so days are ≈

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function cssNum(node, name) { return parseFloat(getComputedStyle(node).getPropertyValue(name)); }
  function total() { return cssNum(tl, '--total'); }
  function nowAt() { return cssNum(tl, '--now'); }
  function label(at) { return MON[at % 12] + ' ' + (2020 + Math.floor(at / 12)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // remember each pin's truth
  pins.forEach(function (p) {
    var s = p.querySelector('span:last-child');
    p._at = +p.style.getPropertyValue('--at');
    p._row = +p.style.getPropertyValue('--row');
    p._span = s;
    p._text = s.textContent;
  });

  // ui
  var PLAY = 'guess the dates ▸';
  var hud = el('div', 'tl-hud');
  var acc = el('div', 'tl-acc', '<span class="tl-acc__num"></span><span class="tl-acc__cap"></span>');
  acc.hidden = true;
  acc.setAttribute('aria-live', 'polite');
  var accNum = acc.firstChild, accCap = acc.lastChild;
  var btn = el('button', 'tl-play', PLAY);
  btn.type = 'button';
  btn.setAttribute('aria-pressed', 'false');
  hud.appendChild(btn);
  hud.appendChild(acc);
  // right after the heading: absolute top-right on desktop, under the heading on phones
  var head = sec.querySelector('.section__title');
  head ? head.insertAdjacentElement('afterend', hud) : sec.appendChild(hud);

  var sky = el('div', 'tl-sky');
  canvas.insertBefore(sky, canvas.firstChild);
  var guide = el('div', 'tl-guide', '<span></span>');
  guide.hidden = true;
  canvas.appendChild(guide);
  var status = el('div', 'tl-status');
  status.setAttribute('aria-live', 'polite');
  tl.parentNode.insertBefore(status, tl.nextSibling);

  var state = 'idle', chips = [], raf = 0, placed = 0;
  var round = 0;
  var active = null;   // the drag in progress (only one at a time)   // bumped on every start/reset; delayed work from an older round is ignored

  /* ---- start / reset -------------------------------------------------------- */
  btn.addEventListener('click', function () { state === 'idle' ? start() : reset(); });

  function start() {
    state = 'playing';
    placed = 0;
    btn.textContent = 'reset ↺';
    btn.setAttribute('aria-pressed', 'true');
    tl.classList.add('is-game');
    tl.scrollLeft = 0;
    status.innerHTML = '<span>drag each milestone back to where it belongs.</span>';
    showPlaced();
    var r = ++round;
    pins.forEach(function (p, i) {
      setTimeout(function () { if (r === round) dissolve(p, r); }, i * 60);
    });
    setTimeout(function () {
      if (r !== round) return;
      pins.forEach(spawnChip);
      if (!REDUCE) { cancelAnimationFrame(raf); loop(); }
    }, REDUCE ? 0 : 520);
  }

  function reset() {
    round++;
    cancelAnimationFrame(raf);
    if (active) active.cancel();
    chips.forEach(function (c) { c.el.remove(); });
    chips = [];
    pins.forEach(function (p) {
      p.classList.remove('is-gone', 'is-guess', 'is-flip');
      p.style.setProperty('--at', p._at);
      p.style.setProperty('--row', p._row);
      p._span.textContent = p._text;
    });
    tl.classList.remove('is-game', 'is-revealed');
    status.innerHTML = '';
    acc.hidden = true;
    acc.classList.remove('is-score');
    btn.textContent = PLAY;
    btn.setAttribute('aria-pressed', 'false');
    state = 'idle';
  }

  /* ---- dissolve: scramble the label into glyphs, sink the stem --------------- */
  function dissolve(p, r) {
    var text = p._text, n = 0, frames = REDUCE ? 0 : 10;
    (function step() {
      if (r !== round) return;
      if (n >= frames) { p.classList.add('is-gone'); return; }
      var share = n / frames;
      p._span.textContent = text.split('').map(function (ch) {
        return ch === ' ' ? ' ' : (Math.random() < share + 0.2 ? CHARS[Math.floor(Math.random() * CHARS.length)] : ch);
      }).join('');
      if (n === Math.floor(frames / 2)) p.classList.add('is-gone');
      n++;
      setTimeout(step, 45);
    })();
  }

  /* ---- chips: float up from the pin, then drift --------------------------- */
  function spawnChip(p) {
    var c = el('button', 'tl-chip', p._text);
    c.type = 'button';
    sky.appendChild(c);
    var sr = sky.getBoundingClientRect();
    var pr = p.getBoundingClientRect();
    var w = c.offsetWidth, h = c.offsetHeight;
    var obj = {
      el: c, pin: p, w: w, h: h,
      x: clamp(pr.left - sr.left, 0, sr.width - w),
      y: pr.top - sr.top,                          // starts where its pin was
      tx: 0, ty: 0,
      vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.3,
      rising: true, drag: null
    };
    // pick a resting spot in the sky that doesn't overlap the others
    for (var k = 0; k < 60; k++) {
      obj.tx = Math.random() * Math.max(1, sr.width - w);
      obj.ty = 8 + Math.random() * Math.max(1, sr.height - h - 16);
      var clash = chips.some(function (q) {
        return obj.tx < q.tx + q.w + 12 && obj.tx + w + 12 > q.tx && obj.ty < q.ty + q.h + 8 && obj.ty + h + 8 > q.ty;
      });
      if (!clash) break;
    }
    if (REDUCE) { obj.x = obj.tx; obj.y = obj.ty; obj.rising = false; }
    chips.push(obj);
    paint(obj);
    bindChip(obj);
  }

  function paint(o) { o.el.style.transform = 'translate(' + o.x.toFixed(1) + 'px,' + o.y.toFixed(1) + 'px)'; }

  function loop() {
    var W = sky.clientWidth, H = sky.clientHeight;
    chips.forEach(function (o) {
      if (o.drag) return;
      if (o.rising) {
        o.x += (o.tx - o.x) * 0.07;
        o.y += (o.ty - o.y) * 0.07;
        if (Math.abs(o.tx - o.x) + Math.abs(o.ty - o.y) < 2) o.rising = false;
      } else {
        o.vx += (Math.random() - 0.5) * 0.03;
        o.vy += (Math.random() - 0.5) * 0.03;
        var sp = Math.sqrt(o.vx * o.vx + o.vy * o.vy), MAXV = 0.32;
        if (sp > MAXV) { o.vx *= MAXV / sp; o.vy *= MAXV / sp; }
        o.x += o.vx; o.y += o.vy;
        if (o.x < 0)          { o.x = 0;          o.vx =  Math.abs(o.vx); }
        if (o.x > W - o.w)    { o.x = W - o.w;    o.vx = -Math.abs(o.vx); }
        if (o.y < 4)          { o.y = 4;          o.vy =  Math.abs(o.vy); }
        if (o.y > H - o.h - 6){ o.y = H - o.h - 6;o.vy = -Math.abs(o.vy); }
      }
    });
    // gentle separation so names don't sit on top of each other
    for (var i = 0; i < chips.length; i++) for (var j = i + 1; j < chips.length; j++) {
      var a = chips[i], b = chips[j];
      if (a.drag || b.drag || a.rising || b.rising) continue;
      var ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      var oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 0 && oy > 0) {
        if (ox < oy) { var sx = (a.x < b.x ? -1 : 1) * 0.6; a.x += sx; b.x -= sx; a.vx += sx * 0.05; b.vx -= sx * 0.05; }
        else         { var sy = (a.y < b.y ? -1 : 1) * 0.6; a.y += sy; b.y -= sy; a.vy += sy * 0.05; b.vy -= sy * 0.05; }
      }
    }
    chips.forEach(function (o) { if (!o.drag) paint(o); });
    raf = requestAnimationFrame(loop);
  }

  /* ---- aiming + dropping ---------------------------------------------------- */
  function zone() {
    var w = world.getBoundingClientRect(), a = axis.getBoundingClientRect();
    return { left: a.left, right: a.right, top: w.top - 10, bottom: a.bottom + 10, width: a.width };
  }
  function inZone(x, y) {
    if (isNaN(x)) return false;
    var z = zone();
    return y > z.top && y < z.bottom && x > z.left - 20 && x < z.right + 20;
  }
  function monthAt(clientX) {
    var z = zone();
    return clamp(Math.floor((clientX - z.left) / z.width * total()), 0, nowAt());
  }
  function showGuide(at) {
    var cr = canvas.getBoundingClientRect(), w = world.getBoundingClientRect(), a = axis.getBoundingClientRect();
    guide.hidden = false;
    guide.style.left = ((at + 0.5) / total() * 100) + '%';
    guide.style.top = (w.top - cr.top) + 'px';
    guide.style.height = (a.top - w.top) + 'px';
    guide.firstChild.textContent = label(at);
  }
  function hideGuide() { guide.hidden = true; }

  function bindChip(o) {
    var c = o.el;
    c.addEventListener('pointerdown', function (e) {
      if (state !== 'playing' || active || (e.button !== undefined && e.button !== 0)) return;
      e.preventDefault();                          // no text selection / native drag
      var r = c.getBoundingClientRect();
      o.drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* window listeners cover it */ }
      // listen on the window too, so a release anywhere always ends the drag —
      // even if the browser drops pointer capture
      function move(ev) {
        if (!o.drag || ev.pointerId !== o.drag.id) return;
        if (!o.drag.moved) { o.drag.moved = true; c.classList.add('is-dragging'); }
        c.style.transform = 'none';
        c.style.left = (ev.clientX - o.drag.dx) + 'px';
        c.style.top  = (ev.clientY - o.drag.dy) + 'px';
        if (inZone(ev.clientX, ev.clientY)) showGuide(monthAt(ev.clientX)); else hideGuide();
      }
      function up(ev) { if (o.drag && ev.pointerId === o.drag.id) finish(ev.clientX, ev.clientY); }
      function cancel() { if (o.drag) finish(NaN, NaN); }   // capture lost / window blurred: float back
      function finish(x, y) {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
        window.removeEventListener('blur', cancel);
        c.removeEventListener('lostpointercapture', lost);
        active = null;
        var moved = o.drag.moved; o.drag = null;
        hideGuide();
        if (!moved) return;
        if (inZone(x, y)) { drop(o, monthAt(x)); return; }
        var sr = sky.getBoundingClientRect(), rr = c.getBoundingClientRect();   // drift on from where it was let go
        c.classList.remove('is-dragging');
        c.style.left = c.style.top = '';
        o.x = clamp(rr.left - sr.left, 0, sr.width - o.w);
        o.y = clamp(rr.top - sr.top, 4, sr.height - o.h - 6);
        paint(o);
      }
      // capture can be lost right before pointerup arrives; give pointerup a beat to land first
      function lost() { setTimeout(function () { if (o.drag) cancel(); }, 0); }
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
      window.addEventListener('blur', cancel);
      c.addEventListener('lostpointercapture', lost);
      active = { cancel: cancel };
    });

    // keyboard
    c.addEventListener('keydown', function (e) {
      if (state !== 'playing') return;
      if (!c.classList.contains('is-aiming')) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault(); c.classList.add('is-aiming'); o.aim = Math.floor(nowAt() / 2); showGuide(o.aim);
          status.innerHTML = '<span>← / → moves a month (shift: a year) · enter places · esc cancels</span>';
        }
        return;
      }
      var step = e.shiftKey ? 12 : 1;
      if (e.key === 'ArrowLeft')  { e.preventDefault(); o.aim = clamp(o.aim - step, 0, nowAt()); showGuide(o.aim); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); o.aim = clamp(o.aim + step, 0, nowAt()); showGuide(o.aim); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hideGuide(); drop(o, o.aim, true); }
      else if (e.key === 'Escape') { c.classList.remove('is-aiming'); hideGuide(); status.innerHTML = '<span>drag each milestone back to where it belongs.</span>'; }
    });
  }

  function drop(o, at, fromKeyboard) {
    var p = o.pin, i = chips.indexOf(o);
    if (state !== 'playing' || i === -1) return;     // stale chip from an earlier round
    chips.splice(i, 1);
    var next = chips[0];
    o.el.remove();
    p._guess = at;
    p._span.textContent = p._text;
    p.classList.remove('is-gone');
    p.classList.add('is-guess');
    p.style.setProperty('--at', at);
    layoutRows(pins.filter(function (q) { return !q.classList.contains('is-gone'); }), function (q) { return q._guess; });
    placed++;
    if (fromKeyboard && next) next.el.focus({ preventScroll: true });
    showPlaced();
    if (placed === pins.length) setTimeout(reveal, 500);
  }

  /* ---- reveal + score --------------------------------------------------------- */
  function reveal() {
    cancelAnimationFrame(raf);
    tl.classList.add('is-revealed');            // fold the empty sky away
    var sum = 0, offs = 0;
    pins.forEach(function (p, i) {
      var off = Math.abs(p._guess - p._at);
      offs += off;
      sum += score(off);
      // slide each pin home and put the timeline back exactly as it was —
      // the result lives only in the top-right readout
      var r = round;
      setTimeout(function () {
        if (r !== round) return;
        p.classList.remove('is-guess', 'is-flip');
        p.style.setProperty('--at', p._at);
        p.style.setProperty('--row', p._row);
      }, i * 90);
    });
    var pct100  = Math.round(sum / pins.length * 100);
    var avgDays = Math.round(offs / pins.length * DAYS_PER_MONTH);
    status.innerHTML = '';
    acc.classList.add('is-score');
    countUp(pct100, avgDays);
    btn.textContent = 'reset ↺';
    state = 'done';
  }

  function score(off) { return off <= FULL_MARKS_WITHIN ? 1 : Math.max(0, 1 - off / ZERO_AT); }

  function showPlaced() {
    acc.hidden = false;
    accNum.textContent = placed + ' / ' + pins.length;
    accCap.textContent = 'placed';
  }

  // the score counts up — the one eye-catching moment of the game
  // accuracy and average days off count up together — the one eye-catching moment
  function countUp(pct100, days) {
    function paint(e) {
      accNum.textContent = Math.round(pct100 * e) + '%';
      accCap.textContent = 'accuracy · avg ≈ ' + Math.round(days * e) + ' days off';
    }
    if (REDUCE) { paint(1); return; }
    var t0 = performance.now(), D = 1100;
    (function tick() {
      // one clock (performance.now), clamped — rAF timestamps can predate t0
      var k = clamp((performance.now() - t0) / D, 0, 1);
      paint(1 - Math.pow(1 - k, 3));
      if (k < 1) requestAnimationFrame(tick);
    })();
  }


  // stack labels into rows by their (guessed or true) position; flip near the right edge
  function layoutRows(list, atOf) {
    var w = world.getBoundingClientRect().width, T = total();
    var rows = [];
    list.slice().sort(function (a, b) { return atOf(a) - atOf(b); }).forEach(function (p) {
      var x = (atOf(p) + 0.5) / T * w;
      var lw = p._span.getBoundingClientRect().width + 14;
      var flip = x + lw > w;
      p.classList.toggle('is-flip', flip);
      var a = flip ? x - lw : x, b = flip ? x : x + lw;
      var r = 0;
      while (rows[r] && rows[r].some(function (s) { return a < s[1] && b > s[0]; })) r++;
      (rows[r] = rows[r] || []).push([a, b]);
      p.style.setProperty('--row', r);
    });
  }
})();

/* ---- phones (≤640px): the same game on a time-scaled vertical axis ----------
   Play swaps the vertical list (js/timeline.js) for a vertical axis — now at
   the top, roles as bars left of the spine, year ticks. Names wait in a tray
   that sticks under the top bar; drag them onto the spine (the page scrolls
   near the screen edges). Same scoring and reset as desktop; once the answers
   land, the timeline folds back into the normal list. */
(function () {
  var sec = document.getElementById('experience');
  var tl  = sec && sec.querySelector('.timeline');
  if (!tl) return;
  var mq = window.matchMedia('(max-width: 640px)');
  var REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MON = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  var PHONE_PLAY = 'guess the dates ▸';
  var PX = 7;                     // pixels per month on the axis
  var DAYS_PER_MONTH = 30.44, ZERO_AT = 24;

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function idx(n, p) { return parseInt(n.style.getPropertyValue(p), 10); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function label(at) { return MON[at % 12] + ' ' + (2020 + Math.floor(at / 12)); }
  function nowAt() { var d = new Date(); return (d.getFullYear() - 2020) * 12 + d.getMonth(); }

  // data from the desktop chart
  var milestones = Array.prototype.map.call(tl.querySelectorAll('.timeline__pin'), function (p) {
    return { at: idx(p, '--at'), key: p.classList.contains('timeline__pin--key'), text: p.querySelector('span:last-child').textContent };
  });
  var roles = Array.prototype.map.call(tl.querySelectorAll('.timeline__me > li'), function (li) {
    var t = function (c) { var e = li.querySelector('.' + c); return e ? e.textContent : ''; };
    return {
      point: li.classList.contains('timeline__point'), open: li.classList.contains('timeline__span--open'),
      cur: li.classList.contains('timeline__span--current'),
      at: idx(li, '--at'), from: idx(li, '--from'), to: li.classList.contains('timeline__span--current') ? nowAt() : idx(li, '--to'),
      role: t('timeline__role'), dates: t('timeline__dates')
    };
  });

  // ui
  var head = sec.querySelector('.section__title');
  var hud = el('div', 'tlp-hud');
  var btn = el('button', 'tlp-play', PHONE_PLAY); btn.type = 'button'; btn.setAttribute('aria-pressed', 'false');
  var acc = el('div', 'tlp-acc', '<span class="tlp-acc__num"></span><span class="tlp-acc__cap"></span>'); acc.hidden = true;
  hud.appendChild(btn); hud.appendChild(acc);
  head.insertAdjacentElement('afterend', hud);
  var status = el('div', 'tlp-status'); hud.insertAdjacentElement('afterend', status);
  var tray = el('div', 'tlp-tray'); status.insertAdjacentElement('afterend', tray);
  var axis = el('div', 'tlp-axis');
  var list = sec.querySelector('.timeline-v');
  (list || tl).insertAdjacentElement('afterend', axis);
  var guide = el('div', 'tlp-guide', '<span></span>'); guide.hidden = true;

  var N = nowAt(), state = 'idle', placed = [], round = 0;
  function y(at) { return (N - at) * PX; }                       // newest at the top

  function buildAxis() {
    axis.innerHTML = '';
    var w = axis.clientWidth || 340;
    axis.style.setProperty('--spine', Math.round(w * 0.42) + 'px');
    axis.style.height = (N * PX + 24) + 'px';
    axis.appendChild(el('div', 'tlp-spine'));
    axis.appendChild(el('div', 'tlp-now', '<span>now</span>'));
    for (var yr = 2020; yr <= 2020 + Math.floor(N / 12); yr++) {
      var t = el('div', 'tlp-year', '<span>' + yr + '</span>'); t.style.top = y((yr - 2020) * 12) + 'px'; axis.appendChild(t);
    }
    roles.forEach(function (r) {
      var spine = 'var(--spine)';
      var mid;
      if (r.point) {
        var pt = el('div', 'tlp-point'); pt.style.top = y(r.at) + 'px'; pt.style.left = 'calc(' + spine + ' - 14px)'; axis.appendChild(pt);
        mid = r.at;
      } else {
        var bar = el('div', 'tlp-bar' + (r.open ? ' tlp-bar--open' : '') + (r.cur ? ' tlp-bar--current' : ''));
        bar.style.top = y(r.to) + 'px'; bar.style.height = ((r.to - r.from + 1) * PX) + 'px';
        bar.style.left = 'calc(' + spine + ' - ' + (r.role === 'intern' ? 22 : 14) + 'px)';
        axis.appendChild(bar);
        mid = (r.from + r.to) / 2;
      }
      var lab = el('div', 'tlp-role' + (r.cur ? ' tlp-role--current' : ''), '<b>' + r.role + '</b><small>' + r.dates + '</small>');
      lab.style.top = y(mid) + 'px';
      axis.appendChild(lab);
    });
    axis.appendChild(guide);
  }

  function inAxis(cx, cy) { var r = axis.getBoundingClientRect(); return cx >= r.left && cx <= r.right && cy >= r.top - 10 && cy <= r.bottom + 10; }
  function monthAt(cy) { var r = axis.getBoundingClientRect(); return clamp(Math.round(N - (cy - r.top) / PX), 0, N); }
  function showGuide(at) { guide.hidden = false; guide.style.top = y(at) + 'px'; guide.firstChild.textContent = label(at); }

  /* ---- start / reset ---- */
  btn.addEventListener('click', function () { state === 'idle' ? start() : reset(); });

  function start() {
    var r = ++round;
    state = 'playing'; placed = [];
    btn.textContent = 'reset ↺'; btn.setAttribute('aria-pressed', 'true');
    acc.hidden = false; acc.classList.remove('is-score');
    acc.firstChild.textContent = '0 / ' + milestones.length; acc.lastChild.textContent = 'placed';
    status.textContent = 'drag each name onto the line, at the month it happened.';
    sec.classList.add('is-playing');
    buildAxis();
    sec.scrollIntoView({ behavior: REDUCE ? 'auto' : 'smooth', block: 'start' });
    tray.innerHTML = '';
    milestones.slice().sort(function () { return Math.random() - 0.5; }).forEach(function (m) {
      var c = el('button', 'tlp-chip', m.text); c.type = 'button'; c._m = m;
      c.style.setProperty('--dur', (3 + Math.random() * 1.5).toFixed(2) + 's');
      c.style.setProperty('--delay', (-Math.random() * 3).toFixed(2) + 's');
      bind(c, r);
      tray.appendChild(c);
    });
  }

  function reset() {
    round++; state = 'idle';
    stopScroll();
    sec.classList.remove('is-playing');
    tray.innerHTML = ''; axis.innerHTML = ''; status.textContent = '';
    acc.hidden = true; acc.classList.remove('is-score');
    btn.textContent = PHONE_PLAY; btn.setAttribute('aria-pressed', 'false');
  }

  /* ---- dragging, with edge auto-scroll ---- */
  var scrollV = 0, scrollRaf = 0, lastY = 0, lastX = 0, dragging = null;
  function edgeScroll() {
    if (!scrollV) { scrollRaf = 0; return; }
    window.scrollBy(0, scrollV);
    if (dragging) dragging.move(lastX, lastY);
    scrollRaf = requestAnimationFrame(edgeScroll);
  }
  function stopScroll() { scrollV = 0; cancelAnimationFrame(scrollRaf); scrollRaf = 0; }

  function bind(c, r) {
    c.addEventListener('pointerdown', function (e) {
      if (state !== 'playing' || r !== round || dragging) return;
      e.preventDefault();
      var b = c.getBoundingClientRect(), id = e.pointerId;
      var dx = e.clientX - b.left, dy = e.clientY - b.top;
      try { c.setPointerCapture(id); } catch (err) {}
      var moved = false;
      function move(x, yy) {
        if (!moved) { moved = true; c.style.width = b.width + 'px'; c.classList.add('is-dragging'); }
        c.style.left = (x - dx) + 'px'; c.style.top = (yy - dy) + 'px';
        if (inAxis(x, yy)) showGuide(monthAt(yy)); else guide.hidden = true;
      }
      function onMove(ev) {
        if (ev.pointerId !== id) return;
        lastX = ev.clientX; lastY = ev.clientY;
        move(lastX, lastY);
        var H = window.innerHeight, edge = 70;
        scrollV = lastY > H - edge ? Math.min(14, (lastY - (H - edge)) / 4) : lastY < edge + 60 ? -Math.min(14, (edge + 60 - lastY) / 4) : 0;
        if (scrollV && !scrollRaf) scrollRaf = requestAnimationFrame(edgeScroll);
      }
      function finish(ev) {
        if (ev && ev.pointerId !== undefined && ev.pointerId !== id) return;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', cancel);
        window.removeEventListener('blur', cancel);
        stopScroll(); dragging = null; guide.hidden = true;
        var x = ev && ev.clientX, yy = ev && ev.clientY;
        if (moved && ev && ev.type === 'pointerup' && inAxis(x, yy)) { place(c, monthAt(yy)); return; }
        c.classList.remove('is-dragging'); c.style.left = c.style.top = c.style.width = '';
      }
      function cancel() { finish({ type: 'cancel' }); }
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', cancel);
      window.addEventListener('blur', cancel);
      dragging = { move: move };
    });
  }

  /* ---- placing + reveal ---- */
  function place(c, at) {
    var m = c._m; c.remove();
    var pin = el('div', 'tlp-pin' + (m.key ? ' is-key' : ''), '<span>' + m.text + '</span>');
    pin.style.top = y(at) + 'px';
    pin._m = m; pin._guess = at;
    axis.appendChild(pin);
    placed.push(pin);
    spread();
    acc.firstChild.textContent = placed.length + ' / ' + milestones.length;
    if (placed.length === milestones.length) setTimeout(reveal, 500);
  }

  // nudge labels apart vertically so they never overlap
  function spread(useTruth) {
    var list = placed.slice().sort(function (a, b) { return (useTruth ? a._m.at : a._guess) < (useTruth ? b._m.at : b._guess) ? 1 : -1; });
    var last = -1e9;
    list.forEach(function (p) {
      var base = y(useTruth ? p._m.at : p._guess);
      var top = Math.max(base, last + 18);
      p.firstChild.style.transform = 'translateY(' + (top - base) + 'px)';
      last = top;
    });
  }

  function reveal() {
    var r = round;
    state = 'done';
    status.textContent = '';
    var sum = 0, offs = 0;
    placed.forEach(function (p) {
      var off = Math.abs(p._guess - p._m.at); offs += off; sum += Math.max(0, 1 - off / ZERO_AT);
      p.classList.add('is-true'); p.style.top = y(p._m.at) + 'px';
    });
    spread(true);
    var pct = Math.round(sum / placed.length * 100), days = Math.round(offs / placed.length * DAYS_PER_MONTH);
    acc.classList.add('is-score');
    countUp(pct, days);
    // fold back into the normal list once the answers have landed
    setTimeout(function () { if (r === round) { sec.classList.remove('is-playing'); axis.innerHTML = ''; } }, REDUCE ? 600 : 2400);
  }

  function countUp(pct, days) {
    function paint(e) { acc.firstChild.textContent = Math.round(pct * e) + '%'; acc.lastChild.textContent = 'accuracy · avg ≈ ' + Math.round(days * e) + ' days off'; }
    if (REDUCE) return paint(1);
    var t0 = performance.now();
    (function tick() { var k = clamp((performance.now() - t0) / 1100, 0, 1); paint(1 - Math.pow(1 - k, 3)); if (k < 1) requestAnimationFrame(tick); })();
  }

  mq.addEventListener('change', function () { if (!mq.matches && state !== 'idle') reset(); });
})();
