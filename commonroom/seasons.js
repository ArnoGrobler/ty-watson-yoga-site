/* What moves in the Spring, Summer and Autumn rooms (Winter has snow.js).
 *
 * <body data-season="spring">  petals drift down on a breeze; a few rest on the Notice Board
 * <body data-season="autumn">  leaves rock as they fall and pile up on the Notice Board
 * <body data-season="summer">  fireflies wander, and now and then land on the Notice Board
 *
 * Everything is drawn BEHIND the page content. Pieces in the air are on a canvas
 * pinned to the screen; pieces at rest are on a small canvas that is part of the
 * page, so they scroll exactly with the card. A quick sweep of the cursor lifts
 * what is resting. It starts when the room has loaded ("al:loaded").
 *
 * Positions are measured from the top of the PAGE, so nothing jumps or runs out
 * when someone scrolls. Distant pieces (k < 1) scroll by less than the page.
 */
(function () {
  "use strict";

  var season = document.body.getAttribute("data-season");
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var ABOVE = 70, BELOW = 16, SIDE = 16; // room around the card's top edge on the resting canvas

  var KINDS = {
    spring: {
      near: [5.5, 8.5], fall: [17, 30], breeze: 15, gust: 13, rock: 10, thick: 0.1,
      many: function () { return 6 + W * 0.012; }, rest: function (w) { return Math.min(46, 6 + w * 0.045); },
      /* further back: k = how much it scrolls with the page, blur in 64ths of a petal */
      depths: [
        { k: 0.62, size: [4.2, 6], pace: 0.72, blur: 9, alpha: [0.7, 0.85], share: 0.8 },
        { k: 0.4, size: [3.5, 5], pace: 0.5, blur: 19, alpha: [0.6, 0.75], share: 0.9 },
        { k: 0.25, size: [3, 4.3], pace: 0.34, blur: 30, alpha: [0.55, 0.7], share: 0.9 }
      ],
      lands: 1, tallest: 30, lift: [14, 26],
      colours: ["#f2b8c6", "#eda3b6", "#f7cfd8", "#e58fa6", "#fbe3e7"]
    },
    autumn: {
      near: [8, 13], fall: [26, 42], breeze: 6, gust: 9, rock: 34, thick: 0.34,
      many: function () { return 5 + W * 0.011; }, rest: function (w) { return Math.min(64, 6 + w * 0.07); },
      depths: [{ k: 0.35, size: [4.5, 7], pace: 0.5, blur: 4, alpha: [0.4, 0.6], share: 0.8 }],
      lands: 0.6, tallest: 26, lift: [12, 22],
      colours: ["#b5482a", "#d07a2c", "#8e2430", "#e0a040", "#a35a24", "#6f1a2c"]
    }
  };
  var kind = KINDS[season];

  var canvas = document.createElement("canvas");
  canvas.className = "al-scene"; canvas.setAttribute("aria-hidden", "true");
  document.body.insertBefore(canvas, document.body.firstChild);
  var ctx = canvas.getContext("2d");
  var shelf = document.createElement("canvas");
  shelf.className = "al-rest"; shelf.setAttribute("aria-hidden", "true");
  document.body.insertBefore(shelf, canvas.nextSibling);
  var sctx = shelf.getContext("2d");

  var W = 0, H = 0, DPR = 1, pageH = 0, scroll = 0, time = 0, last = 0;
  var board = null;                     // the Notice Board: x, y, w (page), r = corner radius
  var mouse = { x: 0, y: 0, px: 0, py: 0, on: false, speed: 0 };

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function screenY(p) { return p.y - scroll * p.k; }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  }

  function measure() {
    scroll = window.scrollY;
    pageH = document.documentElement.scrollHeight;
    var el = document.querySelector(".al-content:not([hidden]) .al-updates");
    if (!el) { board = null; return; }
    var b = el.getBoundingClientRect(), old = board;
    board = { x: b.left + window.scrollX, y: b.top + scroll, w: b.width, r: old ? old.r : parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 };
    if (old && Math.abs(old.w - board.w) > 0.5) resting.forEach(function (p) { p.u *= board.w / old.w; });
    var wide = Math.round((board.w + SIDE * 2) * DPR), high = Math.round((ABOVE + BELOW) * DPR);
    if (shelf.width !== wide || shelf.height !== high) {
      shelf.width = wide; shelf.height = high;
      shelf.style.width = board.w + SIDE * 2 + "px"; shelf.style.height = ABOVE + BELOW + "px";
    }
    shelf.style.left = board.x - SIDE + "px"; shelf.style.top = board.y - ABOVE + "px";
  }
  /* how far the rounded corner drops below the card's top edge at u */
  function corner(u) {
    var m = Math.min(u, board.w - u), r = board.r;
    return m < r ? r - Math.sqrt(Math.max(0, r * r - (r - m) * (r - m))) : 0;
  }

  var resting = [];                     // u = distance along the card, h = height above its edge

  /* ====================================================================
     Petals and leaves
     ==================================================================== */
  var air = [], due = [], nextLift = 12, sprites = [];

  /* A petal: a soft teardrop with a small notch at its tip, from a formula. */
  function petalSprite(colour) {
    var c = document.createElement("canvas"); c.width = c.height = 64;
    var g = c.getContext("2d");
    g.beginPath();
    for (var i = 0; i <= 80; i++) {
      var t = i / 80 * Math.PI * 2, notch = 1 - 0.2 * Math.exp(-Math.pow(Math.sin(t / 2) * 5, 2));
      var x = 32 + 27 * Math.cos(t) * notch, y = 32 + 19 * Math.sin(t) * (0.78 + 0.22 * Math.cos(t));
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.closePath();
    var s = g.createLinearGradient(5, 0, 59, 0);
    s.addColorStop(0, "#dc8ca3"); s.addColorStop(0.6, colour); s.addColorStop(1, colour);
    g.fillStyle = s; g.fill();
    return c;
  }
  function leafSprite(img, colour) {
    var c = document.createElement("canvas"); c.width = c.height = 64;
    var g = c.getContext("2d"), f = 60 / Math.max(img.width, img.height);
    g.drawImage(img, 32 - img.width * f / 2, 32 - img.height * f / 2, img.width * f, img.height * f);
    g.globalCompositeOperation = "source-in"; g.fillStyle = colour; g.fillRect(0, 0, 64, 64);
    g.globalCompositeOperation = "source-atop";      // light from the low sun on one side
    var s = g.createLinearGradient(0, 0, 64, 64);
    s.addColorStop(0, "rgba(255, 220, 150, .28)"); s.addColorStop(1, "rgba(40, 8, 10, .35)");
    g.fillStyle = s; g.fillRect(0, 0, 64, 64);
    return c;
  }
  /* Out of focus: the piece averaged over a disc, as a lens would do it. Drawn
     by hand because Safari has no blur on canvas. The result is twice as wide,
     to leave room for the blur. radius is in sprite pixels (the piece is 64). */
  function soften(c, radius) {
    var o = document.createElement("canvas"); o.width = o.height = 128;
    var g = o.getContext("2d"), taps = 30;
    g.globalCompositeOperation = "lighter"; g.globalAlpha = 1 / taps;
    for (var i = 0; i < taps; i++) {
      var a = i * 2.39996, d = radius * Math.sqrt((i + 0.5) / taps);
      g.drawImage(c, 32 + Math.cos(a) * d, 32 + Math.sin(a) * d);
    }
    return o;
  }
  /* one sprite per distance: [0] sharp, then kind.depths in order */
  function atDepths(c) { return [c].concat(kind.depths.map(function (d) { return soften(c, d.blur); })); }

  /* depth 0 is the nearest: sharp, moves with the page, and can land */
  function piece(depth) {
    var far = depth ? kind.depths[depth - 1] : null, size = far ? far.size : kind.near;
    return {
      x: rnd(-60, W + 20), y: -rnd(12, 40), z: depth, k: far ? far.k : 1, pace: far ? far.pace : 1,
      s: rnd(size[0], size[1]), v: rnd(kind.fall[0], kind.fall[1]) * (far ? far.pace : 1),
      a: far ? rnd(far.alpha[0], far.alpha[1]) : rnd(0.8, 1),
      vx: 0, vy: 0, c: Math.floor(rnd(0, kind.colours.length)), p: rnd(0, 6.28), f: rnd(0.8, 1.5),
      rot: rnd(0, 6.28), spin: rnd(-0.7, 0.7), flip: 1, free: 0, lands: !depth && Math.random() < kind.lands
    };
  }

  function supply(dt) {
    var mid = (kind.fall[0] + kind.fall[1]) / 2;
    for (var z = 0; z <= kind.depths.length; z++) {
      var far = z ? kind.depths[z - 1] : null;
      due[z] = (due[z] || 0) + dt * kind.many() * (far ? far.share * far.pace : 1) * mid / H;
      while (due[z] >= 1) {
        due[z]--;
        var p = piece(z);
        if (!z && season === "spring" && board) {
          var held = resting.length / kind.rest(board.w), drift = kind.breeze * (board.y - p.y) / p.v;
          /* bare: most near petals start upwind of the Notice Board. Full: they fall beside it. */
          if (held < 0.7 && Math.random() < 0.75) p.x = board.x + rnd(0, board.w) - drift;
          else if (held >= 1) p.x = (Math.random() < 0.5 ? rnd(-40, board.x - 10) : rnd(board.x + board.w + 10, W + 40)) - drift;
        }
        air.push(p);
      }
    }
  }

  /* Work out how high each resting piece sits on the ones beneath it. */
  function stack() {
    var CELL = 4, n = Math.ceil(board.w / CELL) + 1, tops = new Float32Array(n);
    for (var i = 0; i < resting.length; i++) {
      var p = resting[i], a = clamp(Math.floor((p.u - p.s * 0.7) / CELL), 0, n - 1), b = clamp(Math.ceil((p.u + p.s * 0.7) / CELL), 0, n - 1), sum = 0, j;
      for (j = a; j <= b; j++) sum += tops[j];
      p.to = sum / (b - a + 1);
      for (j = a; j <= b; j++) tops[j] = Math.max(tops[j], p.to + p.s * kind.thick);
    }
    return { at: function (u) { return tops[clamp(Math.round(u / CELL), 0, n - 1)]; } };
  }

  /* A piece comes to rest, tumbling to a lower spot close by if the pile is steep. */
  function settle(p, tops) {
    var u = p.x - board.x, here = tops.at(u), best = u;
    for (var d = 8; d <= 48; d += 8) {
      for (var side = -1; side <= 1; side += 2) {
        var t = u + d * side;
        if (t > 8 && t < board.w - 8 && tops.at(t) < here - d * 0.35) { here = tops.at(t); best = t; }
      }
    }
    var turn = Math.round(p.rot / Math.PI) * Math.PI;
    resting.push({ u: u, goal: clamp(best, 8, board.w - 8), h: board.y - p.y, to: here, s: p.s, c: p.c, a: p.a, rot: p.rot,
      lie: turn + rnd(-0.38, 0.38), flip: p.flip, flat: rnd(0.5, 0.75) });
  }

  /* Something lifts a resting piece. It comes down on the card again, unless it
     is leaving past the end; it never slips behind the glass. */
  function lift(i, vx, vy, leaving) {
    var r = resting.splice(i, 1)[0], p = piece(0);
    p.x = board.x + r.u; p.y = board.y + corner(r.u) - r.h - 2; p.s = r.s; p.c = r.c; p.a = r.a;
    p.rot = r.rot; p.flip = r.flip; p.vx = vx; p.vy = vy; p.free = 0.7; p.lands = !leaving;
    air.push(p);
  }

  /* Air dragged along by the cursor. */
  function stir(p, dt) {
    var dx = mouse.x - mouse.px, dy = mouse.y - mouse.py, d2 = dx * dx + dy * dy;
    if (!mouse.on || d2 < 0.25) return;
    var fast = Math.min(mouse.speed, 1800), reach = 50 + fast * 0.035, y = screenY(p);
    var t = clamp(((p.x - mouse.px) * dx + (y - mouse.py) * dy) / d2, 0, 1);
    var ox = p.x - (mouse.px + dx * t), oy = y - (mouse.py + dy * t), d = Math.sqrt(ox * ox + oy * oy);
    if (d > reach) return;
    var pull = (1 - d / reach) * (p.k < 1 ? 0.45 : 1), blend = Math.min(1, 14 * dt) * pull, len = Math.sqrt(d2);
    p.vx += (dx / len * fast * 0.24 * pull + ox * fast * 0.06 / (d + 1) * pull - p.vx) * blend;
    p.vy += (dy / len * fast * 0.24 * pull + oy * fast * 0.06 / (d + 1) * pull - p.vy) * blend;
  }

  function sweep() {
    var dx = mouse.x - mouse.px, dy = mouse.y - mouse.py, d2 = dx * dx + dy * dy;
    if (!mouse.on || d2 < 0.25) return;
    var force = Math.min(1, mouse.speed / 1600), reach = 14 + force * 16, len = Math.sqrt(d2);
    for (var i = resting.length - 1; i >= 0; i--) {
      var r = resting[i], x = board.x + r.u, y = board.y - r.h - scroll;
      var t = clamp(((x - mouse.px) * dx + (y - mouse.py) * dy) / d2, 0, 1);
      var ox = x - (mouse.px + dx * t), oy = y - (mouse.py + dy * t);
      if (ox * ox + oy * oy > reach * reach) continue;
      if (mouse.speed < 420) { r.goal = clamp(r.goal + dx * 0.6, 8, board.w - 8); continue; }
      lift(i, dx / len * rnd(40, 90 + force * 260), -rnd(30, 60 + force * 130));
    }
  }

  function fallStep(dt) {
    var wind = kind.breeze + Math.sin(time * 0.17) * kind.gust + Math.sin(time * 0.43 + 1) * kind.gust * 0.5;
    var tops = board ? stack() : null, i, p;
    supply(dt);
    for (i = air.length - 1; i >= 0; i--) {
      p = air[i];
      stir(p, dt);
      var ease = Math.max(0, 1 - 1.4 * dt); p.vx *= ease; p.vy *= ease; p.free -= dt;
      var swing = time * p.f + p.p, before = p.y, far = p.pace;
      p.x += (wind * far + Math.cos(swing) * kind.rock * far + p.vx) * dt;
      if (season === "autumn") {
        /* a leaf slows at the end of each swing and tilts into it */
        p.y += (p.v * (0.6 + 0.6 * Math.cos(swing) * Math.cos(swing)) + p.vy) * dt;
        p.rot += (p.spin * 0.4 + Math.cos(swing) * 0.9 + p.vx * 0.01) * dt;
        p.flip = 0.72 + 0.28 * Math.cos(swing * 0.6 + p.p);
      } else {
        p.y += (p.v + Math.sin(swing * 1.3) * 6 + p.vy) * dt;
        p.rot += (p.spin + p.vx * 0.012) * dt;
        p.flip = 0.25 + 0.75 * Math.abs(Math.cos(swing * 0.8));
      }
      if (p.x > W + 60) p.x = -50; else if (p.x < -70) p.x = W + 50;
      if (board && p.lands && p.free <= 0) {
        var u = p.x - board.x;
        if (u > 6 && u < board.w - 6) {
          var top = board.y + corner(u) - tops.at(u);
          if (before <= top + 3 && p.y >= top - 1) {
            if (tops.at(u) < kind.tallest) { settle(p, tops); air.splice(i, 1); continue; }
            p.lands = false;            // full here: it slips behind the card
          }
        }
      }
      if (p.y > H + Math.max(0, pageH - H) * p.k + 20) air.splice(i, 1);
    }
    if (!board) return;

    sweep();
    /* Now and then the breeze moves one along the card. Only when there are far
       too many does one leave, and then over whichever end it is close to. */
    nextLift -= dt;
    if (resting.length && nextLift <= 0) {
      nextLift = rnd(kind.lift[0], kind.lift[1]);
      if (resting.length > kind.rest(board.w) * 1.2) {
        nextLift = 1.5;
        var out = 0, nearest = Infinity;
        resting.forEach(function (r, n) { var d = Math.min(r.u, board.w - r.u); if (d < nearest) { nearest = d; out = n; } });
        lift(out, (resting[out].u < board.w / 2 ? -1 : 1) * (70 + nearest * 2.2), -rnd(20, 40), true);
      } else lift(resting.length - 1, rnd(14, 46), -rnd(16, 38));      // the newest, so it lies on top
    }
    stack();
    var q = Math.min(1, 5 * dt);
    resting.forEach(function (r) {
      r.u += (r.goal - r.u) * q; r.h += (r.to - r.h) * q;
      r.rot += (r.lie - r.rot) * q; r.flip += (r.flat - r.flip) * q;
    });
  }

  function put(g, img, x, y, s, rot, flip, a) {
    g.save();
    g.translate(x, y); g.rotate(rot); g.scale(1, flip); g.globalAlpha = a;
    g.drawImage(img, -s, -s, s * 2, s * 2);
    g.restore();
  }

  function drawFall() {
    for (var z = kind.depths.length; z >= 0; z--) {       // furthest first
      for (var i = 0; i < air.length; i++) {
        var p = air[i], y = screenY(p);
        if (p.z !== z || y < -24 || y > H + 24) continue;
        put(ctx, sprites[p.c][z], p.x, y, z ? p.s * 2 : p.s, p.rot, z > 1 ? Math.max(p.flip, 0.6) : p.flip, p.a);
      }
    }
    if (board) resting.forEach(function (r) {
      put(sctx, sprites[r.c][0], SIDE + r.u, ABOVE + corner(r.u) - r.h - r.s * 0.3, r.s, r.rot, r.flip, r.a);
    });
  }

  function fallStill() {
    if (!board || resting.length) return;
    for (var n = Math.round(kind.rest(board.w) * 0.8); n > 0; n--) {
      var p = piece(0); p.x = board.x + rnd(16, board.w - 16); p.y = board.y;
      settle(p, stack());
    }
    stack();
    resting.forEach(function (r) { r.u = r.goal; r.h = r.to; r.rot = r.lie; r.flip = r.flat; });
  }

  /* ====================================================================
     Fireflies
     ==================================================================== */
  var flies = [], nextVisit = 3, glow = null;

  function makeGlow() {
    glow = document.createElement("canvas"); glow.width = glow.height = 128;
    var g = glow.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(255, 255, 214, 1)"); r.addColorStop(0.05, "rgba(250, 250, 170, .95)");
    r.addColorStop(0.12, "rgba(228, 236, 120, .42)"); r.addColorStop(0.35, "rgba(206, 220, 96, .13)"); r.addColorStop(1, "rgba(200, 210, 90, 0)");
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  }

  function hatch() {
    var want = Math.round(clamp(W * pageH / 62000, 14, 52));
    while (flies.length < want) {
      flies.push({ x: rnd(10, W - 10), y: rnd(40, pageH - 40), k: 1, vx: 0, vy: 0, dir: rnd(0, 6.28), pace: rnd(13, 26),
        s: rnd(0.75, 1.15), p: rnd(0, 1), every: rnd(3.2, 6.5), wake: rnd(0, 7), on: 0, light: 0, state: "wander", tired: rnd(0, 6), t: 0 });
    }
    if (flies.length > want + 6) flies.length = want;
  }

  /* quick to light, slow to fade, then dark for a while */
  function blink(p) { return p < 0.12 ? p / 0.12 : p < 0.62 ? Math.pow(1 - (p - 0.12) / 0.5, 1.6) : 0; }

  /* Every few seconds one of the nearer fireflies picks a spot on the Notice Board. */
  function visit(dt) {
    nextVisit -= dt;
    if (nextVisit > 0) return;
    nextVisit = rnd(2.5, 6.5);
    var busy = flies.filter(function (f) { return f.state !== "wander"; });
    if (busy.length >= (board.w < 500 ? 3 : 5)) return;
    var u = 0, tries = 12, clear = false;
    while (!clear && tries--) {
      u = rnd(22, board.w - 22);
      clear = busy.every(function (f) { return Math.abs(f.u - u) > 44; });
    }
    if (!clear) return;
    var best = null, near = 700;
    flies.forEach(function (f) {
      if (f.state !== "wander" || f.tired > 0 || f.wake > 0) return;
      var d = Math.hypot(f.x - board.x - u, f.y - board.y + 40);
      if (f.y > board.y) d += 160;      // those above the card come first
      if (d < near) { near = d; best = f; }
    });
    if (best) { best.state = "approach"; best.u = u; best.t = 0; }
  }

  function takeOff(f, away) {
    f.state = "wander"; f.tired = rnd(12, 24);
    f.vx = (away || (Math.random() < 0.5 ? -1 : 1)) * rnd(16, 46); f.vy = -rnd(46, 78);
    f.dir = Math.atan2(f.vy, f.vx); f.p = 0;
  }

  function flyStep(dt) {
    hatch();
    if (board) visit(dt);
    flies.forEach(function (f) {
      if (f.wake > 0) { f.wake -= dt; return; }
      f.on = Math.min(1, f.on + dt / 1.5); f.tired -= dt; f.t += dt;
      f.p += dt / f.every; if (f.p >= 1) f.p -= 1;
      var mx = mouse.x - f.x, my = mouse.y + scroll - f.y, md = Math.hypot(mx, my) || 1;

      if (f.state !== "wander" && !board) f.state = "wander";

      if (f.state === "rest") {
        /* sits glowing slowly, sometimes walking a few steps along the edge */
        if (Math.abs(f.walk - f.u) > 0.4) f.u += (f.walk > f.u ? 1 : -1) * 5 * dt;
        else if (Math.random() < dt * 0.12) f.walk = clamp(f.u + rnd(-16, 16), 18, board.w - 18);
        f.x = board.x + f.u; f.y = board.y + corner(f.u) - 2;
        f.light += (0.42 + 0.5 * (0.5 + 0.5 * Math.sin(f.t * 1.5)) - f.light) * Math.min(1, 4 * dt);
        f.stay -= dt;
        if (mouse.on && md < 70 && mouse.speed > 90) takeOff(f, mx > 0 ? -1 : 1);
        else if (f.stay <= 0) takeOff(f);
        return;
      }

      var ax, ay, quick;
      if (f.state === "approach") {
        /* comes in from above, slowing down, with a wobble that dies away */
        var tx = board.x + f.u, ty = board.y + corner(f.u) - 2, across = Math.abs(tx - f.x);
        var gx = tx - f.x, gy = ty - clamp(across * 0.7 - 6, 0, 46) - f.y, d = Math.hypot(tx - f.x, ty - f.y);
        var g = Math.hypot(gx, gy) || 1, pace = clamp(d * 0.9, 9, 62), sway = Math.sin(f.t * 3.1 + f.s * 9) * Math.min(16, d * 0.25);
        ax = gx / g * pace - gy / g * sway; ay = gy / g * pace + gx / g * sway; quick = 3.2;
        if (d < 2.5) { f.state = "rest"; f.stay = rnd(6, 17); f.walk = f.u; f.t = 0; f.vx = f.vy = 0; return; }
        if (f.t > 25) { f.state = "wander"; f.tired = 5; }
      } else {
        f.dir += (Math.sin(time * 0.6 + f.s * 40) * 0.9 + rnd(-3, 3)) * dt;
        ax = Math.cos(f.dir) * f.pace; ay = Math.sin(f.dir) * f.pace * 0.7 + Math.sin(time * 1.7 + f.s * 30) * 5;
        /* curious about the cursor, but they keep a little distance */
        if (mouse.on && md < 260) { var c = md > 46 ? (1 - md / 260) * 34 : -30; ax += mx / md * c; ay += my / md * c; }
        if (f.x < 16) f.dir = 0; else if (f.x > W - 16) f.dir = Math.PI;
        if (f.y < 24) f.dir = Math.PI / 2; else if (f.y > pageH - 24) f.dir = -Math.PI / 2;
        quick = 1.3;
      }
      f.vx += (ax - f.vx) * Math.min(1, quick * dt); f.vy += (ay - f.vy) * Math.min(1, quick * dt);
      f.x = clamp(f.x + f.vx * dt, 4, W - 4); f.y = clamp(f.y + f.vy * dt, 4, pageH - 4);
      var lit = f.state === "approach" ? 0.35 + 0.65 * blink(f.p) : 0.07 + 0.93 * blink(f.p);
      f.light += (lit - f.light) * Math.min(1, 9 * dt);
    });
  }

  function drawFlies() {
    ctx.globalCompositeOperation = sctx.globalCompositeOperation = "lighter";
    flies.forEach(function (f) {
      var rest = f.state === "rest" && board, g = rest ? sctx : ctx, r = 30 * f.s * (0.75 + 0.25 * f.light);
      var x = rest ? SIDE + f.u : f.x, y = rest ? ABOVE + corner(f.u) - 2 : screenY(f);
      if (!rest && (y < -40 || y > H + 40)) return;
      g.globalAlpha = f.on * f.light;
      g.drawImage(glow, x - r, y - r, r * 2, r * 2);
    });
    ctx.globalAlpha = sctx.globalAlpha = 1;
    ctx.globalCompositeOperation = sctx.globalCompositeOperation = "source-over";
  }

  function flyStill() {
    hatch();
    flies.forEach(function (f, i) {
      f.on = 1; f.wake = 0; f.light = 0.35 + (i % 4) * 0.15;
      if (board && i < 4) { f.state = "rest"; f.u = board.w * (0.14 + i * 0.23); }
    });
  }

  /* ====================================================================
     Running it
     ==================================================================== */
  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0); sctx.clearRect(0, 0, shelf.width, shelf.height);
    if (kind) drawFall(); else drawFlies();
  }

  function frame(now) {
    var dt = clamp((now - last) / 1000, 0.001, 0.04); last = now; time += dt;
    measure();
    var moved = Math.hypot(mouse.x - mouse.px, mouse.y - mouse.py);
    mouse.speed = moved > 0 ? moved / dt : mouse.speed * 0.8;
    if (kind) fallStep(dt); else flyStep(dt);
    mouse.px = mouse.x; mouse.py = mouse.y;
    draw();
    requestAnimationFrame(frame);
  }

  /* Reduced motion: the same scene, standing still. */
  function stillFrame() { measure(); if (kind) fallStill(); else flyStill(); draw(); }

  function run() {
    resize();
    window.addEventListener("resize", function () { resize(); if (still) stillFrame(); });
    if (still) { window.addEventListener("scroll", function () { measure(); draw(); }, { passive: true }); stillFrame(); return; }
    window.addEventListener("pointermove", function (e) {
      if (!mouse.on) { mouse.px = e.clientX; mouse.py = e.clientY; mouse.on = true; }
      mouse.x = e.clientX; mouse.y = e.clientY;
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", function () { mouse.on = false; });
    last = performance.now();
    requestAnimationFrame(frame);
  }

  function start() {
    if (season === "summer") { makeGlow(); run(); return; }
    if (season === "spring") {
      sprites = kind.colours.map(function (c) { return atDepths(petalSprite(c)); });
      run(); return;
    }
    var img = new Image();              // the leaf: Font Awesome Free, CC BY 4.0
    img.onload = function () {
      sprites = kind.colours.map(function (c) { return atDepths(leafSprite(img, c)); });
      run();
    };
    img.src = "/assets/icons/leaf.svg";
  }

  if (season !== "summer" && !kind) return;
  if (document.body.classList.contains("al-loaded")) start();
  else document.addEventListener("al:loaded", start, { once: true });
})();
