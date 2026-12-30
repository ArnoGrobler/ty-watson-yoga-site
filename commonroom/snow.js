/* Snow for the Winter room.
 *
 * Everything is drawn BEHIND the page content, so text is never covered: the
 * falling flakes on a canvas pinned to the screen, and each card's drift on a
 * small canvas of its own that is part of the page, so it scrolls with the card.
 * Flakes that meet the top edge of the Notice Board (.al-updates) settle there
 * into a drift. The other cards can gather snow too: see findBoards(). The drift is a row of thin columns: snow slides from a column to a
 * lower neighbour when the slope is too steep, and whatever slides past the
 * end of the card drops off the side as loose flakes. Now and then an
 * overloaded end gives way. The cursor ploughs through the drift: a slow pass
 * nudges the snow along, a fast one throws it into the air. Falling flakes near
 * its path are swept along in the same way, then drift back into their fall.
 *
 * The snow waits until the room has finished loading: the page sets the class
 * "al-loaded" on <body> and fires "al:loaded" (see alCascade in the room page).
 * It then falls in from the top edge.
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
  var layer = document.createElement("div");
  layer.className = "al-drifts";
  layer.setAttribute("aria-hidden", "true");
  document.body.insertBefore(layer, canvas.nextSibling);
  var ABOVE = 56, BELOW = 24;   // room on a drift's canvas above / below the card's edge

  var W = 0, H = 0, DPR = 1, small = false;
  var far = [], near = [], loose = [];
  var drifts = new Map(); // one drift per card
  var mouse = { x: 0, y: 0, px: 0, py: 0, on: false };
  var turn = 0, time = 0, lastScroll = window.scrollY, last = 0;

  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* ---------- set-up ---------- */
  function flake(isNear, anywhere) {
    return {
      x: rnd(-40, W + 40), y: anywhere ? rnd(-H, H) : rnd(-60, -5),
      r: isNear ? rnd(1.1, 2.3) : rnd(0.6, 1.3),
      v: isNear ? rnd(24, 44) : rnd(10, 20),
      vx: 0, vy: 0, skip: Math.random() < (isNear ? 0.68 : 0.35) ? 0 : (Math.random() < 0.6 ? 1 : 2),
      p: rnd(0, 6.28), a: isNear ? rnd(0.4, 0.75) : rnd(0.15, 0.35)
    };
  }

  function resize() {
    var dpr = DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    small = W <= 780;
    var nNear = Math.round(Math.min(90, W * 0.055 + 12)), nFar = Math.round(Math.min(80, W * 0.05 + 10));
    while (near.length < nNear) near.push(flake(true, true));
    while (far.length < nFar) far.push(flake(false, true));
    near.length = nNear; far.length = nFar;
  }

  /* Every card that gathers snow, with its drift: h = snow depth per column,
     base = the card's rounded corners, spill = snow pushed past the left / right
     end and not yet dropped. The Notice Board (first card) holds the deepest. */
  function findBoards() {
    /* Only the Notice Board gathers snow. To let every card gather it, swap the
       line below for the commented one; everything else already supports it. */
    var els = document.querySelectorAll(".al-content:not([hidden]) .al-updates");
    // var els = document.querySelectorAll(".al-content:not([hidden]) .al-updates, .al-content:not([hidden]) .al-widget");
    var list = []; turn++;
    for (var e = 0; e < els.length; e++) {
      var el = els[e], b = el.getBoundingClientRect(), n = Math.floor(b.width / COL);
      if (n < 20) continue;
      var d = drifts.get(el);
      if (!d) {
        d = { h: new Float32Array(0), base: null, spill: [0, 0], slide: null, nextSlide: rnd(8, 16),
          canvas: document.createElement("canvas"), left: null, top: null, seen: 0 };
        layer.appendChild(d.canvas);
        drifts.set(el, d);
      }
      if (n !== d.h.length) {
        var old = d.h, r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
        d.h = new Float32Array(n); d.base = new Float32Array(n);
        for (var i = 0; i < n; i++) {
          if (old.length) d.h[i] = old[Math.floor(i * old.length / n)];
          var x = (i + 0.5) * COL, m = Math.min(x, n * COL - x);
          d.base[i] = m < r ? r - Math.sqrt(r * r - (r - m) * (r - m)) : 0;
        }
      }
      var main = el.classList.contains("al-updates");
      d.cap = main ? (small ? 9 : 13) : (small ? 6 : 8);
      d.x = b.left; d.y = b.top; d.w = n * COL; d.bottom = b.bottom;
      d.seen = turn;
      list.push(d);
    }
    drifts.forEach(function (d) { d.canvas.style.display = d.seen === turn ? "" : "none"; });
    return list;
  }

  function column(board, x) {
    return Math.max(0, Math.min(board.h.length - 1, Math.floor((x - board.x) / COL)));
  }
  function surface(board, i) { return board.y + board.base[i] - board.h[i]; }

  /* ---------- the drift ---------- */
  function settle(board, i, amount) {
    var spread = 9, sum = 0, k, w = [];
    for (k = -spread; k <= spread; k++) { w[k + spread] = Math.exp(-k * k / 30); sum += w[k + spread]; }
    for (k = -spread; k <= spread; k++) {
      var j = Math.max(0, Math.min(board.h.length - 1, i + k));
      board.h[j] += amount / COL * w[k + spread] / sum;
    }
  }

  function drop(board, side, r) {
    var out = side ? 1 : -1, i = side ? board.h.length - 1 : 0;
    loose.push({
      x: side ? board.x + board.w + 1 : board.x - 1, y: board.y + board.base[i] - board.h[i] + rnd(-3, 3),
      vx: out * rnd(5, 22), vy: rnd(-4, 6), r: r, a: rnd(0.4, 0.7), m: 14
    });
  }

  function relax(board) {
    var n = board.h.length, hold = SLOPE * COL, i, pass, d, move;
    for (pass = 0; pass < 3; pass++) {
      for (i = 0; i < n - 1; i++) {
        d = (board.h[i] - board.base[i]) - (board.h[i + 1] - board.base[i + 1]);
        if (d > hold) { move = Math.min(board.h[i], (d - hold) * 0.3); board.h[i] -= move; board.h[i + 1] += move; }
        else if (d < -hold) { move = Math.min(board.h[i + 1], (-d - hold) * 0.3); board.h[i + 1] -= move; board.h[i] += move; }
      }
      for (i = 0; i < 2; i++) {
        var e = i ? n - 1 : 0;
        if (board.h[e] > 1.5) { move = (board.h[e] - 1.5) * 0.3; board.h[e] -= move; board.spill[i] += move * COL; }
      }
    }
    for (i = 0; i < 2; i++) {
      while (board.spill[i] > 45) { board.spill[i] -= 45; drop(board, i, rnd(1, 2)); }
    }
  }

  /* An overloaded end lets go for a moment. */
  function slump(board, dt) {
    if (!board.slide) {
      board.nextSlide -= dt;
      if (board.nextSlide > 0) return;
      var side = Math.random() < 0.5 ? 0 : 1, probe = side ? board.h.length - 22 : 21;
      board.nextSlide = rnd(9, 18);
      if (board.h[probe] > board.cap * 0.45) board.slide = { side: side, cols: Math.round(rnd(14, 30)), t: rnd(1.2, 2) };
      return;
    }
    board.slide.t -= dt;
    for (var k = 0; k < board.slide.cols && k < board.h.length; k++) {
      var i = board.slide.side ? board.h.length - 1 - k : k;
      var take = board.h[i] * Math.min(1, 0.6 * dt * (1 - k / board.slide.cols * 0.7));
      board.h[i] -= take; board.spill[board.slide.side] += take * COL;
    }
    if (board.slide.t <= 0) board.slide = null;
  }

  function land(board, f) {
    var i = column(board, f.x), amount = f.r * f.r * PACK;
    if (board.h[i] < board.cap * rnd(0.8, 1.1)) settle(board, i, amount);
    else board.spill[i < board.h.length / 2 ? 0 : 1] += amount * 0.4;   // full: it leaves at the end
  }

  /* Has this flake just reached the top of a card? It settles there, unless it
     is one of those falling further back, which pass behind and land lower. */
  function caught(boards, f, before) {
    for (var b = 0; b < boards.length; b++) {
      var board = boards[b];
      if (f.x <= board.x || f.x >= board.x + board.w) continue;
      var top = surface(board, column(board, f.x));
      if (before <= top + 2 && f.y >= top) {
        if (f.skip > 0) { f.skip--; f.y = Math.max(f.y, top + 3); return false; }
        if (top > -4) land(board, f);
        return true;
      }
    }
    return false;
  }

  /* A card scrolled off the top keeps gathering: no flakes are drawn up there, so
     let the number that would have landed settle at random spots instead. */
  function pileUnseen(board, dt) {
    if (board.y > -4 || time < 6) return;
    var top = board.y + window.scrollY + 30;        // how far a flake falls to reach the card
    function rate(count, speed, share) {            // landings per second
      var hit = share * Math.min(1, board.w / (W + 80));
      return count * speed * hit / (hit * top + (1 - hit) * (H + 40));
    }
    board.due = (board.due || 0) + dt * (rate(near.length, 34, 0.68) + rate(far.length, 15, 0.35));
    while (board.due >= 1) {
      board.due--;
      land(board, { x: board.x + Math.random() * board.w, r: Math.random() < 0.75 ? rnd(1.1, 2.3) : rnd(0.6, 1.3) });
    }
  }

  /* ---------- the cursor ---------- */
  function puff(x, y, vx, vy, mass) {
    if (loose.length > 260) return false;
    loose.push({ x: x, y: y, vx: vx, vy: vy, r: rnd(0.9, 2), a: rnd(0.45, 0.8), m: mass });
    return true;
  }

  function push(board, dt) {
    var x0 = mouse.px, y0 = mouse.py, dx = mouse.x - x0, dy = mouse.y - y0;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (!mouse.on || dist < 0.5) return;
    var speed = Math.min(dist / dt, 3200), n = board.h.length;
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
      if (y < surface(board, c) - 7 || y > board.y + board.base[c] + 12) continue;
      for (var k = -reach; k <= reach; k++) {
        var i = c + k;
        if (i < 0 || i >= n || board.h[i] < 0.3) continue;
        var take = board.h[i] * grip * (1 - Math.abs(k) / (reach + 1)), mass = take * COL;
        board.h[i] -= take;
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
          else board.spill[side] += mass * 0.5;
        } else if (board.h[to] < board.cap * 2.6) board.h[to] += mass / COL;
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
    var boards = findBoards(), i, f, b;

    stir(far, 0.45, dt); stir(near, 1, dt); stir(loose, 1, dt);

    for (i = 0; i < far.length; i++) {
      f = far[i]; ease(f, dt);
      var was = f.y;
      f.x += (wind * 0.5 + Math.sin(time * 0.5 + f.p) * 5 + f.vx) * dt;
      f.y += (f.v + f.vy) * dt;
      if (caught(boards, f, was)) { far[i] = flake(false); continue; }
      if (f.wait) { if (f.y > 0) f.wait = false; continue; }
      f.y -= moved * 0.35;
      if (f.y > H + 10) far[i] = flake(false);
      else if (moved > 0 && f.y < -H) f.y += H * 2;
    }

    for (i = 0; i < near.length; i++) {
      f = near[i]; ease(f, dt);
      var before = f.y;
      f.x += (wind + Math.sin(time * 0.7 + f.p) * 9 + f.vx) * dt;
      f.y += (f.v + f.vy) * dt;
      if (caught(boards, f, before)) { near[i] = flake(true); continue; }
      if (f.wait) { if (f.y > 0) f.wait = false; continue; }
      f.y -= moved;
      if (f.y > H + 10) near[i] = flake(true);
      else if (moved > 0 && f.y < -80) {
        /* scrolled off the top: reuse it on screen, or from the top edge while the first snow is still coming down */
        if (time < H / 24) near[i] = flake(true);
        else { f.y = rnd(0, H); f.x = rnd(-40, W + 40); }
      }
    }

    for (b = 0; b < boards.length; b++) { pileUnseen(boards[b], dt); push(boards[b], dt); slump(boards[b], dt); relax(boards[b]); }
    mouse.px = mouse.x; mouse.py = mouse.y;

    for (i = loose.length - 1; i >= 0; i--) {
      f = loose[i];
      f.vy = Math.min(f.vy + 70 * dt, 72); f.vx *= 1 - 0.6 * dt;
      var from = f.y;
      f.x += (f.vx + wind * 0.3) * dt; f.y += f.vy * dt;
      /* loose snow that comes down on a card joins the drift there */
      for (b = 0; b < boards.length; b++) {
        var board = boards[b];
        if (f.vy <= 0 || f.x <= board.x || f.x >= board.x + board.w) continue;
        var c = column(board, f.x), top = surface(board, c);
        if (from <= top + 3 && f.y >= top) { if (f.m) settle(board, c, f.m); break; }
      }
      if (b < boards.length) { loose.splice(i, 1); continue; }
      f.y -= moved;
      if (f.y > H + 20) loose.splice(i, 1);
    }
    return boards;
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
    var n = board.h.length, i, cv = board.canvas;
    /* Page coordinates, so the browser itself scrolls the drift with the card. */
    var left = board.x + window.scrollX, top = board.y + window.scrollY - ABOVE;
    if (board.left === null || Math.abs(left - board.left) > 0.3 || Math.abs(top - board.top) > 0.3) {
      board.left = left; board.top = top;
      cv.style.left = left + "px"; cv.style.top = top + "px";
    }
    var wide = Math.round(board.w * DPR), high = Math.round((ABOVE + BELOW) * DPR);
    if (cv.width !== wide || cv.height !== high) {
      cv.width = wide; cv.height = high;
      cv.style.width = board.w + "px"; cv.style.height = ABOVE + BELOW + "px";
    }
    /* Sized first, even when off screen: a stale wide canvas would widen the page. */
    if (board.y < -60 || board.y - ABOVE > H + 200) return;
    var c2 = cv.getContext("2d"), base = board.base, h = board.h;
    c2.setTransform(DPR, 0, 0, DPR, 0, ABOVE * DPR);     // y = 0 is the card's top edge
    c2.clearRect(0, -ABOVE, board.w, ABOVE + BELOW);
    c2.beginPath();
    c2.moveTo(0, base[0]);
    for (i = 0; i < n; i++) {
      var a = h[Math.max(0, i - 1)], c = h[Math.min(n - 1, i + 1)];
      c2.lineTo((i + 0.5) * COL, base[i] - (a + h[i] * 2 + c) / 4);
    }
    c2.lineTo(board.w, base[n - 1]);
    for (i = n - 1; i >= 0; i--) c2.lineTo((i + 0.5) * COL, base[i]);
    c2.closePath();
    var g = c2.createLinearGradient(0, -board.cap, 0, 8);
    g.addColorStop(0, "rgba(232, 240, 248, .82)"); g.addColorStop(1, "rgba(170, 193, 216, .28)");
    c2.fillStyle = g; c2.fill();
  }

  function draw(boards) {
    ctx.clearRect(0, 0, W, H);
    if (!still) { dots(far); dots(near); }
    for (var b = 0; b < boards.length; b++) drawDrift(boards[b]);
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
    var boards = findBoards();
    boards.forEach(function (board) {
      if (board.set === board.h.length) return;
      board.set = board.h.length;
      for (var i = 0; i < board.set; i++) {
        var edge = Math.min(i, board.set - 1 - i) * COL * SLOPE;
        board.h[i] = Math.max(0, Math.min(edge, board.cap * (0.6 + 0.12 * Math.sin(i * 0.05) + 0.08 * Math.sin(i * 0.13))));
      }
    });
    draw(boards);
  }

  function start() {
    resize();
    /* The first snow comes in from the top only: every flake starts above the
       screen, spread out so they arrive one by one. "wait" keeps scrolling from
       moving a flake that has not come in yet. */
    near.concat(far).forEach(function (f) { f.y = -rnd(4, H); f.wait = true; });
    lastScroll = window.scrollY; last = performance.now();
    window.addEventListener("resize", function () { resize(); if (still) stillFrame(); });
    if (still) {
      window.addEventListener("scroll", stillFrame, { passive: true });
      new MutationObserver(stillFrame).observe(document.getElementById("content"), { attributes: true, childList: true });
      stillFrame();
    } else {
      requestAnimationFrame(frame);
    }
  }

  if (document.body.classList.contains("al-loaded")) start();
  else document.addEventListener("al:loaded", start, { once: true });
})();
