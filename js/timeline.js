/* timeline.js — keeps the two-lane experience timeline current.
   The markup is static (it renders without JS); this only moves the "now"
   marker to the current month and, from january onward, extends the axis with
   the new year. Month indexes count from jan 2020. */
(function () {
  var tl = document.querySelector('.timeline');
  if (!tl) return;

  var d     = new Date();
  var now   = (d.getFullYear() - 2020) * 12 + d.getMonth();
  var total = (d.getFullYear() - 2020 + 1) * 12;          // through dec of this year

  var current = parseInt(getComputedStyle(tl).getPropertyValue('--total'), 10) || 0;
  if (total > current) {
    var axis = tl.querySelector('.timeline__axis');
    for (var y = 2020 + current / 12; y <= d.getFullYear(); y++) {
      var s = document.createElement('span');
      s.className = 'timeline__year';
      s.style.setProperty('--at', (y - 2020) * 12);
      s.textContent = y;
      axis.appendChild(s);
    }
    tl.style.setProperty('--total', total);
  }
  tl.style.setProperty('--now', now);

  // if the chart is ever shown on a narrow screen, open it at "now", not 2020
  tl.scrollLeft = tl.scrollWidth;

  /* ---- phones: a vertical, newest-first version of the same entries ---------
     Built from the chart's own markup so the two can't drift apart; CSS shows
     it only ≤640px. Entries sort by the date they display: roles by start,
     education by "class of" year (an open span's end — its start is unknown). */
  var MON = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  function idx(el, prop) { return parseInt(el.style.getPropertyValue(prop), 10); }
  function text(li, cls) { var e = li.querySelector('.' + cls); return e ? e.textContent : ''; }
  function el(tag, cls, txt) { var e = document.createElement(tag); e.className = cls; if (txt != null) e.textContent = txt; return e; }

  var rows = [];
  tl.querySelectorAll('.timeline__pin').forEach(function (p) {
    rows.push({ world: true, at: idx(p, '--at'), key: p.classList.contains('timeline__pin--key'),
                label: p.querySelector('span:last-child').textContent });
  });
  tl.querySelectorAll('.timeline__me > li').forEach(function (li) {
    var at = li.classList.contains('timeline__point') ? idx(li, '--at')
           : li.classList.contains('timeline__span--open') ? idx(li, '--to') : idx(li, '--from');
    rows.push({ world: false, at: at, cur: li.classList.contains('timeline__span--current'),
                role: text(li, 'timeline__role'), org: text(li, 'timeline__org'), dates: text(li, 'timeline__dates') });
  });
  rows.sort(function (a, b) { return b.at - a.at || (a.world ? 1 : -1); });

  var list = el('ol', 'timeline-v');
  list.setAttribute('aria-label', 'my path from 2020 to now, alongside milestones in computing');
  list.appendChild(el('li', 'timeline-v__now', 'now'));
  rows.forEach(function (r) {
    var li;
    if (r.world) {
      li = el('li', 'timeline-v__world' + (r.key ? ' timeline-v__world--key' : ''));
      li.appendChild(el('span', 'timeline-v__when', MON[r.at % 12] + ' ' + (2020 + Math.floor(r.at / 12))));
      li.appendChild(el('span', 'timeline-v__label', r.label));
    } else {
      li = el('li', 'timeline-v__me' + (r.cur ? ' timeline-v__me--current' : ''));
      var head = el('div', 'timeline-v__head');
      head.appendChild(el('span', 'timeline-v__role', r.role));
      head.appendChild(el('span', 'timeline-v__dates', r.dates));
      li.appendChild(head);
      li.appendChild(el('div', 'timeline-v__org', r.org));
    }
    list.appendChild(li);
  });
  tl.insertAdjacentElement('afterend', list);
})();
