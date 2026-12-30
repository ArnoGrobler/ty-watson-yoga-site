/* Snow for the Winter room.
 *
 * Draws on one canvas BEHIND the page content, so text is never covered.
 * Flakes that meet the top edge of the Notice Board (.al-updates) settle into
 * a drift. The drift is a row of thin columns: snow slides from a column to a
 * lower neighbour when the slope is too steep, and whatever slides past the
 * end of the board drops off the side as loose flakes. Now and then an
 * overloaded end gives way. The cursor ploughs through the drift: a slow pass
 * nudges the snow along, a fast one throws it into the air. Falling flakes near
 * its path are swept along in the same way, then drift back into their fall.
 *
 * Visitors who ask their device for reduced motion get a still drift instead.
 * To remove the snow, delete this file's <script> tag from the room page.
 */
(function () {
  "use strict";

  var COL = 3;            // width of one drift column, px
  var SLOPE = 0.55;       // steepest slope the snow can hold
  var PACK = 9;           // how much drift one flake makes
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var canvas = document.createElement("canvas");
  canvas.className = "al-snow";
  canvas.setAttribute("aria-hidden", "true");
  document.body.insertBefore(canvas, document.body.firstChild);
  var ctx = canvas.getContext("2d");

  var W = 0, H = 0, small = false, cap = 13;
  var far = [], near = [], loose = [];
  var h = new Float32Array(0), base = new Float32Array(0);
  var spill = [0, 0];     // snow pushed past the left / right end, not yet dropped
  var mouse = { x: 0, y: 0, px: 0, py: 0, on: false };
  var slide = null, nextSlide = 9;
  var time = 0, lastScroll = window.scrollY, last = 0;

  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* ---------- set-up ---------- */
  function flake(isNear, anywhere) {
    return {
      x: rnd(-40, W + 40), y: anywhere ? rnd(-H, H) : rnd(-60, -5),
      r: isNear ? rnd(1.1, 2.3) : rnd(0.6, 1.3),
      v: isNear ? rnd(24, 44) : rnd(10, 20),
      vx: 0, vy: 0, p: rnd(0, 6.28), a: isNear ? rnd(0.4, 0.75) : rnd(0.15, 0.35)
    };
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    small = W <= 780;
    cap = small ? 9 : 13;
    var nNear = Math.round(Math.min(90, W * 0.055 + 12)), nFar = Math.round(Math.min(80, W * 0.05 + 10));
    while (near.length < nNear) near.push(flake(true, true));
    while (far.length < nFar) far.push(flake(false, true));
    near.length = nNear; far.length = nFar;
  }

  /* The board's top edge. Its rounded corners are part of the surface. */
  function findBoard() {
    var el = document.querySelector(".al-content:not([hidden]) .al-updates");
    if (!el) return null;
    var b = el.getBoundingClientRect();
    if (b.width < 60) return null;
    var n = Math.floor(b.width / COL);
    if (n !== h.length) {
      var old = h, r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      h = new Float32Array(n); base = new Float32Array(n);
      for (var i = 0; i < n; i++) {
        if (old.length) h[i] = old[Math.floor(i * old.length / n)];
        var x = (i + 0.5) * COL, d = Math.min(x, n * COL - x);
        base[i] = d < r ? r - Math.sqrt(r * r - (r - d) * (r - d)) : 0;
      }
    }
    return { x: b.left, y: b.top, w: n * COL, bottom: b.bottom };
  }

  function column(board, x) {
    return Math.max(0, Math.min(h.length - 1, Math.floor((x - board.x) / COL)));
  }
  function surface(board, i) { return board.y + base[i] - h[i]; }

  /* ---------- the drift ---------- */
  function settle(i, amount) {
    var spread = 9, sum = 0, k, w = [];
    for (k = -spread; k <= spread; k++) { w[k + spread] = Math.exp(-k * k / 30); sum += w[k + spread]; }
    for (k = -spread; k <= spread; k++) {
      var j = Math.max(0, Math.min(h.length - 1, i + k));
      h[j] += amount / COL * w[k + spread] / sum;
    }
  }

  function drop(board, side, r) {
    var out = side ? 1 : -1, i = side ? h.length - 1 : 0;
    loose.push({
      x: side ? board.x + board.w + 1 : board.x - 1, y: board.y + base[i] - h[i] + rnd(-3, 3),
      vx: out * rnd(5, 22), vy: rnd(-4, 6), r: r, a: rnd(0.4, 0.7)
    });
  }

  function relax(board) {
    var n = h.length, hold = SLOPE * COL, i, pass, d, move;
    for (pass = 0; pass < 3; pass++) {
      for (i = 0; i < n - 1; i++) {
        d = (h[i] - base[i]) - (h[i + 1] - base[i + 1]);
        if (d > hold) { move = Math.min(h[i], (d - hold) * 0.3); h[i] -= move; h[i + 1] += move; }
        else if (d < -hold) { move = Math.min(h[i + 1], (-d - hold) * 0.3); h[i + 1] -= move; h[i] += move; }
      }
      for (i = 0; i < 2; i++) {
        var e = i ? n - 1 : 0;
        if (h[e] > 1.5) { move = (h[e] - 1.5) * 0.3; h[e] -= move; spill[i] += move * COL; }
      }
    }
    for (i = 0; i < 2; i++) {
      while (spill[i] > 45) { spill[i] -= 45; drop(board, i, rnd(1, 2)); }
    }
  }

  /* An overloaded end lets go for a moment. */
  function slump(board, dt) {
    if (!slide) {
      nextSlide -= dt;
      if (nextSlide > 0) return;
      var side = Math.random() < 0.5 ? 0 : 1, probe = side ? h.length - 22 : 21;
      nextSlide = rnd(9, 18);
      if (h[probe] > cap * 0.45) slide = { side: side, cols: Math.round(rnd(14, 30)), t: rnd(1.2, 2) };
      return;
    }
    slide.t -= dt;
    for (var k = 0; k < slide.cols && k < h.length; k++) {
      var i = slide.side ? h.length - 1 - k : k;
      var take = h[i] * Math.min(1, 0.6 * dt * (1 - k / slide.cols * 0.7));
      h[i] -= take; spill[slide.side] += take * COL;
    }
    if (slide.t <= 0) slide = null;
  }

  function land(board, f) {
    var i = column(board, f.x), amount = f.r * f.r * PACK;
    if (h[i] < cap * rnd(0.8, 1.1)) settle(i, amount);
    else spill[i < h.length / 2 ? 0 : 1] += amount * 0.4;   // full: it leaves at the end
  }

  /* ---------- the cursor ---------- */
  function puff(x, y, vx, vy, mass) {
    if (loose.length > 260) return false;
    loose.push({ x: x, y: y, vx: vx, vy: vy, r: rnd(0.9, 2), a: rnd(0.45, 0.8), m: mass });
    return true;
  }

  function push(board, dt) {
    var x0 = mouse.px, y0 = mouse.py, dx = mouse.x - x0, dy = mouse.y - y0;
    mouse.px = mouse.x; mouse.py = mouse.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (!mouse.on || dist < 0.5) return;
    var speed = Math.min(dist / dt, 3200), n = h.length;
    var force = Math.min(1, speed / 1600);          // 0 = barely moving, 1 = a hard swipe
    var dir = Math.abs(dx) < 0.5 ? 0 : (dx > 0 ? 1 : -1);
    var steps = Math.max(1, Math.ceil(dist / COL));
    var reach = Math.round(2 + force * 4);          // columns touched either side of the tip
    var carry = Math.round(3 + force * 11);         // columns the snow is shoved ahead
    var grip = (0.08 + force * 0.6) / Math.sqrt(reach);

    for (var q = 1; q <= steps; q++) {
      var x = x0 + dx * q / steps, y = y0 + dy * q / steps;
      if (x < board.x - 6 || x > board.x + board.w + 6) continue;
      var c = column(board, x);
      if (y < surface(board, c) - 7 || y > board.y + base[c] + 12) continue;
      for (var k = -reach; k <= reach; k++) {
        var i = c + k;
        if (i < 0 || i >= n || h[i] < 0.3) continue;
        var take = h[i] * grip * (1 - Math.abs(k) / (reach + 1)), mass = take * COL;
        h[i] -= take;
        /* the faster the pass, the more of it goes up instead of along */
        var thrown = mass * Math.max(0, force - 0.2) * 0.8;
        if (thrown > 0 && Math.random() < thrown / 14) {
          if (puff(x + rnd(-6, 6), surface(board, i) - 2, dx / dt * rnd(0.06, 0.16) + rnd(-12, 12),
              -rnd(20, 45 + force * 60), 14)) mass -= Math.min(mass, 14);
        }
        var to = i + dir * carry;
        if (to < 0 || to >= n) {
          var side = to < 0 ? 0 : 1;
          if (force > 0.2 && Math.random() < mass / 14) puff(side ? board.x + board.w + 2 : board.x - 2,
            board.y - rnd(0, 6), dir * rnd(20, 60 + force * 170), -rnd(0, 20 + force * 50), 0);
          else spill[side] += mass * 0.5;
        } else if (h[to] < cap * 2.6) h[to] += mass / COL;
        else puff(board.x + to * COL, surface(board, to) - 2, dir * rnd(10, 60), -rnd(15, 50), mass);
      }
    }
  }

  /* Air dragged along by the cursor. Distant flakes (weight < 1) feel it less. */
  function stir(list, weight, dt) {
    var x0 = mouse.px, y0 = mouse.py, dx = mouse.x - x0, dy = mouse.y - y0, d2 = dx * dx + dy * dy;
    if (!mouse.on || d2 < 0.25) return;
    var speed = Math.sqrt(d2) / dt, top = Math.min(speed, 1800) / speed;
    var ux = dx / dt * top, uy = dy / dt * top;
    var reach = 45 + Math.min(speed, 1800) * 0.035;
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      var t = Math.max(0, Math.min(1, ((f.x - x0) * dx + (f.y - y0) * dy) / d2));
      var ox = f.x - (x0 + dx * t), oy = f.y - (y0 + dy * t), d = Math.sqrt(ox * ox + oy * oy);
      if (d > reach) continue;
      var pull = (1 - d / reach) * weight, blend = Math.min(1, 14 * dt), out = Math.min(speed, 1800) * 0.07 / (d + 1);
      f.vx += (ux * 0.22 * pull + ox * out * pull - f.vx) * blend * pull;
      f.vy += (uy * 0.22 * pull + oy * out * pull - f.vy) * blend * pull;
    }
  }
  function ease(f, dt) { var k = Math.max(0, 1 - 1.5 * dt); f.vx *= k; f.vy *= k; }

  if (!still) {
    window.addEventListener("pointermove", function (e) {
      if (!mouse.on) { mouse.px = e.clientX; mouse.py = e.clientY; mouse.on = true; }
      mouse.x = e.clientX; mouse.y = e.clientY;
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", function () { mouse.on = false; });
  }

  /* ---------- one step ---------- */
  function step(dt) {
    time += dt;
    var wind = Math.sin(time * 0.13) * 9 + Math.sin(time * 0.31 + 1) * 5;
    var scroll = window.scrollY, moved = scroll - lastScroll; lastScroll = scroll;
    var board = findBoard(), i, f;

    stir(far, 0.45, dt); stir(near, 1, dt); stir(loose, 1, dt);
    if (!board) { mouse.px = mouse.x; mouse.py = mouse.y; }

    for (i = 0; i < far.length; i++) {
      f = far[i]; ease(f, dt);
      f.x += (wind * 0.5 + Math.sin(time * 0.5 + f.p) * 5 + f.vx) * dt;
      f.y += (f.v + f.vy) * dt - moved * 0.35;
      if (f.y > H + 10) { f.y -= H + 20; f.x = rnd(-40, W + 40); }
      else if (moved > 0 && f.y < -H) f.y += H * 2;
    }

    for (i = 0; i < near.length; i++) {
      f = near[i]; ease(f, dt);
      var before = f.y;
      f.x += (wind + Math.sin(time * 0.7 + f.p) * 9 + f.vx) * dt;
      f.y += (f.v + f.vy) * dt;
      if (board && f.x > board.x && f.x < board.x + board.w) {
        var top = surface(board, column(board, f.x));
        if (before <= top + 2 && f.y >= top) { land(board, f); near[i] = flake(true); continue; }
        if (top > 0 && f.y > top && f.y < board.bottom) { near[i] = flake(true); continue; }
      }
      f.y -= moved;
      if (f.y > H + 10) near[i] = flake(true);
      else if (moved > 0 && f.y < -80) { f.y = rnd(0, H); f.x = rnd(-40, W + 40); }
    }

    if (board) { push(board, dt); slump(board, dt); relax(board); }

    for (i = loose.length - 1; i >= 0; i--) {
      f = loose[i];
      f.vy = Math.min(f.vy + 70 * dt, 72); f.vx *= 1 - 0.6 * dt;
      var from = f.y;
      f.x += (f.vx + wind * 0.3) * dt; f.y += f.vy * dt;
      /* thrown snow that comes down on the board joins the drift again */
      if (board && f.vy > 0 && f.x > board.x && f.x < board.x + board.w) {
        var c = column(board, f.x), top2 = surface(board, c);
        if (from <= top2 + 3 && f.y >= top2) { if (f.m) settle(c, f.m); loose.splice(i, 1); continue; }
      }
      f.y -= moved;
      if (f.y > H + 20) loose.splice(i, 1);
    }
    return board;
  }

  /* ---------- drawing ---------- */
  /* One soft round flake, drawn once and stamped at every size. */
  var soft = document.createElement("canvas"); soft.width = soft.height = 32;
  (function () {
    var c = soft.getContext("2d"), g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(236, 243, 250, 1)"); g.addColorStop(0.35, "rgba(236, 243, 250, .85)"); g.addColorStop(1, "rgba(236, 243, 250, 0)");
    c.fillStyle = g; c.fillRect(0, 0, 32, 32);
  })();
  function stamp(x, y, r) { var d = r * 3.2; ctx.drawImage(soft, x - d / 2, y - d / 2, d, d); }

  function dots(list) {
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (f.y < -10 || f.y > H + 10) continue;
      ctx.globalAlpha = f.a;
      stamp(f.x, f.y, f.r);
    }
    ctx.globalAlpha = 1;
  }

  function drawDrift(board) {
    var n = h.length, i;
    if (!n || board.y < -40 || board.y - cap * 2 > H) return;
    ctx.beginPath();
    ctx.moveTo(board.x, board.y + base[0]);
    for (i = 0; i < n; i++) {
      var a = h[Math.max(0, i - 1)], c = h[Math.min(n - 1, i + 1)];
      ctx.lineTo(board.x + (i + 0.5) * COL, board.y + base[i] - (a + h[i] * 2 + c) / 4);
    }
    ctx.lineTo(board.x + board.w, board.y + base[n - 1]);
    for (i = n - 1; i >= 0; i--) ctx.lineTo(board.x + (i + 0.5) * COL, board.y + base[i]);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, board.y - cap, 0, board.y + 8);
    g.addColorStop(0, "rgba(232, 240, 248, .82)"); g.addColorStop(1, "rgba(170, 193, 216, .28)");
    ctx.fillStyle = g; ctx.fill();
  }

  function draw(board) {
    ctx.clearRect(0, 0, W, H);
    if (!still) { dots(far); dots(near); }
    if (board) drawDrift(board);
    dots(loose);
  }

  function frame(now) {
    var dt = Math.min(0.04, (now - last) / 1000 || 0.016);
    last = now;
    draw(step(dt));
    requestAnimationFrame(frame);
  }

  /* Reduced motion: a settled drift, redrawn only when the page moves. */
  function stillFrame() {
    var had = h.length, board = findBoard();
    if (board && !had) {
      for (var i = 0; i < h.length; i++) {
        var edge = Math.min(i, h.length - 1 - i) * COL * SLOPE;
        h[i] = Math.max(0, Math.min(edge, cap * (0.6 + 0.12 * Math.sin(i * 0.05) + 0.08 * Math.sin(i * 0.13))));
      }
    }
    draw(board);
  }

  resize();
  window.addEventListener("resize", function () { resize(); if (still) stillFrame(); });
  if (still) {
    window.addEventListener("scroll", stillFrame, { passive: true });
    new MutationObserver(stillFrame).observe(document.getElementById("content"), { attributes: true, childList: true });
    stillFrame();
  } else {
    requestAnimationFrame(frame);
  }
})();
