/* ============================================================
   Shinobi Clash — ai.js
   A lightweight bot. It drives a Fighter's .input exactly like a
   human would: held left/right/block plus one-shot action edges.
   Difficulty tunes reaction time, aggression and how often it
   blocks or commits to jutsu.
   ============================================================ */
(function (NJ) {
  "use strict";
  var CFG = NJ.CFG;

  function cat(ab) {
    switch (ab.type) {
      case "projectile": return "ranged";
      case "push": return "ranged";
      case "aoe": return ab.where === "self" ? "buff" : "ranged";
      case "pull": return "pull";
      case "dash": return "gap";
      case "teleport": return "gap";
      case "melee": return "melee";
      case "heal": return "heal";
      case "buff": return "buff";
      case "counter": return "defend";
      default: return "melee";
    }
  }

  function AI(fighter, level) {
    this.f = fighter;
    this.d = NJ.DIFF[level] || NJ.DIFF.chunin;
    this.cmd = { type: "wait", until: 0 };
    this.think = 0;
    this.cats = { ranged: [], gap: [], melee: [], heal: [], buff: [], pull: [], defend: [] };
    var ab = fighter.char.abilities;
    ["Q", "W", "E", "R"].forEach(function (k) {
      (this.cats[cat(ab[k])] = this.cats[cat(ab[k])] || []).push(k);
    }, this);
  }

  AI.prototype.available = function (k) {
    var f = this.f, ab = f.char.abilities[k];
    if (f.cd[k] > 0) return false;
    if (ab.isUlt) return f.ult >= CFG.MAX_ULT;
    return f.chakra >= ab.cost;
  };

  AI.prototype.pick = function (list) {
    var ok = [];
    for (var i = 0; i < list.length; i++) if (this.available(list[i])) ok.push(list[i]);
    if (!ok.length) return null;
    return ok[(Math.random() * ok.length) | 0];
  };

  AI.prototype.fire = function (key) {
    var I = this.f.input;
    if (key === "atk") I.atkQ = true;
    else if (key === "heavy") I.heavyQ = true;
    else if (key === "Q") I.qQ = true;
    else if (key === "W") I.wQ = true;
    else if (key === "E") I.eQ = true;
    else if (key === "R") I.rQ = true;
  };

  AI.prototype.update = function (dt) {
    var f = this.f, I = this.f.input;
    I.left = I.right = I.block = false;
    if (f.ko || f.hitT > 0 || f.act) return; // can't do anything meaningful

    var o = f.opp();
    var d = o.x - f.x;
    var ad = Math.abs(d);
    var toward = d >= 0 ? 1 : -1;

    // ---------- reactive defence ----------
    var threat = this.sense(o);
    if (threat) {
      if (Math.random() < this.d.block) {
        // block or evade
        if (threat.air && f.onGround && Math.random() < 0.4 && this.pick(this.cats.gap)) {
          // dash through with an i-frame gap closer
          this.fire(this.pick(this.cats.gap));
        } else if (threat.ground && Math.random() < this.d.retreat * 0.5) {
          I.jumpQ = true;
        } else {
          I.block = true;
        }
        this.think = this.d.react * 0.5;
        return;
      }
    }

    this.think -= dt;
    if (this.think > 0) {
      this.apply(toward, ad);
      return;
    }
    this.think = this.d.react + Math.random() * this.d.react;
    this.decide(o, d, ad, toward);
    this.apply(toward, ad);
  };

  // find an incoming projectile or active enemy melee we should respect
  AI.prototype.sense = function (o) {
    var f = this.f;
    var ps = f.world.projectiles;
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      if (p.owner === f) continue;
      var dx = f.x - p.x;
      if (Math.sign(p.vx) !== Math.sign(dx)) continue; // moving away
      var dist = Math.abs(dx);
      var vx = Math.abs(p.vx) || 1;
      var tti = dist / vx;
      if (dist < 520 && tti < 0.5) return { ground: true, air: false };
    }
    // enemy committed to a close melee/dash
    if (o.act && (o.act.type === "melee" || o.act.type === "dash") && Math.abs(o.x - f.x) < 190 && !o.act.fired) {
      return { ground: true, air: false };
    }
    // incoming AoE under my feet
    var es = f.world.effects;
    for (var j = 0; j < es.length; j++) {
      var e = es[j];
      if (e.kind === "aoe" && !e.fired && Math.abs(e.x - f.x) < e.radius) return { ground: true, air: true };
    }
    return null;
  };

  AI.prototype.decide = function (o, d, ad, toward) {
    var f = this.f, D = this.d;

    // heal when hurt and it's safe-ish
    if (f.hp < f.maxHp * 0.5 && this.cats.heal.length && this.available(this.cats.heal[0]) && ad > 260) {
      this.cmd = { type: "skill", key: this.cats.heal[0], until: 0.6, dir: 0 };
      this.fire(this.cats.heal[0]); return;
    }
    // buff if available and not active
    if (this.cats.buff.length && this.available(this.cats.buff[0]) && !f.buffs.length && Math.random() < 0.3) {
      this.cmd = { type: "skill", key: this.cats.buff[0], until: 0.4, dir: 0 };
      this.fire(this.cats.buff[0]); return;
    }
    // ultimate
    if (this.available("R") && Math.random() < D.ult) {
      var utype = f.char.abilities.R.type;
      var ranged = utype === "projectile" || utype === "aoe" || utype === "push";
      if (ranged || ad < 320) { this.cmd = { type: "skill", key: "R", until: 0.7, dir: 0 }; this.fire("R"); return; }
    }

    var r = Math.random();
    if (ad < 150) {
      // in melee range
      if (r < 0.18 && r < D.retreat * 0.4) { this.cmd = { type: "retreat", until: 0.4 + Math.random() * 0.3, dir: -toward }; return; }
      if (r < D.jutsu && this.pick(this.cats.melee)) { var k = this.pick(this.cats.melee); this.cmd = { type: "skill", key: k, until: 0.4, dir: 0 }; this.fire(k); return; }
      // basic combo
      this.cmd = { type: "attack", until: 0.28, dir: 0 };
      this.fire(Math.random() < 0.25 ? "heavy" : "atk");
      return;
    }
    if (ad < 450) {
      if (r < D.aggro * 0.55 && this.pick(this.cats.gap)) { var g = this.pick(this.cats.gap); this.cmd = { type: "skill", key: g, until: 0.4, dir: 0 }; this.fire(g); return; }
      if (r < D.jutsu && this.pick(this.cats.ranged)) { var rk = this.pick(this.cats.ranged); this.cmd = { type: "skill", key: rk, until: 0.5, dir: 0 }; this.fire(rk); return; }
      if (this.pick(this.cats.pull) && Math.random() < 0.3) { var pk = this.pick(this.cats.pull); this.cmd = { type: "skill", key: pk, until: 0.5, dir: 0 }; this.fire(pk); return; }
      this.cmd = { type: "approach", until: 0.3 + Math.random() * 0.3, dir: toward };
      return;
    }
    // far
    if (r < D.jutsu * 0.8 && this.pick(this.cats.ranged)) { var fr = this.pick(this.cats.ranged); this.cmd = { type: "skill", key: fr, until: 0.5, dir: 0 }; this.fire(fr); return; }
    this.cmd = { type: "approach", until: 0.4, dir: toward };
  };

  AI.prototype.apply = function (toward, ad) {
    var I = this.f.input, c = this.cmd;
    c.until -= 1 / 60;
    switch (c.type) {
      case "approach":
        if (ad > 120) I[c.dir > 0 ? "right" : "left"] = true;
        break;
      case "retreat":
        I[c.dir > 0 ? "right" : "left"] = true;
        break;
      case "block":
        I.block = true;
        break;
    }
  };

  NJ.AI = AI;
})((window.NJ = window.NJ || {}));
