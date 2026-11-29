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

  // on narrow screens the chart scrolls sideways — open it at "now", not 2020
  tl.scrollLeft = tl.scrollWidth;
})();
