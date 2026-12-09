/* ============================================================
   Shinobi Clash — fx.js
   All drawing: the procedural ninja figure (pose driven by a few
   fighter fields), jutsu visual "families", particles, the stage,
   and screen shake. Nothing here knows about game rules.
   ============================================================ */
(function (NJ) {
  "use strict";

  var FX = (NJ.FX = {});
  var TAU = Math.PI * 2;

  /* ---------------- small math/util ---------------- */
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function rr(a, b) {
    return a + Math.random() * (b - a);
  }
  function smooth(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  }
  FX.lerp = lerp;
  FX.clamp = clamp;
  FX.rr = rr;

  function hx(h) {
    h = h.replace("#", "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function toHex(r, g, b) {
    return "#" + [r, g, b].map(function (v) { return ("0" + Math.round(clamp(v, 0, 255)).toString(16)).slice(-2); }).join("");
  }
  function mix(a, b, t) {
    var A = hx(a), B = hx(b);
    return toHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
  }
  function shade(c, amt) {
    // amt>0 lighten, <0 darken
    return amt >= 0 ? mix(c, "#ffffff", amt) : mix(c, "#000000", -amt);
  }
  FX.mix = mix;
  FX.shade = shade;

  function rgba(c, a) {
    var v = hx(c);
    return "rgba(" + v[0] + "," + v[1] + "," + v[2] + "," + a + ")";
  }
  FX.rgba = rgba;

  /* ---------------- drawing primitives ---------------- */
  function capsule(ctx, x1, y1, x2, y2, w1, w2, color, outline) {
    var dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 0.0001;
    var nx = -dy / len, ny = dx / len;
    ctx.beginPath();
    ctx.moveTo(x1 + nx * w1, y1 + ny * w1);
    ctx.lineTo(x2 + nx * w2, y2 + ny * w2);
    ctx.arc(x2, y2, w2, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
    ctx.lineTo(x1 - nx * w1, y1 - ny * w1);
    ctx.arc(x1, y1, w1, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
    ctx.closePath();
    if (outline) { ctx.lineWidth = 2.4; ctx.strokeStyle = outline; ctx.stroke(); }
    ctx.fillStyle = color;
    ctx.fill();
  }
  function circle(ctx, x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function glow(ctx, x, y, r, color, a) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(color, a));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  FX.glow = glow;

  // 2-segment limb; returns {ex,ey,hx,hy} elbow + hand points.
  function limb(ctx, x, y, a1, l1, a2, l2, w0, w1, w2, color) {
    var ex = x + Math.cos(a1) * l1, ey = y + Math.sin(a1) * l1;
    var hX = ex + Math.cos(a1 + a2) * l2, hY = ey + Math.sin(a1 + a2) * l2;
    capsule(ctx, x, y, ex, ey, w0, w1, color);
    capsule(ctx, ex, ey, hX, hY, w1, w2, color);
    return { ex: ex, ey: ey, hx: hX, hy: hY };
  }
  // One continuous 2-segment limb (shoulder->elbow->hand) as a single outlined
  // shape, so there is no ugly "button" circle at the joint.
  function drawLimb(ctx, sx, sy, ex, ey, hx, hy, wS, wE, wH, fill, outline) {
    function nrm(ax, ay, bx, by) { var dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; }
    var n1 = nrm(sx, sy, ex, ey), n2 = nrm(ex, ey, hx, hy);
    ctx.beginPath();
    ctx.moveTo(sx + n1[0] * wS, sy + n1[1] * wS);
    ctx.lineTo(ex + n1[0] * wE, ey + n1[1] * wE);
    ctx.lineTo(ex + n2[0] * wE, ey + n2[1] * wE);
    ctx.lineTo(hx + n2[0] * wH, hy + n2[1] * wH);
    ctx.arc(hx, hy, wH, Math.atan2(n2[1], n2[0]), Math.atan2(-n2[1], -n2[0]), false);
    ctx.lineTo(ex - n2[0] * wE, ey - n2[1] * wE);
    ctx.lineTo(ex - n1[0] * wE, ey - n1[1] * wE);
    ctx.lineTo(sx - n1[0] * wS, sy - n1[1] * wS);
    ctx.arc(sx, sy, wS, Math.atan2(-n1[1], -n1[0]), Math.atan2(n1[1], n1[0]), false);
    ctx.closePath();
    if (outline) { ctx.lineWidth = 2.6; ctx.strokeStyle = outline; ctx.stroke(); }
    ctx.fillStyle = fill; ctx.fill();
  }
  // Arm: sleeve limb + a small outlined fist.
  function drawArm(ctx, x, y, a1, l1, a2, l2, sleeve, skin) {
    var ex = x + Math.cos(a1) * l1, ey = y + Math.sin(a1) * l1;
    var hX = ex + Math.cos(a1 + a2) * l2, hY = ey + Math.sin(a1 + a2) * l2;
    drawLimb(ctx, x, y, ex, ey, hX, hY, 9, 7.5, 5.5, sleeve, shade(sleeve, -0.42));
    ctx.beginPath(); ctx.arc(hX, hY, 6, 0, TAU);
    ctx.lineWidth = 2.2; ctx.strokeStyle = shade(skin, -0.4); ctx.stroke();
    ctx.fillStyle = skin; ctx.fill();
    return { ex: ex, ey: ey, hx: hX, hy: hY };
  }
  // Leg: pants limb + an outlined boot.
  function drawLeg(ctx, x, y, a1, l1, a2, l2, pants, shoe, facing) {
    var kx = x + Math.cos(a1) * l1, ky = y + Math.sin(a1) * l1;
    var ax = kx + Math.cos(a1 + a2) * l2, ay = ky + Math.sin(a1 + a2) * l2;
    drawLimb(ctx, x, y, kx, ky, ax, ay, 10.5, 9, 6.5, pants, shade(pants, -0.42));
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ax + facing * 6, ay + 3, 14, 7, 0, 0, TAU);
    ctx.lineWidth = 2.2; ctx.strokeStyle = shade(shoe, -0.3); ctx.stroke();
    ctx.fillStyle = shoe; ctx.fill();
    ctx.restore();
    return { ax: ax, ay: ay };
  }

  /* =====================================================================
     NINJA FIGURE
     Local space: origin at feet, +x = forward (we flip by facing outside).
     y grows downward; the body is drawn at negative y.
     ===================================================================== */
  var P = {
    // Taller, leaner "cool anime" build: smaller head, longer torso + limbs.
    hip: -108, shoulder: -178, neck: -186, headY: -208, headR: 21,
    legUpper: 54, legLower: 54, armUpper: 46, armLower: 42,
  };

  // Resolve a pose (joint angles, offsets) from fighter fields.
  function resolvePose(f) {
    var p = {
      bob: 0, lean: 0, hipDrop: 0, squash: 1,
      // arms: shoulder angle + elbow bend (front = weapon/strike arm)
      fa: 1.2, fe: 0.6, ba: 1.8, be: -0.5,
      // legs
      flA: 1.62, flB: 0.0, blA: 1.52, blB: 0.0,
      stance: 16, handGlow: 0, open: false,
    };
    var t = f.animT || 0;
    // ---- locomotion ----
    if (!f.onGround) {
      var rising = f.vy < 0;
      p.flA = rising ? 2.0 : 1.3; p.flB = 0.5;
      p.blA = rising ? 1.1 : 1.0; p.blB = 0.5;
      p.fa = 1.1; p.fe = 0.7; p.ba = 2.1; p.be = 0.6;
      p.lean = rising ? 0.12 : -0.08;
      p.stance = 10;
    } else if (f.crouching || f.blocking) {
      p.hipDrop = 26; p.squash = 0.92; p.stance = 26;
      p.flA = 1.95; p.flB = 0.7; p.blA = 1.2; p.blB = 0.7;
      if (f.blocking) {
        // forearms crossed up front as a guard
        p.fa = 0.55; p.fe = 1.2; p.ba = 0.75; p.be = 1.3; p.lean = 0.05;
      } else {
        p.fa = 1.5; p.fe = 0.9; p.ba = 1.6; p.be = 0.9;
      }
    } else if (f.moving) {
      var ph = f.walkPhase || 0;
      var s = Math.sin(ph), c = Math.cos(ph);
      p.flA = 1.62 + s * 0.5; p.flB = Math.max(0, c) * 0.5 + 0.1;
      p.blA = 1.62 - s * 0.5; p.blB = Math.max(0, -c) * 0.5 + 0.1;
      p.fa = 1.3 - s * 0.45; p.fe = 0.5; p.ba = 1.8 + s * 0.45; p.be = -0.4;
      p.bob = Math.abs(s) * 3; p.lean = 0.12;
    } else {
      // idle breathing
      var b = Math.sin((f.idleT || 0) * 2.2);
      p.bob = b * 2.2;
      p.fa = 1.18 + b * 0.05; p.fe = 0.62;
      p.ba = 1.8 - b * 0.05; p.be = -0.5;
      p.lean = 0.04;
    }

    // ---- hit / ko override ----
    if (f.ko) {
      p.lean = -0.9; p.hipDrop = 40; p.bob = 0;
      p.fa = 2.4; p.ba = 2.6; p.flA = 2.3; p.blA = 2.4; p.fe = 0.2; p.be = 0.2;
      return p;
    }
    if (f.hitT > 0) {
      var hk = clamp(f.hitT / 0.3, 0, 1);
      p.lean = -0.35 * hk; p.bob = -4 * hk;
      p.fa = 1.1; p.ba = 1.1; p.fe = 0.9; p.be = 0.9;
    }

    // ---- action poses (override arms / lean) ----
    if (f.pose) {
      var k = f.poseT; // 0..1
      var strike = smooth(clamp((k - 0.18) / 0.3, 0, 1)); // windup -> hit
      var rec = smooth(clamp((k - 0.5) / 0.5, 0, 1));
      switch (f.pose) {
        case "stance":
          // clean fighting stance (both fists up) — used for portraits
          p.fa = 0.95; p.fe = 1.1;
          p.ba = 1.2; p.be = 0.95;
          p.lean = 0.06; p.stance = 24;
          break;
        case "cast":
          // hands meet in a seal, then push out
          p.fa = lerp(-0.35, 0.05, strike); p.fe = lerp(1.1, 0.3, strike);
          p.ba = lerp(-0.1, 0.25, strike); p.be = lerp(1.2, 0.4, strike);
          p.lean = lerp(-0.05, 0.14, strike); p.handGlow = Math.sin(k * Math.PI);
          p.stance = 22;
          break;
        case "punch":
          p.fa = lerp(1.9, -0.02, strike); p.fe = lerp(1.1, 0.02, strike);
          p.ba = 1.95; p.be = -0.55; // back fist chambered at the hip
          p.lean = lerp(0.02, 0.26, strike) * (1 - rec * 0.7);
          p.stance = 24;
          break;
        case "dash":
          p.fa = lerp(1.2, 0.02, strike); p.fe = lerp(0.8, 0.05, strike);
          p.ba = 2.5; p.be = 0.5;
          p.lean = 0.4; p.flA = 1.1; p.blA = 2.2; p.flB = 0.3; p.blB = 0.4;
          p.handGlow = 1; p.stance = 40;
          break;
        case "slash":
          var sw = smooth(clamp((k - 0.12) / 0.33, 0, 1));
          p.fa = lerp(-0.9, 1.1, sw); p.fe = lerp(0.3, 0.1, sw);
          p.ba = 1.8; p.be = 0.6;
          p.lean = lerp(-0.1, 0.3, sw) * (1 - rec * 0.6);
          p.open = true; p.stance = 26;
          break;
        case "uppercut":
          p.fa = lerp(1.9, -1.3, strike); p.fe = lerp(1.0, 0.2, strike);
          p.ba = 1.5; p.lean = -0.1 - 0.2 * strike;
          p.bob = -18 * strike; p.stance = 22;
          break;
        case "smash":
          var up = smooth(clamp(k / 0.38, 0, 1));
          var down = smooth(clamp((k - 0.38) / 0.3, 0, 1));
          var raise = up * (1 - down);
          p.fa = lerp(1.8, -1.45, raise); p.fa = lerp(p.fa, 1.3, down);
          p.ba = lerp(1.5, -1.4, raise); p.ba = lerp(p.ba, 1.1, down);
          p.fe = 0.3; p.be = 0.3;
          p.bob = -16 * raise + 10 * down; p.hipDrop = 18 * down;
          p.lean = 0.1 * down; p.stance = 30;
          break;
        case "push":
          p.fa = lerp(0.4, 0.0, strike); p.fe = lerp(1.4, 0.1, strike);
          p.ba = lerp(0.5, 0.05, strike); p.be = lerp(1.4, 0.12, strike);
          p.lean = lerp(0.1, -0.12, strike); p.open = true; p.stance = 30;
          p.handGlow = strike;
          break;
        case "pull":
          p.fa = lerp(0.1, 0.9, strike); p.fe = lerp(0.2, 1.0, strike);
          p.ba = 1.6; p.lean = lerp(0.05, -0.1, strike); p.open = true;
          break;
      }
    }
    return p;
  }

  // Hair styles — drawn at head centre (hx,hy) in local space, forward = +x.
  function drawHair(ctx, hxp, hyp, R, style, color) {
    var dk = shade(color, -0.25);
    ctx.fillStyle = color;
    function spike(x, y, ang, len, w) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, -w); ctx.lineTo(len, 0); ctx.lineTo(0, w);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    switch (style) {
      case "spiky":
        circle(ctx, hxp, hyp - 2, R + 3, color);
        for (var i = 0; i < 9; i++) {
          var a = -Math.PI + (i / 8) * Math.PI;
          spike(hxp + Math.cos(a) * R * 0.8, hyp + Math.sin(a) * R * 0.8 - 3, a + rr(-0.1, 0.1), R * (0.9 + rr(0, 0.5)), 6);
        }
        break;
      case "spikyLong":
        circle(ctx, hxp, hyp, R + 3, color);
        for (var j = 0; j < 7; j++) {
          var aa = -Math.PI + (j / 6) * Math.PI;
          spike(hxp + Math.cos(aa) * R * 0.8, hyp + Math.sin(aa) * R * 0.8, aa, R * 1.1, 7);
        }
        // long back flares
        spike(hxp - R * 0.7, hyp + 4, 2.7, R * 2.4, 9);
        spike(hxp - R * 0.6, hyp + 10, 2.9, R * 2.0, 8);
        break;
      case "ducktail":
        circle(ctx, hxp, hyp - 2, R + 3, color);
        // back fan
        ctx.beginPath();
        ctx.moveTo(hxp - R * 0.5, hyp - R);
        ctx.lineTo(hxp - R * 2.1, hyp - R * 1.3);
        ctx.lineTo(hxp - R * 1.4, hyp + R * 0.1);
        ctx.lineTo(hxp - R * 2.0, hyp + R * 0.2);
        ctx.lineTo(hxp - R * 0.3, hyp + R * 0.5);
        ctx.closePath(); ctx.fill();
        // front bangs
        spike(hxp + R * 0.6, hyp - R * 0.3, -0.3, R * 0.9, 6);
        spike(hxp + R * 0.3, hyp - R * 0.6, -0.8, R * 0.9, 6);
        break;
      case "silver_up":
        circle(ctx, hxp, hyp - 2, R + 2, color);
        for (var s = 0; s < 6; s++) {
          var sa = -2.4 + s * 0.42;
          spike(hxp + Math.cos(sa) * R * 0.7, hyp + Math.sin(sa) * R * 0.7 - 4, sa - 0.2, R * 1.2, 6);
        }
        // leans to one side
        spike(hxp + R * 0.4, hyp - R * 0.8, -1.0, R * 1.3, 7);
        break;
      case "long":
        // long straight mane
        ctx.beginPath();
        ctx.moveTo(hxp - R, hyp - R);
        ctx.quadraticCurveTo(hxp - R * 2.6, hyp + R * 2, hxp - R * 1.3, hyp + R * 5.5);
        ctx.lineTo(hxp + R * 1.1, hyp + R * 5.5);
        ctx.quadraticCurveTo(hxp + R * 2.1, hyp + R * 1.2, hxp + R, hyp - R);
        ctx.closePath(); ctx.fill();
        circle(ctx, hxp, hyp - 2, R + 3, color);
        spike(hxp + R * 0.4, hyp - R * 0.2, -0.2, R * 1.1, 7);
        break;
      case "ponytail":
        circle(ctx, hxp, hyp - 2, R + 2, color);
        ctx.beginPath();
        ctx.moveTo(hxp - R * 0.6, hyp - R * 0.4);
        ctx.quadraticCurveTo(hxp - R * 2.4, hyp + R * 1.5, hxp - R * 1.0, hyp + R * 4.6);
        ctx.quadraticCurveTo(hxp - R * 0.2, hyp + R * 2, hxp - R * 0.1, hyp - R * 0.2);
        ctx.closePath(); ctx.fill();
        spike(hxp + R * 0.5, hyp - R * 0.3, -0.3, R * 0.8, 5);
        break;
      case "bob":
        ctx.beginPath();
        ctx.arc(hxp, hyp - 2, R + 4, Math.PI * 0.9, Math.PI * 2.1, false);
        ctx.lineTo(hxp + R * 1.1, hyp + R * 1.4);
        ctx.lineTo(hxp - R * 1.1, hyp + R * 1.4);
        ctx.closePath(); ctx.fill();
        break;
      case "bowl":
        ctx.beginPath();
        ctx.arc(hxp, hyp - 1, R + 3, Math.PI, TAU, false);
        ctx.lineTo(hxp + R + 3, hyp + 3);
        ctx.lineTo(hxp - R - 3, hyp + 3);
        ctx.closePath(); ctx.fill();
        break;
      case "short":
        ctx.beginPath();
        ctx.arc(hxp, hyp - 2, R + 2, Math.PI * 0.95, TAU + 0.15, false);
        ctx.closePath(); ctx.fill();
        for (var q = 0; q < 5; q++) {
          var qa = -2.5 + q * 0.5;
          spike(hxp + Math.cos(qa) * R * 0.8, hyp + Math.sin(qa) * R * 0.8 - 2, qa, R * 0.5, 5);
        }
        break;
      default:
        circle(ctx, hxp, hyp - 2, R + 2, color);
    }
    void dk;
  }

  // Big, clean anime eyes: tall white, large iris, pupil, two highlights and a
  // lash line, plus eyebrows and a small mouth.
  function drawEyes(ctx, hxp, hyp, R, type, flash, skin, masked) {
    var le = hxp - R * 0.26, re = hxp + R * 0.4; // slight forward bias
    var ey = hyp - R * 0.04, EW = R * 0.3, EH = R * 0.38;

    if (type === "shades") {
      ctx.fillStyle = "#15171d"; ctx.strokeStyle = "#2a2d36"; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(le - EW * 1.5, ey - EH); ctx.lineTo(re + EW * 1.5, ey - EH);
      ctx.lineTo(re + EW * 1.2, ey + EH); ctx.lineTo(le - EW * 1.2, ey + EH);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fillRect(le - EW, ey - EH * 0.6, EW * 1.3, EH * 0.5);
      return;
    }

    function eye(x, iris, pupil, ring) {
      ctx.save();
      ctx.beginPath(); ctx.ellipse(x, ey, EW, EH, 0, 0, TAU);
      ctx.fillStyle = "#fff"; ctx.fill();
      ctx.save();
      ctx.beginPath(); ctx.ellipse(x, ey, EW, EH, 0, 0, TAU); ctx.clip();
      if (ring) {
        for (var i = 4; i >= 1; i--) circle(ctx, x, ey + EH * 0.06, EW * (i / 4) * 1.18, i % 2 ? iris : shade(iris, 0.28));
        circle(ctx, x, ey + EH * 0.06, EW * 0.26, "#120a1e");
      } else {
        circle(ctx, x, ey + EH * 0.14, EW * 0.98, shade(iris, -0.14));
        circle(ctx, x, ey + EH * 0.14, EW * 0.8, iris);
        circle(ctx, x, ey + EH * 0.2, EW * 0.42, pupil);
      }
      circle(ctx, x - EW * 0.3, ey - EH * 0.34, EW * 0.34, "#ffffff");
      circle(ctx, x + EW * 0.28, ey + EH * 0.26, EW * 0.16, "rgba(255,255,255,0.85)");
      ctx.restore();
      ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.strokeStyle = "#241c26";
      ctx.beginPath(); ctx.ellipse(x, ey, EW, EH, 0, Math.PI * 1.06, Math.PI * 1.94); ctx.stroke();
      ctx.restore();
    }

    var iris = "#39506e", pupil = "#0b0e14", ring = false;
    if (type === "sharingan" || type === "mangekyo") { iris = "#d4342a"; pupil = "#160404"; }
    else if (type === "rinnegan") { iris = "#9a7fd6"; pupil = "#2a1a4a"; ring = true; }
    else if (type === "byakugan") { iris = "#dfe6ee"; pupil = "#c2ccd8"; }
    else if (type === "sage") { iris = "#e8a01a"; pupil = "#241400"; }
    else if (type === "panda") { iris = "#3f7482"; pupil = "#0f1f24"; }
    else if (type === "gate") { iris = "#ffffff"; pupil = "#eaf4ff"; }

    if (type === "rinnesharingan") {
      eye(le, "#9a7fd6", "#2a1a4a", true);
      eye(re, "#d4342a", "#160404");
    } else if (type === "panda") {
      ctx.fillStyle = "rgba(70,52,60,0.42)";
      [le, re].forEach(function (x) { ctx.beginPath(); ctx.ellipse(x, ey + EH * 0.75, EW * 1.1, EH * 0.55, 0, 0, TAU); ctx.fill(); });
      eye(le, iris, pupil); eye(re, iris, pupil);
    } else {
      eye(le, iris, pupil, ring); eye(re, iris, pupil, ring);
    }

    if (type === "sharingan" || type === "mangekyo" || type === "rinnesharingan") {
      var reds = type === "rinnesharingan" ? [re] : [le, re];
      reds.forEach(function (x) {
        for (var j = 0; j < 3; j++) { var a = j * (TAU / 3) + 0.5; circle(ctx, x + Math.cos(a) * EW * 0.5, ey + EH * 0.14 + Math.sin(a) * EW * 0.5, EW * 0.17, "#160404"); }
      });
    }
    if (type === "sage") {
      ctx.strokeStyle = "#d9731a"; ctx.lineWidth = 3; ctx.lineCap = "round";
      [le, re].forEach(function (x) { ctx.beginPath(); ctx.ellipse(x, ey, EW * 1.28, EH * 1.1, 0, Math.PI * 0.08, Math.PI * 0.92); ctx.stroke(); });
    }
    if (type === "gate") { [le, re].forEach(function (x) { glow(ctx, x, ey, EW * 1.9, "#ffffff", 0.8); }); }

    // eyebrows
    ctx.strokeStyle = "#3a2c28"; ctx.lineWidth = 3; ctx.lineCap = "round";
    [le, re].forEach(function (x) {
      ctx.beginPath();
      ctx.moveTo(x - EW * 0.75, ey - EH * 1.28);
      ctx.quadraticCurveTo(x, ey - EH * 1.52, x + EW * 0.75, ey - EH * 1.16);
      ctx.stroke();
    });

    // mouth (skip when a mask covers it)
    if (!masked) {
      var mx = (le + re) / 2, my = hyp + R * 0.5;
      ctx.strokeStyle = shade(skin || "#e0a07a", -0.42); ctx.lineWidth = 2.4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(mx - R * 0.13, my); ctx.quadraticCurveTo(mx, my + R * 0.09, mx + R * 0.13, my); ctx.stroke();
    }

    if (flash > 0) {
      ctx.globalAlpha = flash * 0.5;
      [le, re].forEach(function (x) { circle(ctx, x, ey, EW, "#fff"); });
      ctx.globalAlpha = 1;
    }
  }

  // Main figure. alpha<1 for ghosts/afterimages.
  FX.drawNinja = function (ctx, f, alpha) {
    var L = f.look;
    var p = resolvePose(f);
    var fl = f.flash || 0;
    function C(c) { return fl > 0 ? mix(c, "#ffffff", fl) : c; }

    var k = (NJ.CFG && NJ.CFG.FScale) || 1;
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.translate(f.x, f.y);
    ctx.scale(f.facing * k, k);

    // ground shadow
    ctx.save();
    ctx.scale(1, 0.32);
    circle(ctx, 0, 6, 40, "rgba(0,0,0,0.33)");
    ctx.restore();

    ctx.translate(0, p.bob + p.hipDrop);

    var hipY = P.hip;
    var shY = P.shoulder;
    var headY = P.headY + (p.pose === "uppercut" ? -8 * smooth(f.poseT || 0) : 0);

    // aura (chakra) behind the body
    if (f.auraOn && f.auraColor) {
      var pulse = 0.5 + 0.5 * Math.sin((f.idleT || 0) * 8);
      glow(ctx, 0, (shY + hipY) / 2, 78 + pulse * 10, f.auraColor, 0.33 + pulse * 0.12);
      // licking flames
      ctx.save();
      ctx.globalAlpha = (alpha == null ? 1 : alpha) * 0.5;
      for (var af = 0; af < 7; af++) {
        var fa = -Math.PI / 2 + (af - 3) * 0.5;
        var fl2 = 40 + ((af * 53 + Math.floor((f.idleT || 0) * 6)) % 24);
        ctx.fillStyle = f.auraColor;
        ctx.beginPath();
        var bx = Math.cos(fa) * 30, by = (shY + hipY) / 2 + Math.sin(fa) * 30;
        ctx.moveTo(bx - 8, by); ctx.quadraticCurveTo(bx, by - fl2, bx + 8, by); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    // ----- back limbs first -----
    var hipX = 0;
    var shoe = C("#15161c");
    // back leg
    drawLeg(ctx, hipX - p.stance * 0.4, hipY, p.blA, P.legUpper, p.blB, P.legLower, C(shade(L.outfit2, -0.18)), C(shade("#15161c", 0.08)), f.facing);
    // back arm
    drawArm(ctx, hipX - 13, shY, p.ba, P.armUpper, p.be, P.armLower, C(shade(L.outfit, -0.2)), C(shade(L.skin, -0.12)));

    // ----- torso -----
    ctx.save();
    ctx.translate(0, shY);
    ctx.rotate(-p.lean);
    ctx.translate(0, -shY);
    // cloak / coat behind torso
    if (L.accessory === "cloak") {
      ctx.fillStyle = C(shade(L.outfit2, -0.3));
      ctx.beginPath();
      ctx.moveTo(-18, shY - 6);
      ctx.quadraticCurveTo(-42, hipY + 55, -26, hipY + 100);
      ctx.lineTo(24, hipY + 100);
      ctx.quadraticCurveTo(36, hipY + 30, 18, shY - 6);
      ctx.closePath(); ctx.fill();
      if (L.marks === "akatsuki") {
        ctx.fillStyle = "#c0392b";
        for (var cl = 0; cl < 3; cl++) circle(ctx, -14 + cl * 14, hipY + 20 + cl * 12, 6, "#c0392b");
      }
    }
    // torso trapezoid (shoulders wider than hips) — leaner for the taller build
    ctx.beginPath();
    ctx.moveTo(-18, shY + 2);
    ctx.lineTo(18, shY + 2);
    ctx.lineTo(13, hipY + 6);
    ctx.lineTo(-13, hipY + 6);
    ctx.closePath();
    ctx.lineWidth = 3; ctx.strokeStyle = C(shade(L.outfit, -0.45)); ctx.stroke();
    ctx.fillStyle = C(L.outfit); ctx.fill();
    // flat cel shadow down the back half for a little depth
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-13, hipY + 6); ctx.lineTo(-18, shY + 2); ctx.lineTo(-4, shY + 2); ctx.lineTo(-6, hipY + 6);
    ctx.closePath();
    ctx.fillStyle = C(shade(L.outfit, -0.16)); ctx.fill();
    ctx.restore();
    // collar shadow for depth
    ctx.fillStyle = C(shade(L.outfit, -0.18));
    ctx.beginPath();
    ctx.moveTo(-18, shY + 2); ctx.lineTo(18, shY + 2); ctx.lineTo(14, shY + 12); ctx.lineTo(-14, shY + 12);
    ctx.closePath(); ctx.fill();
    // zipper / trim
    ctx.strokeStyle = C(L.trim); ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, shY + 6); ctx.lineTo(0, hipY + 2); ctx.stroke();
    // coat (Minato/Tsunade) front panels
    if (L.accessory === "coat") {
      ctx.fillStyle = C(L.outfit2);
      ctx.beginPath(); ctx.moveTo(-17, shY + 2); ctx.lineTo(-8, shY + 2); ctx.lineTo(-11, hipY + 92); ctx.lineTo(-23, hipY + 92); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(17, shY + 2); ctx.lineTo(8, shY + 2); ctx.lineTo(11, hipY + 92); ctx.lineTo(23, hipY + 92); ctx.closePath(); ctx.fill();
      ctx.fillStyle = C(L.trim);
      ctx.fillRect(-23, hipY + 86, 46, 7);
    }
    if (L.accessory === "armor") {
      ctx.fillStyle = C(shade(L.trim, -0.1));
      ctx.beginPath(); ctx.moveTo(-18, shY + 2); ctx.lineTo(18, shY + 2); ctx.lineTo(14, shY + 38); ctx.lineTo(-14, shY + 38); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.25)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-14, shY + 20); ctx.lineTo(14, shY + 20); ctx.stroke();
    }
    // belt
    ctx.fillStyle = C(shade(L.outfit2, 0));
    ctx.fillRect(-13, hipY - 2, 26, 10);

    // gourd (Gaara) on the back
    if (L.accessory === "gourd") {
      ctx.fillStyle = C("#9a6f3a");
      ctx.beginPath(); ctx.ellipse(-22, (shY + hipY) / 2, 16, 26, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = C("#6f4a22"); circle(ctx, -22, shY + 4, 6, C("#6f4a22"));
    }
    ctx.restore();

    // ----- head -----
    ctx.save();
    ctx.translate(0, shY);
    ctx.rotate(-p.lean);
    ctx.translate(0, -shY);
    // neck
    capsule(ctx, 0, shY + 2, 0, P.neck, 8, 7, C(L.skin));
    var hX = 2;
    // back hair layer
    drawHair(ctx, hX, headY, P.headR, L.hairStyle, C(L.hair));
    // face (flat fill + bold outline — clean anime look, no plasticky gradient)
    ctx.beginPath(); ctx.arc(hX, headY, P.headR, 0, TAU);
    ctx.lineWidth = 3; ctx.strokeStyle = C(shade(L.skin, -0.42)); ctx.stroke();
    ctx.fillStyle = C(L.skin); ctx.fill();
    // mask (Kakashi / Killer B lower face)
    if (L.accessory === "mask") {
      ctx.fillStyle = C(shade(L.outfit, -0.2));
      ctx.beginPath();
      ctx.arc(hX, headY, P.headR, -0.3, Math.PI + 0.3, false);
      ctx.closePath(); ctx.fill();
    }
    drawEyes(ctx, hX, headY, P.headR, L.eyes, fl, C(L.skin), L.accessory === "mask");
    // whisker marks (Naruto)
    if (L.marks === "whisker") {
      ctx.strokeStyle = "rgba(60,40,30,0.5)"; ctx.lineWidth = 1.4;
      for (var wk = -1; wk <= 1; wk++) {
        ctx.beginPath();
        ctx.moveTo(hX + P.headR * 0.3, headY + wk * 5 + 3);
        ctx.lineTo(hX + P.headR * 0.95, headY + wk * 6 + 3);
        ctx.stroke();
      }
    }
    // forehead diamond (Tsunade/Sakura)
    if (L.marks === "diamond") {
      ctx.fillStyle = "#6fb0d0";
      ctx.beginPath();
      ctx.moveTo(hX + 2, headY - P.headR * 0.75);
      ctx.lineTo(hX + 6, headY - P.headR * 0.55);
      ctx.lineTo(hX + 2, headY - P.headR * 0.35);
      ctx.lineTo(hX - 2, headY - P.headR * 0.55);
      ctx.closePath(); ctx.fill();
    }
    // headband
    drawBand(ctx, hX, headY, P.headR, L, C);
    ctx.restore();

    // ----- front limbs -----
    // front leg behind the front arm but in front of torso
    drawLeg(ctx, hipX + p.stance * 0.4, hipY, p.flA, P.legUpper, p.flB, P.legLower, C(L.outfit2), shoe, f.facing);
    var fe = drawArm(ctx, 13, shY, p.fa, P.armUpper, p.fe, P.armLower, C(L.outfit), C(L.skin));

    // hand glow (casting / energy in hand)
    if (p.handGlow > 0 && f.auraColor) {
      glow(ctx, fe.hx, fe.hy, 20 + p.handGlow * 10, f.auraColor, 0.6 * p.handGlow);
    }
    // weapon in hand for sword users during slash
    if (p.open && (L.accessory === "sword" || L.accessory === "swords")) {
      ctx.save();
      ctx.translate(fe.hx, fe.hy);
      ctx.rotate(p.fa + p.fe);
      ctx.fillStyle = C("#dfe6f0");
      ctx.fillRect(0, -3, 70, 6);
      ctx.fillStyle = "#6f4a22"; ctx.fillRect(-10, -4, 12, 8);
      ctx.restore();
    }

    ctx.restore();
  };

  function drawBand(ctx, hX, headY, R, L, C) {
    if (L.band === "none") return;
    var by = headY - R * 0.62, bx = hX;
    // band cloth
    var bandCloth = L.band === "akatsuki" ? "#2b2f3a" : L.bandColor;
    ctx.fillStyle = C(bandCloth);
    if (L.band === "waist") {
      // around the waist instead — skip on head
      return;
    }
    if (L.band === "slant") {
      ctx.save();
      ctx.translate(bx, by + 2); ctx.rotate(-0.18);
      ctx.fillRect(-R - 2, -7, (R + 2) * 2, 14);
      drawPlate(ctx, 0, 0, L);
      ctx.restore();
      return;
    }
    ctx.fillRect(bx - R - 2, by - 6, (R + 2) * 2, 13);
    drawPlate(ctx, bx, by, L);
  }
  function drawPlate(ctx, x, y, L) {
    ctx.fillStyle = "#9aa3b0";
    ctx.beginPath();
    ctx.moveTo(x - 11, y - 5); ctx.lineTo(x + 11, y - 5);
    ctx.lineTo(x + 12, y + 5); ctx.lineTo(x - 12, y + 5);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#5a6270"; ctx.lineWidth = 1;
    // symbol
    ctx.strokeStyle = "#3a4250"; ctx.lineWidth = 1.6;
    if (L.band === "leaf" || L.band === "slant" || L.band === "waist") {
      ctx.beginPath(); ctx.arc(x, y + 1, 4, 0.4, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 1); ctx.stroke();
    } else if (L.band === "sand") {
      ctx.beginPath(); ctx.moveTo(x - 4, y + 3); ctx.lineTo(x, y - 4); ctx.lineTo(x + 4, y + 3); ctx.stroke();
    } else if (L.band === "cloud") {
      ctx.beginPath(); ctx.arc(x - 2, y, 3, 0, TAU); ctx.arc(x + 3, y + 1, 2.4, 0, TAU); ctx.stroke();
    } else if (L.band === "slash") {
      ctx.beginPath(); ctx.arc(x, y + 1, 4, 0.4, TAU); ctx.stroke();
      ctx.strokeStyle = "#1a1d24"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 11, y - 5); ctx.lineTo(x + 12, y + 6); ctx.stroke();
    }
  }

  /* =====================================================================
     STAGE
     ===================================================================== */
  FX.drawStage = function (ctx, t) {
    var W = NJ.CFG.W, H = NJ.CFG.H, G = NJ.CFG.GROUND;
    // sky
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#2a1530");
    sky.addColorStop(0.4, "#5a2140");
    sky.addColorStop(0.72, "#b5452f");
    sky.addColorStop(1, "#e87a3a");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // blood moon
    circle(ctx, W * 0.72, H * 0.26, 90, "#f7d9a0");
    glow(ctx, W * 0.72, H * 0.26, 180, "#ffdca0", 0.35);
    // distant jagged mountains (war-torn)
    ctx.fillStyle = "#3a1f2e";
    ctx.beginPath(); ctx.moveTo(0, G);
    var seed = 12;
    for (var x = 0; x <= W; x += 80) {
      seed = (seed * 9301 + 49297) % 233280;
      var hgt = G - 120 - (seed / 233280) * 160;
      ctx.lineTo(x, hgt); ctx.lineTo(x + 40, G - 80 - ((seed % 97) / 97) * 70);
    }
    ctx.lineTo(W, G); ctx.closePath(); ctx.fill();
    // mid rubble silhouette
    ctx.fillStyle = "#241320";
    ctx.beginPath(); ctx.moveTo(0, G);
    for (var x2 = 0; x2 <= W; x2 += 140) {
      ctx.lineTo(x2 + 30, G - 40 - ((x2 * 7) % 60));
      ctx.lineTo(x2 + 90, G - 10);
    }
    ctx.lineTo(W, G); ctx.closePath(); ctx.fill();
    // ground
    var gr = ctx.createLinearGradient(0, G, 0, H);
    gr.addColorStop(0, "#3a2b26");
    gr.addColorStop(1, "#1a110f");
    ctx.fillStyle = gr; ctx.fillRect(0, G, W, H - G);
    // ground crack highlights
    ctx.strokeStyle = "rgba(255,150,70,0.25)"; ctx.lineWidth = 2;
    for (var c = 0; c < 6; c++) {
      ctx.beginPath();
      var cx = (c * 231 + 80) % W;
      ctx.moveTo(cx, G + 6);
      ctx.lineTo(cx + 30, G + 40); ctx.lineTo(cx + 10, H - 20);
      ctx.stroke();
    }
    // floating embers
    for (var e = 0; e < 26; e++) {
      var ey = (H - ((t * 20 + e * 90) % H));
      var ex = (e * 137 + Math.sin(t + e) * 20) % W;
      ctx.globalAlpha = 0.5;
      circle(ctx, ex, ey, 1.6, "#ffb060");
      ctx.globalAlpha = 1;
    }
  };

  /* =====================================================================
     PARTICLES
     ===================================================================== */
  var parts = [];
  FX.particles = parts;
  FX.spawn = function (o) {
    parts.push({
      x: o.x, y: o.y, vx: o.vx || 0, vy: o.vy || 0,
      life: o.life || 0.5, max: o.life || 0.5,
      r: o.r || 3, color: o.color || "#fff", grav: o.grav || 0,
      fade: o.fade == null ? true : o.fade, shape: o.shape || "dot", spin: o.spin || 0, rot: o.rot || 0,
      drag: o.drag || 1,
    });
  };
  FX.burst = function (x, y, n, color, spd, opt) {
    opt = opt || {};
    for (var i = 0; i < n; i++) {
      var a = rr(0, TAU), s = rr(spd * 0.3, spd);
      FX.spawn({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (opt.up || 0), life: rr(0.3, opt.life || 0.6), r: rr(2, opt.r || 5), color: color, grav: opt.grav || 0, drag: opt.drag || 0.92, shape: opt.shape || "dot" });
    }
  };
  FX.updateParticles = function (dt) {
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.vy += p.grav * dt;
      p.vx *= p.drag; p.vy *= p.drag;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt;
      p.life -= dt;
      if (p.life <= 0) parts.splice(i, 1);
    }
  };
  FX.drawParticles = function (ctx) {
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      var a = p.fade ? clamp(p.life / p.max, 0, 1) : 1;
      ctx.globalAlpha = a;
      if (p.shape === "dot") {
        circle(ctx, p.x, p.y, p.r, p.color);
      } else if (p.shape === "spark") {
        ctx.strokeStyle = p.color; ctx.lineWidth = p.r * 0.6;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
      } else if (p.shape === "ring") {
        ctx.strokeStyle = p.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.stroke();
      } else if (p.shape === "leaf") {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.4, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
  };
  FX.clearParticles = function () { parts.length = 0; };

  /* =====================================================================
     JUTSU VISUAL FAMILIES  (projectiles & effect entities)
     e: { x,y, r, age, life, facing, fx:{c1,c2,s}, vx,vy, data{} }
     ===================================================================== */
  function jitter(n) { return (Math.random() - 0.5) * n; }

  var FAM = {
    ball: function (ctx, e, t) {
      var r = e.r * e.fx.s, c1 = e.fx.c1, c2 = e.fx.c2;
      glow(ctx, e.x, e.y, r * 2.2, c2, 0.5);
      circle(ctx, e.x, e.y, r, c1);
      // swirling rings
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(t * 9 * (e.spin || 1));
      ctx.strokeStyle = rgba(c2, 0.9); ctx.lineWidth = Math.max(2, r * 0.18);
      for (var i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(0, 0, r * (0.9 - i * 0.22), r * (0.4 - i * 0.08), i * 1.1, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
      circle(ctx, e.x, e.y, r * 0.45, shade(c2, 0.4));
    },
    bijudama: function (ctx, e, t) {
      var r = e.r * e.fx.s;
      glow(ctx, e.x, e.y, r * 2.6, e.fx.c2, 0.6);
      circle(ctx, e.x, e.y, r, "#0b0c10");
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(t * 6);
      ctx.strokeStyle = rgba(e.fx.c2, 0.95); ctx.lineWidth = r * 0.14;
      for (var i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(0, 0, r * 0.95, r * 0.95, (i / 5) * Math.PI, 0.2, Math.PI - 0.2); ctx.stroke(); }
      ctx.restore();
      circle(ctx, e.x, e.y, r * 0.3, e.fx.c2);
      if (Math.random() < 0.6) FX.spawn({ x: e.x + jitter(r), y: e.y + jitter(r), vx: jitter(80), vy: jitter(80), life: 0.3, r: 2, color: e.fx.c2 });
    },
    lightning: function (ctx, e, t) {
      var r = e.r * e.fx.s;
      glow(ctx, e.x, e.y, r * 2.2, e.fx.c1, 0.6);
      circle(ctx, e.x, e.y, r * 0.7, e.fx.c2);
      ctx.strokeStyle = e.fx.c1; ctx.lineWidth = 2.4;
      for (var i = 0; i < 6; i++) {
        var a = Math.random() * TAU, len = r * rr(1.1, 2.1);
        ctx.beginPath(); ctx.moveTo(e.x, e.y);
        var px = e.x, py = e.y, steps = 4;
        for (var s = 1; s <= steps; s++) {
          px = e.x + Math.cos(a) * (len * s / steps) + jitter(r * 0.6);
          py = e.y + Math.sin(a) * (len * s / steps) + jitter(r * 0.6);
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    },
    fire: function (ctx, e, t) {
      var r = e.r * e.fx.s;
      glow(ctx, e.x, e.y, r * 2, e.fx.c2, 0.5);
      for (var i = 0; i < 5; i++) {
        var rr2 = r * (1 - i * 0.16);
        ctx.fillStyle = mix(e.fx.c1, e.fx.c2, i / 5);
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(e.x + jitter(r * 0.25), e.y + jitter(r * 0.25), rr2 * (0.8 + Math.random() * 0.3), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (Math.random() < 0.7) FX.spawn({ x: e.x, y: e.y, vx: -e.vx * 0.1 + jitter(60), vy: jitter(40) - 40, life: 0.4, r: rr(2, 4), color: e.fx.c2, grav: -200 });
    },
    wind: function (ctx, e, t) {
      var r = e.r * e.fx.s;
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(t * 26);
      glow(ctx, 0, 0, r * 1.8, e.fx.c1, 0.4);
      ctx.fillStyle = e.fx.c2;
      for (var b = 0; b < 4; b++) {
        ctx.rotate(TAU / 4);
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.lineTo(r * 1.3, -r * 0.18); ctx.lineTo(r * 0.3, 0); ctx.lineTo(r * 1.3, r * 0.18);
        ctx.closePath(); ctx.fill();
      }
      circle(ctx, 0, 0, r * 0.4, e.fx.c1);
      ctx.restore();
    },
    sand: function (ctx, e, t) {
      var r = e.r * e.fx.s;
      ctx.fillStyle = e.fx.c1;
      for (var i = 0; i < 26; i++) {
        var a = Math.random() * TAU, rad = Math.random() * r;
        ctx.globalAlpha = 0.5 + Math.random() * 0.4;
        circle(ctx, e.x + Math.cos(a) * rad, e.y + Math.sin(a) * rad * 0.8, rr(1, 3), Math.random() < 0.5 ? e.fx.c1 : e.fx.c2);
      }
      ctx.globalAlpha = 1;
    },
    water: function (ctx, e, t) {
      var r = e.r * e.fx.s;
      glow(ctx, e.x, e.y, r * 1.6, e.fx.c2, 0.35);
      ctx.fillStyle = rgba(e.fx.c1, 0.8);
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, r, r * 0.62, Math.sin(t * 6) * 0.2, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(e.fx.c2, 0.8);
      circle(ctx, e.x + e.facing * r * 0.4, e.y - r * 0.2, r * 0.3, rgba(e.fx.c2, 0.8));
      if (Math.random() < 0.5) FX.spawn({ x: e.x + jitter(r), y: e.y + jitter(r), vx: jitter(60), vy: jitter(60), life: 0.3, r: 2, color: e.fx.c2, grav: 300 });
    },
    wood: function (ctx, e, t) {
      var r = e.r * e.fx.s;
      ctx.save(); ctx.translate(e.x, e.y);
      ctx.fillStyle = e.fx.c1;
      ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.6, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = e.fx.c2; ctx.lineWidth = 3;
      for (var i = 0; i < 5; i++) {
        var a = (i / 5) * TAU + t;
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r * 1.2, Math.sin(a) * r * 0.9); ctx.stroke();
      }
      ctx.restore();
    },
    construct: function (ctx, e, t) {
      var r = e.r * e.fx.s;
      glow(ctx, e.x, e.y, r * 2, e.fx.c1, 0.4);
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.angle || 0);
      ctx.fillStyle = rgba(e.fx.c1, 0.55);
      ctx.strokeStyle = rgba(e.fx.c2, 0.9); ctx.lineWidth = 3;
      // angular energy shard
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.3); ctx.lineTo(r * 1.4, 0); ctx.lineTo(-r, r * 0.3);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    },
    genjutsu: function (ctx, e, t) {
      var r = e.r * e.fx.s;
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(t * 5);
      glow(ctx, 0, 0, r * 2, e.fx.c1, 0.5);
      ctx.strokeStyle = e.fx.c1; ctx.lineWidth = 2;
      for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 0, r * (1 - i * 0.3), i, i + 4); ctx.stroke(); }
      circle(ctx, 0, 0, r * 0.3, "#b03a52");
      ctx.restore();
    },
    meteor: function (ctx, e, t) {
      var r = e.r * e.fx.s;
      glow(ctx, e.x, e.y, r * 2, "#ff7a1a", 0.6);
      ctx.fillStyle = e.fx.c1;
      ctx.beginPath();
      ctx.arc(e.x, e.y, r, 0, TAU); ctx.fill();
      ctx.fillStyle = e.fx.c2;
      for (var i = 0; i < 6; i++) { circle(ctx, e.x + jitter(r), e.y + jitter(r), rr(2, 5), e.fx.c2); }
      // fire trail upward
      FX.spawn({ x: e.x + jitter(r), y: e.y - r, vx: jitter(40), vy: -200, life: 0.5, r: rr(4, 8), color: "#ff9a3a", grav: -100 });
    },
  };
  FX.FAM = FAM;

  FX.drawEntity = function (ctx, e, t) {
    (FAM[e.fx.fam] || FAM.ball)(ctx, e, t);
  };

  /* ---- one-shot effect drawers (slashes, shocks, blinks, telegraphs) ---- */
  // These are driven by an Effect entity with .kind and .p (0..1 progress).
  FX.drawSlash = function (ctx, x, y, facing, p, reach, h, c1, c2) {
    var a = FX.lerp(-1.1, 1.1, smooth(p));
    ctx.save(); ctx.translate(x, y - h * 0.55); ctx.scale(facing, 1);
    ctx.globalAlpha = 1 - Math.abs(p - 0.5) * 1.2;
    ctx.strokeStyle = c2; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(0, 0, reach, a - 0.5, a + 0.5); ctx.stroke();
    ctx.strokeStyle = c1; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, reach, a - 0.5, a + 0.5); ctx.stroke();
    ctx.globalAlpha = 1; ctx.restore();
  };
  FX.drawShock = function (ctx, x, y, p, radius, c1, c2) {
    var r = radius * smooth(p);
    ctx.globalAlpha = 1 - p;
    ctx.strokeStyle = c1; ctx.lineWidth = 8 * (1 - p) + 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = c2; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
  };
  FX.drawBlink = function (ctx, x, y, p, c1, c2) {
    ctx.globalAlpha = 1 - p;
    glow(ctx, x, y, 60 * (1 - p) + 10, c1, 0.8);
    ctx.strokeStyle = c2; ctx.lineWidth = 3;
    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * TAU;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 10, y + Math.sin(a) * 10);
      ctx.lineTo(x + Math.cos(a) * (10 + 40 * p), y + Math.sin(a) * (10 + 40 * p));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  FX.drawTelegraph = function (ctx, x, y, r, p, color) {
    ctx.save();
    ctx.globalAlpha = 0.3 + 0.3 * Math.sin(p * Math.PI * 6);
    ctx.fillStyle = rgba(color, 0.25);
    ctx.beginPath(); ctx.ellipse(x, NJ.CFG.GROUND, r, r * 0.3, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(x, NJ.CFG.GROUND, r * p, r * 0.3 * p, 0, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1; ctx.restore();
  };

  // small energy silhouette (shadow clones / wood golem fist)
  FX.drawGhostFigure = function (ctx, x, y, facing, color, alpha) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.scale(facing, 1);
    ctx.fillStyle = color;
    capsule(ctx, 0, -92, 0, -150, 15, 18, color); // torso
    circle(ctx, 2, -178, 20, color); // head
    capsule(ctx, 6, -150, 40, -150, 8, 5, color); // arm fwd
    capsule(ctx, 0, -92, -10, 0, 11, 7, color);
    capsule(ctx, 0, -92, 14, 0, 11, 7, color);
    ctx.globalAlpha = 1; ctx.restore();
  };

  /* ---------------- screen shake ---------------- */
  var shake = 0;
  FX.addShake = function (v) { shake = Math.min(40, shake + v); };
  FX.getShake = function (dt) {
    shake *= Math.pow(0.001, dt); // fast decay
    if (shake < 0.3) shake = 0;
    return shake;
  };
  FX.shakeOffset = function () {
    return { x: (Math.random() - 0.5) * shake, y: (Math.random() - 0.5) * shake };
  };
})((window.NJ = window.NJ || {}));
