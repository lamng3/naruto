/* ============================================================
   Shinobi Clash — game.js
   Scene manager, the fight World (hit resolution + entity lists),
   the main loop, the canvas HUD, round/match flow, responsive
   canvas sizing, and all menu wiring.
   ============================================================ */
(function (NJ) {
  "use strict";
  var CFG = NJ.CFG, FX = NJ.FX;
  var clamp = FX.clamp;

  var canvas, ctx, renderScale = 1;
  var scenes = {};
  var cur = "title";

  var G = {
    playerId: "naruto",
    oppId: "sasuke",
    difficulty: "chunin",
    world: null,
    ai: null,
    paused: false,
    running: false,
  };

  /* ============================ WORLD ============================ */
  function World(p1, p2) {
    this.fighters = [p1, p2];
    p1.world = this; p2.world = this;
    this.projectiles = [];
    this.effects = [];
    this.hitstop = 0;
    this.combo = { by: null, n: 0, t: 0, side: 1 };
    this.shakeSeed = 0;
  }
  World.prototype.opponentOf = function (f) {
    return this.fighters[0] === f ? this.fighters[1] : this.fighters[0];
  };
  World.prototype.spawnProjectile = function (owner, ab, o) {
    this.projectiles.push(new NJ.Projectile(owner, ab, o));
  };
  World.prototype.spawnEffect = function (o) {
    this.effects.push(new NJ.Effect(o));
  };
  World.prototype.hit = function (att, tgt, h) {
    if (tgt.ko) return false;
    if (tgt.invuln > 0 && !h.ignoreInvuln) return false;

    var blocked = tgt.blocking && !h.unblockable && tgt.onGround;
    var dmg = h.dmg * (blocked ? CFG.GUARD_MULT : 1) * tgt.defMul * tgt.buffMul("armor");
    dmg = Math.max(1, dmg);
    tgt.hp -= dmg;

    // meters
    att.ult = clamp(att.ult + dmg * CFG.ULT_GAIN_DEAL * (blocked ? 0.4 : 1), 0, CFG.MAX_ULT);
    tgt.ult = clamp(tgt.ult + dmg * CFG.ULT_GAIN_TAKE, 0, CFG.MAX_ULT);

    // combo
    if (!blocked && !h.noStun) {
      if (this.combo.by === att && this.combo.t > 0) this.combo.n++;
      else { this.combo.by = att; this.combo.n = 1; }
      this.combo.t = CFG.COMBO_DECAY;
      this.combo.side = att.facing;
    }

    var hx = tgt.x + h.dir * 20, hy = tgt.y - 110;
    if (blocked) {
      tgt.hitT = Math.max(tgt.hitT, 0.12);
      tgt.vx = h.dir * (h.kb || 200) * 0.22;
      FX.burst(tgt.x + h.dir * 40, hy, 8, "#bfe3ff", 180, { life: 0.25, shape: "spark" });
      this.hitstop = Math.max(this.hitstop, 0.025);
      FX.addShake(3);
    } else if (tgt.superArmor && !h.launch) {
      tgt.vx += h.dir * (h.kb || 0) * 0.08;
      tgt.flash = 1;
      FX.burst(hx, hy, 8, "#ffd23f", 200, { life: 0.3 });
      this.hitstop = Math.max(this.hitstop, 0.03);
    } else {
      tgt.act = null; tgt.hitbox = null; tgt.pose = null; tgt.superArmor = false;
      tgt.flash = 1;
      tgt.vx = h.dir * (h.kb || 200);
      if (h.launch) { tgt.vy = -h.launch; tgt.onGround = false; }
      tgt.hitT = (h.noStun ? 0.12 : 0.26) + (h.kb || 0) * 0.00018 + (h.launch ? 0.18 : 0);
      var big = (h.kb || 0) > 480 || (h.launch || 0) > 300;
      FX.burst(hx, hy, big ? 20 : 12, "#fff2c0", big ? 340 : 240, { life: 0.4, r: big ? 6 : 4 });
      FX.burst(hx, hy, big ? 10 : 6, h.dir > 0 ? "#ff8a3a" : "#ff8a3a", 300, { life: 0.3, shape: "spark" });
      this.hitstop = Math.max(this.hitstop, big ? 0.055 : 0.028);
      FX.addShake(big ? 14 : 7);
    }
    if (h.crush) { tgt.vx *= 0.2; FX.addShake(18); }
    if (h.dot) tgt.dots.push({ dps: h.dot, t: 3, color: "#9b5cff" });

    if (G.onHit) G.onHit(att, tgt, dmg, blocked);
    return true;
  };

  World.prototype.update = function (dt) {
    if (this.hitstop > 0) { this.hitstop -= dt; return; }
    this.combo.t -= dt;
    if (this.combo.t <= 0) this.combo.n = 0;
    var i;
    for (i = 0; i < this.fighters.length; i++) this.fighters[i].update(dt);
    // soft body separation so fighters don't stack on top of each other
    var a = this.fighters[0], b = this.fighters[1];
    if (a && b && !a.ko && !b.ko && a.hitT <= 0 && b.hitT <= 0) {
      var gap = Math.abs(a.x - b.x), min = 74;
      if (gap < min) {
        var corr = (min - gap) / 2;
        if (a.x <= b.x) { a.x -= corr; b.x += corr; } else { a.x += corr; b.x -= corr; }
        a.x = clamp(a.x, CFG.WALL_L, CFG.WALL_R);
        b.x = clamp(b.x, CFG.WALL_L, CFG.WALL_R);
      }
    }
    for (i = this.projectiles.length - 1; i >= 0; i--) {
      this.projectiles[i].update(dt);
      if (this.projectiles[i].dead) this.projectiles.splice(i, 1);
    }
    for (i = this.effects.length - 1; i >= 0; i--) {
      this.effects[i].update(dt);
      if (this.effects[i].dead) this.effects.splice(i, 1);
    }
    FX.updateParticles(dt);
  };

  World.prototype.draw = function (ctx) {
    var i;
    // ground telegraphs behind fighters
    for (i = 0; i < this.effects.length; i++) {
      var e = this.effects[i];
      if (e.kind === "aoe" && !e.fired) e.draw(ctx);
      if (e.kind === "dashtrail") e.draw(ctx);
    }
    // fighters (back one first)
    var order = this.fighters.slice().sort(function (a, b) { return a.y - b.y; });
    for (i = 0; i < order.length; i++) order[i].draw(ctx);
    // projectiles
    for (i = 0; i < this.projectiles.length; i++) this.projectiles[i].draw(ctx);
    // foreground effects
    for (i = 0; i < this.effects.length; i++) {
      var ef = this.effects[i];
      if (ef.kind === "dashtrail") continue;
      if (ef.kind === "aoe" && !ef.fired) continue;
      ef.draw(ctx);
    }
    FX.drawParticles(ctx);
  };

  /* ============================ FIGHT FLOW ============================ */
  var fight = {
    state: "intro", t: 0, anno: "", annoT: 0, annoBig: false,
    roundWins: [0, 0], round: 1, timer: CFG.ROUND_TIME, winner: -1,
  };

  function startFight() {
    var p1 = new NJ.Fighter(G.playerId, -1);
    var p2 = new NJ.Fighter(G.oppId, 1);
    G.world = new World(p1, p2);
    G.ai = new NJ.AI(p2, G.difficulty);
    NJ.Input.bind(p1);
    fight.roundWins = [0, 0];
    fight.round = 1;
    FX.clearParticles();
    beginRound();
    setScene("fight");
    document.getElementById("fight-ui").classList.remove("hidden");
    if (NJ.Input.isTouch) document.getElementById("touch").classList.remove("hidden");
    G.running = true;
    G.paused = false;
  }

  function beginRound() {
    var w = G.world;
    w.fighters[0].reset(-CFG.START_GAP);
    w.fighters[1].reset(CFG.START_GAP);
    w.fighters[0].ult = w.fighters[0].ult; // keep ult across rounds
    w.projectiles.length = 0;
    w.effects.length = 0;
    w.hitstop = 0;
    fight.timer = CFG.ROUND_TIME;
    fight.state = "intro";
    fight.t = 0;
    fight.winner = -1;
    announce("ROUND " + fight.round, false, 1.1);
  }

  function announce(text, big, dur) {
    fight.anno = text; fight.annoBig = !!big; fight.annoT = dur || 1.2; fight.annoMax = dur || 1.2;
  }

  function updateFight(dt) {
    var w = G.world;
    if (fight.annoT > 0) fight.annoT -= dt;

    if (fight.state === "intro") {
      fight.t += dt;
      // freeze fighters during intro; still render
      if (fight.t > 0.45 && fight.anno.indexOf("ROUND") === 0) announce("FIGHT!", true, 0.7);
      if (fight.t >= 0.95) { fight.state = "fight"; }
      // allow idle animation only
      w.fighters[0].idleT += dt; w.fighters[1].idleT += dt;
      return;
    }

    if (fight.state === "fight") {
      // AI sets opponent input
      G.ai.update(dt);
      w.update(dt);
      if (w.hitstop <= 0) {
        fight.timer -= dt;
      }
      // KO?
      var p1 = w.fighters[0], p2 = w.fighters[1];
      if (p1.hp <= 0 || p2.hp <= 0) {
        p1.hp = Math.max(0, p1.hp); p2.hp = Math.max(0, p2.hp);
        var loser = p1.hp <= 0 ? 0 : 1;
        endRound(1 - loser, "K.O.");
      } else if (fight.timer <= 0) {
        fight.timer = 0;
        var win = p1.hp === p2.hp ? -1 : (p1.hp > p2.hp ? 0 : 1);
        endRound(win, "TIME UP");
      }
      return;
    }

    if (fight.state === "roundend") {
      fight.t += dt;
      // slow, dramatic; keep physics winding down
      w.update(dt * 0.4);
      if (fight.t >= 2.2) {
        if (fight.roundWins[0] >= CFG.ROUNDS_TO_WIN || fight.roundWins[1] >= CFG.ROUNDS_TO_WIN) {
          endMatch();
        } else {
          fight.round++;
          beginRound();
        }
      }
      return;
    }

    if (fight.state === "matchend") {
      fight.t += dt;
      w.update(dt * 0.5);
      if (fight.t >= 2.0 && !fight._shown) {
        fight._shown = true;
        showResult(fight.winner === 0);
      }
      return;
    }
  }

  function endRound(winner, reason) {
    fight.state = "roundend";
    fight.t = 0;
    var w = G.world;
    if (winner >= 0) {
      fight.roundWins[winner]++;
      w.fighters[1 - winner].ko = true;
      w.fighters[1 - winner].vy = -300;
      w.fighters[1 - winner].vx = (winner === 0 ? 1 : -1) * 200;
      w.fighters[1 - winner].onGround = false;
    }
    announce(reason, true, 2.0);
    FX.addShake(18);
    if (fight.roundWins[0] >= CFG.ROUNDS_TO_WIN || fight.roundWins[1] >= CFG.ROUNDS_TO_WIN) {
      fight.winner = fight.roundWins[0] > fight.roundWins[1] ? 0 : 1;
    }
  }

  function endMatch() {
    fight.state = "matchend";
    fight.t = 0;
    fight._shown = false;
    announce(fight.winner === 0 ? "WINNER" : "DEFEATED", true, 2.0);
  }

  /* ============================ HUD ============================ */
  function hud() {
    var w = G.world; if (!w) return;
    var p1 = w.fighters[0], p2 = w.fighters[1];
    // smooth chip bars
    p1._dhp = lerpTo(p1._dhp == null ? p1.hp : p1._dhp, p1.hp, 0.12);
    p2._dhp = lerpTo(p2._dhp == null ? p2.hp : p2._dhp, p2.hp, 0.12);

    bar(p1, 40, true);
    bar(p2, CFG.W - 40, false);

    // round pips
    pips(fight.roundWins[0], CFG.W / 2 - 70, true);
    pips(fight.roundWins[1], CFG.W / 2 + 70, false);

    // timer
    ctx.save();
    ctx.font = "700 46px 'Russo One', sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = fight.timer <= 10 ? "#ff5a3a" : "#fff";
    ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 5;
    var ts = Math.ceil(fight.timer);
    ctx.strokeText(ts, CFG.W / 2, 50); ctx.fillText(ts, CFG.W / 2, 50);
    ctx.restore();

    // combo
    if (w.combo.n > 1 && w.combo.t > 0) {
      var cx = w.combo.by === p1 ? CFG.W * 0.32 : CFG.W * 0.68;
      ctx.save();
      ctx.textAlign = "center";
      var a = clamp(w.combo.t / 0.6, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = "#ffd23f";
      ctx.font = "700 40px 'Russo One', sans-serif";
      ctx.fillText(w.combo.n + " HIT" + (w.combo.n > 1 ? "S" : ""), cx, 150);
      ctx.restore();
    }

    // human skill bar + controls legend
    skillBar(p1);
    drawControlsLegend();

    // announcements
    if (fight.annoT > 0 && fight.anno) {
      var p = 1 - fight.annoT / (fight.annoMax || 1);
      ctx.save();
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      var scale = fight.annoBig ? (0.6 + Math.min(1, p * 4) * 0.5) : 1;
      var alpha = fight.annoT < 0.3 ? fight.annoT / 0.3 : 1;
      ctx.globalAlpha = alpha;
      ctx.translate(CFG.W / 2, CFG.H * 0.38);
      ctx.scale(scale, scale);
      ctx.font = "700 " + (fight.annoBig ? 96 : 60) + "px 'Russo One', sans-serif";
      ctx.lineWidth = 8; ctx.strokeStyle = "rgba(0,0,0,0.55)";
      ctx.fillStyle = fight.anno === "K.O." || fight.anno === "WINNER" ? "#ff7a1a" : "#fff";
      ctx.strokeText(fight.anno, 0, 0); ctx.fillText(fight.anno, 0, 0);
      ctx.restore();
    }
  }

  function lerpTo(a, b, k) { return a + (b - a) * k; }

  function bar(f, anchorX, left) {
    var w = 470, h = 24, y = 34;
    var x = left ? anchorX : anchorX - w;
    // frame
    ctx.save();
    ctx.fillStyle = "rgba(10,12,18,0.72)";
    roundRect(x - 3, y - 3, w + 6, h + 6, 5); ctx.fill();
    // chip (trailing)
    var chip = clamp(f._dhp / f.maxHp, 0, 1);
    var hpF = clamp(f.hp / f.maxHp, 0, 1);
    ctx.fillStyle = "#ff5a3a";
    fillBar(x, y, w, h, chip, left);
    // hp
    var grd = ctx.createLinearGradient(x, 0, x + w, 0);
    grd.addColorStop(0, left ? "#ffd23f" : "#ff7a1a");
    grd.addColorStop(1, left ? "#ff7a1a" : "#ffd23f");
    ctx.fillStyle = grd;
    fillBar(x, y, w, h, hpF, left);
    // chakra
    var cy = y + h + 5;
    ctx.fillStyle = "rgba(10,12,18,0.72)";
    roundRect(x, cy, w, 8, 3); ctx.fill();
    ctx.fillStyle = "#39c0ff";
    fillBar(x, cy, w, 8, f.chakra / CFG.MAX_CHAKRA, left);
    // ult
    var uy = cy + 11;
    ctx.fillStyle = "rgba(10,12,18,0.72)";
    roundRect(x, uy, w, 6, 3); ctx.fill();
    var full = f.ult >= CFG.MAX_ULT;
    ctx.fillStyle = full ? "#ffd23f" : "#9a7fd0";
    fillBar(x, uy, w, 6, f.ult / CFG.MAX_ULT, left);
    if (full) {
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(f.idleT * 8);
      ctx.fillStyle = "#fff6c0"; fillBar(x, uy, w, 6, 1, left); ctx.globalAlpha = 1;
    }
    // name
    ctx.font = "700 20px 'Russo One', sans-serif";
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = left ? "left" : "right";
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 4;
    var nx = left ? x : x + w;
    ctx.strokeText(f.name.toUpperCase(), nx, y - 10);
    ctx.fillText(f.name.toUpperCase(), nx, y - 10);
    ctx.restore();
  }

  function fillBar(x, y, w, h, frac, left) {
    frac = clamp(frac, 0, 1);
    var fw = w * frac;
    if (left) roundRect(x, y, fw, h, 4);
    else roundRect(x + w - fw, y, fw, h, 4);
    ctx.fill();
  }

  function pips(wins, cx, left) {
    for (var i = 0; i < CFG.ROUNDS_TO_WIN; i++) {
      var px = cx + (left ? -1 : 1) * i * 22;
      ctx.beginPath();
      ctx.arc(px, 78, 7, 0, Math.PI * 2);
      ctx.fillStyle = i < wins ? "#ffd23f" : "rgba(255,255,255,0.18)";
      ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = "rgba(0,0,0,0.4)"; ctx.stroke();
    }
  }

  function skillBar(f) {
    var keys = ["Q", "W", "E", "R"];
    var n = keys.length, sz = 52, gap = 10;
    var totalW = n * sz + (n - 1) * gap;
    var x0 = CFG.W / 2 - totalW / 2, y = CFG.H - 76;
    for (var i = 0; i < n; i++) {
      var k = keys[i], ab = f.char.abilities[k];
      var x = x0 + i * (sz + gap);
      var isUlt = ab.isUlt;
      var ready = isUlt ? f.ult >= CFG.MAX_ULT : (f.chakra >= ab.cost && f.cd[k] <= 0);
      ctx.save();
      ctx.globalAlpha = ready ? 1 : 0.55;
      ctx.fillStyle = "rgba(12,15,22,0.8)";
      roundRect(x, y, sz, sz, 10); ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = isUlt ? "#ffd23f" : "rgba(57,192,255,0.6)";
      roundRect(x, y, sz, sz, 10); ctx.stroke();
      // cooldown wipe
      if (!isUlt && f.cd[k] > 0) {
        var frac = clamp(f.cd[k] / (ab.cd || 1), 0, 1);
        ctx.fillStyle = "rgba(0,0,0,0.6)";
        roundRect(x, y, sz, sz * frac, 10); ctx.fill();
      }
      if (isUlt && f.ult >= CFG.MAX_ULT) {
        ctx.globalAlpha = 0.4 + 0.3 * Math.sin(f.idleT * 8);
        ctx.fillStyle = "#ffd23f"; roundRect(x, y, sz, sz, 10); ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = isUlt ? "#ffd23f" : "#dff2ff";
      ctx.font = "700 20px 'Russo One', sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(k, x + sz / 2, y + sz / 2 - 6);
      ctx.font = "9px system-ui, sans-serif";
      ctx.fillStyle = "#9aa3b8";
      ctx.fillText(ab.name.length > 11 ? ab.name.slice(0, 10) + "…" : ab.name, x + sz / 2, y + sz - 9);
      ctx.restore();
    }
  }

  function drawControlsLegend() {
    if (NJ.Input.isTouch) return; // touch players have on-screen buttons
    ctx.save();
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(226,232,246,0.78)";
    var parts = ["A D  move (2× = dash)", "Space  jump", "S  block", "J  attack", "Q W E  jutsu", "R  ult", "Esc  pause"];
    ctx.fillText(parts.join("        "), CFG.W / 2, CFG.H - 8);
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    if (w < 2 * r) r = w / 2; if (h < 2 * r) r = h / 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ============================ MAIN LOOP ============================ */
  var last = 0, stageT = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = last ? (now - last) / 1000 : 0;
    last = now;
    if (dt > 0.05) dt = 0.05; // clamp spikes
    stageT += dt;

    // clear + set logical transform
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);

    var inFight = (cur === "fight" || cur === "pause") && G.world;
    if (inFight) {
      if (cur === "fight" && !G.paused) updateFight(dt);
      // camera shake
      FX.getShake(dt);
      var off = cur === "fight" ? FX.shakeOffset() : { x: 0, y: 0 };
      ctx.save();
      ctx.translate(off.x, off.y);
      FX.drawStage(ctx, stageT);
      G.world.draw(ctx);
      ctx.restore();
      hud();
    } else {
      // ambient background behind menus (title/select use DOM overlay)
      FX.drawStage(ctx, stageT);
      if (cur === "title") titleFx(stageT);
    }
  }

  function titleFx(t) {
    // drifting leaves
    if (Math.random() < 0.3) FX.spawn({ x: FX.rr(0, CFG.W), y: -10, vx: FX.rr(-40, 40), vy: FX.rr(40, 90), life: FX.rr(4, 7), r: FX.rr(5, 9), color: Math.random() < 0.5 ? "#2f8f3a" : "#e8482b", shape: "leaf", spin: FX.rr(-2, 2), grav: 10, drag: 1 });
    FX.updateParticles(0.016);
    FX.drawParticles(ctx);
  }

  /* ============================ SCENES ============================ */
  function setScene(name) {
    cur = name;
    for (var k in scenes) scenes[k].classList.toggle("active", k === name);
    var fightUi = document.getElementById("fight-ui");
    var touch = document.getElementById("touch");
    if (name !== "fight") {
      fightUi.classList.add("hidden");
      touch.classList.add("hidden");
      G.running = false;
    }
  }

  /* ----- character select ----- */
  var selectedTile = null;

  function buildRoster() {
    var root = document.getElementById("roster");
    root.innerHTML = "";
    NJ.ROSTER.forEach(function (c) {
      var tile = document.createElement("div");
      tile.className = "roster-tile";
      tile.dataset.id = c.id;
      var cv = document.createElement("canvas");
      cv.width = 160; cv.height = 160;
      tile.appendChild(cv);
      var nm = document.createElement("div");
      nm.className = "rt-name"; nm.textContent = c.name;
      tile.appendChild(nm);
      root.appendChild(tile);
      drawPortrait(cv.getContext("2d"), 160, 160, c.id, 1, "idle", 0.72);
      tile.addEventListener("click", function () { selectChar(c.id, tile); });
    });
  }

  function selectChar(id, tile) {
    G.playerId = id;
    if (selectedTile) selectedTile.classList.remove("selected");
    selectedTile = tile; if (tile) tile.classList.add("selected");
    var c = NJ.byId(id);
    document.getElementById("cc-name").textContent = c.name;
    document.getElementById("cc-title").textContent = c.title;
    drawPortrait(document.getElementById("cc-canvas").getContext("2d"), 300, 300, id, 1, "cast", 1);
    // stats
    var st = document.getElementById("cc-stats");
    st.innerHTML = "";
    [["Power", c.stats.power], ["Speed", c.stats.speed], ["Range", c.stats.range], ["Defense", c.stats.defense]].forEach(function (p) {
      var row = document.createElement("div"); row.className = "cc-stat";
      row.innerHTML = '<span style="width:52px">' + p[0] + '</span><span class="bar"><i style="width:' + (p[1] / 5 * 100) + '%"></i></span>';
      st.appendChild(row);
    });
    // moves
    var mv = document.getElementById("cc-moves");
    mv.innerHTML = "";
    ["Q", "W", "E", "R"].forEach(function (k) {
      var ab = c.abilities[k];
      var li = document.createElement("li");
      var cost = ab.isUlt ? "ULT" : ab.cost + " ck";
      li.innerHTML = '<span class="key ' + (ab.isUlt ? "r" : "") + '">' + k + '</span>' +
        '<span><span class="mv-name">' + ab.name + '</span> <span style="color:#6f7890;font-size:10px">(' + cost + ')</span><br><span class="mv-desc">' + ab.desc + '</span></span>';
      mv.appendChild(li);
    });
    document.getElementById("sel-hint").textContent = "Tap FIGHT to battle";
    ensureFightBtn();
  }

  function ensureFightBtn() {
    var info = document.querySelector(".cc-info");
    if (!document.getElementById("btn-fight")) {
      var b = document.createElement("button");
      b.id = "btn-fight"; b.className = "big-btn"; b.textContent = "FIGHT ►";
      b.style.marginTop = "6px";
      b.addEventListener("click", goVersus);
      info.insertBefore(b, info.children[2] || null);
    }
  }

  function randomOppFor(id) {
    var pool = NJ.ROSTER.filter(function (c) { return c.id !== id; });
    return pool[(Math.random() * pool.length) | 0].id;
  }

  function goVersus() {
    G.difficulty = document.getElementById("difficulty").value;
    G.oppId = randomOppFor(G.playerId);
    setScene("versus");
    var p1 = NJ.byId(G.playerId), p2 = NJ.byId(G.oppId);
    document.getElementById("vs-p1-name").textContent = p1.name;
    document.getElementById("vs-p2-name").textContent = p2.name;
    drawPortrait(document.getElementById("vs-p1-canvas").getContext("2d"), 360, 420, G.playerId, 1, "pose_hero", 1.15);
    drawPortrait(document.getElementById("vs-p2-canvas").getContext("2d"), 360, 420, G.oppId, -1, "pose_hero", 1.15);
    clearTimeout(goVersus._t);
    goVersus._t = setTimeout(function () { if (cur === "versus") startFight(); }, 850);
  }

  // Draw a character into a 2D context sized w x h (css px of that canvas).
  function drawPortrait(c, w, h, id, facing, mode, scaleBoost) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    var dummy = {
      look: NJ.byId(id).look, x: 0, y: 0, facing: facing,
      onGround: true, vy: 0, moving: false, walkPhase: 0, idleT: 1.2,
      crouching: false, blocking: false, hitT: 0, flash: 0, ko: false,
      pose: null, poseT: 0.5, auraColor: NJ.byId(id).look.aura, auraOn: false,
    };
    // Portraits use the clean idle stance (arms at sides), with a chakra aura.
    if (mode === "cast" || mode === "pose_hero") { dummy.auraOn = true; }
    var scale = (h / 350) * (scaleBoost || 1);
    c.translate(w / 2, h * 0.92);
    c.scale(scale, scale);
    NJ.FX.drawNinja(c, dummy, 1);
  }

  /* ----- result ----- */
  function showResult(win) {
    var banner = document.getElementById("result-banner");
    banner.textContent = win ? "VICTORY" : "DEFEAT";
    banner.className = win ? "win" : "lose";
    document.getElementById("result-sub").textContent = win
      ? NJ.byId(G.playerId).name + " stands victorious over " + NJ.byId(G.oppId).name + "."
      : NJ.byId(G.oppId).name + " was too strong this time. Train and return.";
    setScene("result");
  }

  /* ============================ SIZING ============================ */
  function resize() {
    var game = document.getElementById("game");
    var availW = game.clientWidth, availH = game.clientHeight;
    var scale = Math.min(availW / CFG.W, availH / CFG.H);
    var dispW = Math.round(CFG.W * scale), dispH = Math.round(CFG.H * scale);
    canvas.style.width = dispW + "px";
    canvas.style.height = dispH + "px";
    // Cap the backing store to a fixed size so per-frame fill cost is constant
    // regardless of window/display size (the big fix for lag on large/retina
    // screens). The browser GPU-upscales the fixed-res canvas to fit for free.
    var SS = 1.3;
    canvas.width = Math.round(CFG.W * SS);
    canvas.height = Math.round(CFG.H * SS);
    renderScale = SS;
    checkOrientation();
  }

  function checkOrientation() {
    var portrait = window.innerHeight > window.innerWidth;
    var small = Math.min(window.innerWidth, window.innerHeight) < 500;
    var nag = document.getElementById("rotate");
    if (NJ.Input.isTouch && portrait && small) nag.classList.remove("hidden");
    else nag.classList.add("hidden");
  }

  /* ============================ FULLSCREEN / PAUSE ============================ */
  function toggleFullscreen() {
    var el = document.documentElement;
    if (!document.fullscreenElement) {
      (el.requestFullscreen || el.webkitRequestFullscreen || function () {}).call(el);
      if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(function () {});
    } else {
      (document.exitFullscreen || document.webkitExitFullscreen || function () {}).call(document);
    }
  }

  function togglePause() {
    if (cur === "fight" && (fight.state === "fight" || fight.state === "intro")) {
      G.paused = true;
      setScene("pause"); // sets cur = "pause"; loop still renders the frozen fight underneath
    } else if (cur === "pause") {
      resumeFight();
    }
  }
  function resumeFight() {
    G.paused = false;
    scenes.pause.classList.remove("active");
    cur = "fight";
    document.getElementById("fight-ui").classList.remove("hidden");
    if (NJ.Input.isTouch) document.getElementById("touch").classList.remove("hidden");
    last = 0;
  }

  /* ============================ WIRING ============================ */
  function wire() {
    ["title", "select", "versus", "result", "pause"].forEach(function (n) {
      scenes[n] = document.getElementById("scene-" + n);
    });
    scenes.fight = { classList: { toggle: function () {}, add: function () {}, remove: function () {} } };

    document.getElementById("btn-start").addEventListener("click", function () {
      buildRoster();
      setScene("select");
      // auto-select first
      var first = document.querySelector(".roster-tile");
      if (first) selectChar(first.dataset.id, first);
    });
    document.getElementById("btn-back-title").addEventListener("click", function () { setScene("title"); });
    document.getElementById("btn-random").addEventListener("click", function () {
      var id = NJ.ROSTER[(Math.random() * NJ.ROSTER.length) | 0].id;
      var tile = document.querySelector('.roster-tile[data-id="' + id + '"]');
      selectChar(id, tile);
      goVersus();
    });
    document.getElementById("btn-random").textContent = "Surprise me ►";

    document.getElementById("scene-versus").addEventListener("click", function () {
      if (cur === "versus") { clearTimeout(goVersus._t); startFight(); }
    });

    document.getElementById("btn-rematch").addEventListener("click", function () { startFight(); });
    document.getElementById("btn-newchar").addEventListener("click", function () { buildRoster(); setScene("select"); var f = document.querySelector(".roster-tile"); if (f) selectChar(f.dataset.id, f); });

    document.getElementById("btn-resume").addEventListener("click", resumeFight);
    document.getElementById("btn-quit").addEventListener("click", function () { G.running = false; setScene("title"); });
    document.getElementById("btn-pause").addEventListener("click", togglePause);
    document.getElementById("btn-fs").addEventListener("click", toggleFullscreen);

    NJ.Input.onPause = togglePause;

    // controls help text
    document.getElementById("controls-help").innerHTML =
      "<b>Move</b> A/D or ← →  ·  <b>Jump</b> Space  ·  <b>Block</b> S / ↓<br>" +
      "<b>Attack</b> J  ·  <b>Heavy</b> K  ·  <b>Jutsu</b> Q W E  ·  <b>Ultimate</b> R  ·  <b>Pause</b> Esc";
  }

  /* ============================ BOOT ============================ */
  function boot() {
    canvas = document.getElementById("screen");
    ctx = canvas.getContext("2d");
    wire();
    NJ.Input.init();
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", function () { setTimeout(resize, 200); });
    setScene("title");
    requestAnimationFrame(loop);
  }

  // Test hook (harmless in production): lets a headless renderer exercise the
  // real World class and HUD drawing without the DOM event flow.
  NJ.__test = {
    World: World,
    G: G,
    fight: fight,
    renderHUD: function (c, world, fstate) {
      ctx = c;
      G.world = world;
      if (fstate) Object.assign(fight, fstate);
      hud();
    },
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})((window.NJ = window.NJ || {}));
