/* ============================================================
   Shinobi Clash — fighter.js
   The Fighter (physics + state + ability execution), plus the
   Projectile and Effect entities and the hit-resolution helpers.
   Game rules (rounds, win conditions) live in game.js; this file
   is the simulation layer.
   ============================================================ */
(function (NJ) {
  "use strict";
  var CFG = NJ.CFG, FX = NJ.FX;
  var clamp = FX.clamp, rr = FX.rr;

  function newInput() {
    return {
      left: false, right: false, block: false, // held
      jumpQ: false, atkQ: false, heavyQ: false, // edges (consumed)
      qQ: false, wQ: false, eQ: false, rQ: false,
      dashLQ: false, dashRQ: false, // double-tap dash edges (set by input.js)
    };
  }

  /* ========================= FIGHTER ========================= */
  function Fighter(charId, side) {
    var c = NJ.byId(charId);
    this.char = c;
    this.id = charId;
    this.name = c.name;
    this.look = Object.assign({}, c.look);
    this.side = side; // -1 = left, +1 = right
    this.world = null;

    var s = c.stats;
    this.maxHp = Math.round(CFG.MAX_HP * (0.9 + (s.defense - 1) * 0.045));
    this.hp = this.maxHp;
    this.chakra = CFG.MAX_CHAKRA;
    this.ult = 0;
    this.speedMul = 0.82 + (s.speed - 1) * 0.095;
    this.powerMul = 0.85 + (s.power - 1) * 0.085;
    this.defMul = 1.12 - (s.defense - 1) * 0.055;

    this.auraColor = c.look.aura;
    this.cd = { Q: 0, W: 0, E: 0, R: 0 };
    this.input = newInput();
    this.reset(side === -1 ? -CFG.START_GAP : CFG.START_GAP);
  }

  Fighter.prototype.reset = function (xFromCentre) {
    this.x = CFG.W / 2 + xFromCentre;
    this.y = CFG.GROUND;
    this.vx = 0;
    this.vy = 0;
    this.onGround = true;
    this.facing = this.side === -1 ? 1 : -1;
    this.hp = this.maxHp;
    this.chakra = CFG.MAX_CHAKRA;
    this.moving = false;
    this.walkPhase = 0;
    this.idleT = 0;
    this.pose = null;
    this.poseT = 0;
    this.act = null;
    this.hitT = 0;
    this.flash = 0;
    this.invuln = 0;
    this.superArmor = false;
    this.blocking = false;
    this.crouching = false;
    this.ko = false;
    this.buffs = [];
    this.dots = [];
    this.hitbox = null;
    this.cd = { Q: 0, W: 0, E: 0, R: 0 };
    this.input = newInput();
    this.auraOn = false;
    this._dashT = 0; this._pL = false; this._pR = false; this._lLt = -1; this._lRt = -1;
  };

  Fighter.prototype.opp = function () {
    return this.world.opponentOf(this);
  };

  Fighter.prototype.buffMul = function (stat) {
    var m = 1;
    for (var i = 0; i < this.buffs.length; i++) if (this.buffs[i].stat === stat) m *= this.buffs[i].mul;
    return m;
  };
  Fighter.prototype.hasBuff = function (stat) {
    for (var i = 0; i < this.buffs.length; i++) if (this.buffs[i].stat === stat) return true;
    return false;
  };

  Fighter.prototype.canAct = function () {
    return !this.ko && this.hitT <= 0 && !this.act;
  };

  /* -------- main update -------- */
  Fighter.prototype.update = function (dt) {
    var I = this.input;
    this.idleT += dt;
    this.flash = Math.max(0, this.flash - dt * 6);
    if (this.invuln > 0) this.invuln -= dt;
    for (var k in this.cd) if (this.cd[k] > 0) this.cd[k] -= dt;
    // buffs
    for (var b = this.buffs.length - 1; b >= 0; b--) {
      this.buffs[b].t -= dt;
      if (this.buffs[b].t <= 0) this.buffs.splice(b, 1);
    }
    // chakra regen
    this.chakra = clamp(this.chakra + CFG.CHAKRA_REGEN * dt, 0, CFG.MAX_CHAKRA);

    // damage over time (e.g. Amaterasu)
    for (var di = this.dots.length - 1; di >= 0; di--) {
      var dd = this.dots[di];
      if (!this.ko) this.hp -= dd.dps * dt;
      dd.t -= dt;
      if (Math.random() < 0.35) FX.spawn({ x: this.x + rr(-20, 20), y: this.y - rr(20, 150), vy: -rr(40, 120), life: 0.45, r: rr(2, 4), color: dd.color || "#9b5cff" });
      if (dd.t <= 0) this.dots.splice(di, 1);
    }

    this.auraOn = this.ult >= CFG.MAX_ULT || (this.act && this.act.ab && this.act.ab.isUlt) || this.hasBuff("armor") || this.hasBuff("power");

    if (this.ko) {
      this.physics(dt);
      return;
    }

    // hitstun
    if (this.hitT > 0) {
      this.hitT -= dt;
      this.pose = null;
      this.physics(dt);
      return;
    }

    // ----- action in progress -----
    if (this.act) {
      var a = this.act;
      var inRecovery = a.t >= a.startup + a.active;
      var wants = I.left || I.right || I.jumpQ || I.atkQ || I.heavyQ || I.qQ || I.wQ || I.eQ || I.rQ || I.block;
      if (inRecovery && wants && !this.hitbox) {
        // let the player cancel recovery so the game stays responsive
        this.act = null; this.pose = null; this.superArmor = false;
      } else {
        this.tickAction(dt);
        this.physics(dt);
        return;
      }
    }

    // ----- free: read inputs -----
    this.blocking = I.block && this.onGround;
    this.crouching = this.blocking;

    // face opponent when grounded & free
    if (this.onGround && !this.blocking) {
      var o = this.opp();
      this.facing = o.x >= this.x ? 1 : -1;
    }

    // start actions (priority: ult, abilities, heavy, attack)
    if (I.rQ) { I.rQ = false; if (this.startAbility("R")) { this.physics(dt); return; } }
    if (I.qQ) { I.qQ = false; if (this.startAbility("Q")) { this.physics(dt); return; } }
    if (I.wQ) { I.wQ = false; if (this.startAbility("W")) { this.physics(dt); return; } }
    if (I.eQ) { I.eQ = false; if (this.startAbility("E")) { this.physics(dt); return; } }
    if (I.heavyQ) { I.heavyQ = false; this.startBasic(true); this.physics(dt); return; }
    if (I.atkQ) { I.atkQ = false; this.startBasic(false); this.physics(dt); return; }

    // dash (double-tap is detected in input.js -> reliable edge)
    if (I.dashLQ) { I.dashLQ = false; this.vx = -CFG.DASH_SPEED * 1.3; this._dashT = 0.16; FX.burst(this.x, this.y, 7, "#dfe6f0", 180, { life: 0.25 }); }
    if (I.dashRQ) { I.dashRQ = false; this.vx = CFG.DASH_SPEED * 1.3; this._dashT = 0.16; FX.burst(this.x, this.y, 7, "#dfe6f0", 180, { life: 0.25 }); }

    // movement
    this.moving = false;
    if (!this.blocking) {
      if (this._dashT > 0) {
        this._dashT -= dt; this.moving = true; // ride the dash burst
      } else {
        var sp = CFG.WALK * this.speedMul * this.buffMul("speed");
        if (I.left) { this.vx = -sp * (this.onGround ? 1 : 0.75); this.moving = true; }
        else if (I.right) { this.vx = sp * (this.onGround ? 1 : 0.75); this.moving = true; }
        else if (this.onGround) this.vx *= 0.55;
      }
      if (I.jumpQ && this.onGround) { I.jumpQ = false; this.vy = -CFG.JUMP_V; this.onGround = false; FX.burst(this.x, this.y, 6, "#c9b89a", 180, { up: 40, life: 0.3 }); }
    } else {
      this.vx *= 0.5;
    }
    I.jumpQ = false;

    // walk animation phase
    if (this.moving && this.onGround) this.walkPhase += dt * 11; else this.walkPhase *= 0.8;
    this.animT = this.idleT;

    this.physics(dt);
  };

  Fighter.prototype.physics = function (dt) {
    // gravity
    if (!this.onGround) this.vy += CFG.GRAV * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // ground
    if (this.y >= CFG.GROUND) {
      if (!this.onGround && this.vy > 200) FX.burst(this.x, CFG.GROUND, 8, "#c9b89a", 160, { life: 0.3 });
      this.y = CFG.GROUND;
      this.vy = 0;
      if (!this.onGround) {
        this.onGround = true;
        // landing from launch keeps a little stun
        if (this.hitT > 0.01) this.hitT = Math.min(this.hitT, 0.12);
      }
      this.onGround = true;
    } else {
      this.onGround = false;
    }
    // air friction
    if (!this.onGround) this.vx *= 0.995; else if (!this.moving && !this.act) this.vx *= Math.pow(0.02, dt);
    // walls
    if (this.x < CFG.WALL_L) { this.x = CFG.WALL_L; if (this.vx < 0) this.vx = 0; }
    if (this.x > CFG.WALL_R) { this.x = CFG.WALL_R; if (this.vx > 0) this.vx = 0; }
  };

  /* -------- basic taijutsu -------- */
  Fighter.prototype.startBasic = function (heavy) {
    var step = this._comboStep || 0;
    var data, pose;
    if (heavy) {
      data = NJ.BASIC.heavy; pose = "uppercut"; this._comboStep = 0;
    } else {
      data = NJ.BASIC.light[step];
      pose = step === 2 ? "uppercut" : "punch";
      this._comboStep = (step + 1) % 3;
      this._comboWindow = 0.55;
    }
    var su = data.startup * 0.7, rec = data.recovery * 0.58;
    this.act = {
      kind: "basic", ab: null, type: "melee", pose: pose,
      t: 0, startup: su, active: data.active, recovery: rec,
      dur: su + data.active + rec, fired: false,
      data: { dmg: data.dmg, reach: data.reach, h: data.h, kb: data.kb, launch: data.launch, hits: 1, step: data.step },
      lockFace: this.facing,
    };
  };

  /* -------- abilities -------- */
  Fighter.prototype.startAbility = function (key) {
    var ab = this.char.abilities[key];
    if (!ab) return false;
    if (this.cd[key] > 0) return false;
    if (ab.isUlt) {
      if (this.ult < CFG.MAX_ULT) return false;
    } else if (this.chakra < ab.cost) return false;

    // pay
    if (ab.isUlt) this.ult = 0; else this.chakra -= ab.cost;
    this.cd[key] = (ab.cd || 0) * 0.72;

    var pose = this.posFor(ab);
    // Snappier: shorter windups/recoveries than the authored values.
    var startup = (ab.startup || 0.12) * 0.6;
    var active = ab.active || 0.1;
    var recovery = (ab.recovery || 0.3) * 0.55;
    this.act = {
      kind: "ability", ab: ab, type: ab.type, pose: pose,
      t: 0, startup: startup, active: active, recovery: recovery,
      dur: startup + active + recovery, fired: false, firedShots: 0, subT: 0, step: 0,
      data: {}, lockFace: this.facing,
    };
    // casting flare
    if (ab.type === "projectile" || ab.type === "buff" || ab.type === "heal") {
      FX.spawn({ x: this.x + this.facing * 24, y: this.y - 120, life: 0.3, r: 10, color: ab.fx.c1 });
    }
    return true;
  };

  Fighter.prototype.posFor = function (ab) {
    switch (ab.type) {
      case "dash": return "dash";
      case "teleport": return "dash";
      case "push": return "push";
      case "pull": return "pull";
      case "buff":
      case "heal":
      case "projectile": return "cast";
      case "counter": return "dash";
      case "aoe": return ab.where === "self" ? "cast" : "smash";
      case "melee":
        if (ab.antiair || (ab.launch >= 500 && (ab.h || 0) >= 240)) return "uppercut";
        if (this.look.accessory === "sword" || this.look.accessory === "swords") return "slash";
        if ((ab.fx && ab.fx.fam === "impact") || (ab.fx && ab.fx.fam === "wood")) return "smash";
        return "punch";
      default: return "punch";
    }
  };

  /* -------- action timeline -------- */
  Fighter.prototype.tickAction = function (dt) {
    var a = this.act;
    a.t += dt;
    this.pose = a.pose;
    this.poseT = clamp(a.t / a.dur, 0, 1);
    this.facing = a.lockFace;
    this.blocking = false;

    // trigger at end of startup
    if (!a.fired && a.t >= a.startup) {
      a.fired = true;
      this.fireAction();
    }
    // keep an active melee hitbox glued to us
    if (this.hitbox) {
      this.hitbox.t += dt;
      if (this.hitbox.step && this.onGround) {
        this.x += this.facing * this.hitbox.step * dt;
      }
      this.hitbox.x = this.x + this.facing * (this.hitbox.off);
      this.hitbox.y = this.y - (this.hitbox.h * 0.5) - 20;
      this.resolveHitbox();
      if (this.hitbox.t >= this.hitbox.dur) this.hitbox = null;
    }
    // multi-shot projectiles / multi-hit teleport
    if (a.fired) this.fireRepeat(dt);

    if (a.t >= a.dur) {
      this.act = null;
      this.pose = null;
      this.superArmor = false;
      this.hitbox = null;
    }
  };

  Fighter.prototype.fireAction = function () {
    var a = this.act, ab = a.ab, w = this.world;
    var d = a.kind === "basic" ? a.data : ab;
    var pow = this.powerMul;
    var hx = this.x + this.facing * 26, hy = this.y - 150;

    switch (a.type) {
      case "melee": {
        // open an attached hitbox
        var reach = d.reach || 110;
        this.hitbox = {
          off: reach * 0.5, w: reach, h: d.h || 180,
          dmg: d.dmg * pow, kb: d.kb || 200, launch: d.launch || 0,
          hits: d.hits || 1, got: 0, cool: 0, interval: (d.active || 0.1) / ((d.hits || 1)),
          step: d.step || 0, t: 0, dur: (ab && ab.active) || (a.active) || 0.12, x: hx, y: hy,
          unblockable: ab && ab.where === undefined && false, hitList: [],
        };
        if (ab && ab.armor) this.superArmor = true;
        // visual slash
        w.spawnEffect({ kind: "slash", owner: this, p0: 0, life: (ab && ab.active) || a.active || 0.14, reach: reach, h: d.h || 180, c1: (ab ? ab.fx.c1 : "#ffffff"), c2: (ab ? ab.fx.c2 : "#dfe6f0") });
        FX.burst(hx + this.facing * reach * 0.4, hy + 20, 4, ab ? ab.fx.c1 : "#fff", 120, { life: 0.25 });
        break;
      }
      case "dash": {
        this.vx = this.facing * (ab.dashSpeed || 1000);
        if (ab.invuln) this.invuln = (ab.dashTime || 0.16) + 0.04;
        if (ab.armor) this.superArmor = true;
        this.hitbox = {
          off: 40, w: ab.reach || 100, h: 200, dmg: ab.dmg * pow, kb: ab.kb || 300, launch: ab.launch || 0,
          hits: ab.hits || 1, got: 0, cool: 0, interval: 0.07, step: 0, t: 0, dur: ab.dashTime || 0.16, x: hx, y: hy, hitList: [],
          onHit: ab.recoil ? null : null,
        };
        a.dashLeft = ab.dashTime || 0.16;
        a.recoil = ab.recoil || 0;
        a.grab = ab.grab;
        w.spawnEffect({ kind: "dashtrail", owner: this, life: ab.dashTime || 0.16, color: ab.fx.c1, fam: ab.fx.fam });
        FX.burst(this.x, this.y, 8, ab.fx.c1, 200, { life: 0.3 });
        break;
      }
      case "projectile": {
        this.spawnShot(ab, 0);
        a.firedShots = 1;
        break;
      }
      case "teleport": {
        this.doBlink(ab);
        a.step = 1;
        a.subT = 0;
        break;
      }
      case "buff": {
        var mul = ab.stat === "armor" ? (1 - (ab.amount || 0.5)) : (1 + (ab.amount || 0.3));
        this.buffs.push({ stat: ab.stat, mul: mul, t: ab.duration || 5 });
        FX.burst(this.x, this.y - 90, 20, ab.fx.c1, 220, { up: 60, life: 0.6 });
        w.spawnEffect({ kind: "aura", owner: this, life: 0.6, color: ab.fx.c1, r: 90 });
        break;
      }
      case "heal": {
        this.hp = clamp(this.hp + ab.amount, 0, this.maxHp);
        for (var i = 0; i < 24; i++) FX.spawn({ x: this.x + rr(-30, 30), y: this.y - rr(0, 20), vy: -rr(120, 260), life: rr(0.5, 1), r: rr(2, 5), color: ab.fx.c1, shape: "dot" });
        w.spawnEffect({ kind: "aura", owner: this, life: 0.8, color: ab.fx.c1, r: 80 });
        break;
      }
      case "push": {
        var o = this.opp();
        w.spawnEffect({ kind: "shock", x: this.x, y: this.y - 120, life: 0.4, radius: ab.radius, c1: ab.fx.c1, c2: ab.fx.c2 });
        FX.addShake(10);
        if (Math.abs(o.x - this.x) <= ab.radius) {
          w.hit(this, o, { dmg: ab.dmg * pow, kb: ab.kb, launch: ab.launch || 60, dir: o.x >= this.x ? 1 : -1 });
        }
        break;
      }
      case "pull": {
        var op = this.opp();
        w.spawnEffect({ kind: "pull", owner: this, target: op, life: 0.35, c1: ab.fx.c1, c2: ab.fx.c2 });
        if (Math.abs(op.x - this.x) <= ab.range && op.invuln <= 0) {
          var dir = this.x >= op.x ? 1 : -1;
          op.vx = dir * 900;
          op.hitT = Math.max(op.hitT, 0.35);
          op.pose = null;
          op.act = null;
          op.hitbox = null;
          if (ab.dmg) w.hit(this, op, { dmg: ab.dmg * pow, kb: 0, launch: 0, noStun: true, dir: dir });
        }
        break;
      }
      case "counter": {
        this.invuln = Math.max(this.invuln, ab.duration || 0.5);
        var mv = ab.move || 0;
        if (mv < 0) this.vx = -this.facing * Math.abs(mv) * 6; // retreat
        else if (mv > 0) this.vx = this.facing * mv * 6; // advance
        w.spawnEffect({ kind: "blink", x: this.x, y: this.y - 120, life: 0.3, c1: ab.fx.c1, c2: ab.fx.c2 });
        if (ab.riposte) {
          var t2 = this.opp();
          // small damage pulse if close
          if (Math.abs(t2.x - this.x) < 160) w.hit(this, t2, { dmg: ab.dmg * pow, kb: 300, launch: 0, dir: t2.x >= this.x ? 1 : -1 });
        }
        break;
      }
      case "aoe": {
        this.beginAoe(ab);
        break;
      }
    }
  };

  // repeated firing during the action (multi-shot projectiles, raijin barrage)
  Fighter.prototype.fireRepeat = function (dt) {
    var a = this.act, ab = a.ab;
    if (!ab) return;
    if (a.type === "projectile" && ab.count && ab.count > 1) {
      a.subT += dt;
      var gap = ab.delayShots || 0.0;
      if (gap > 0) {
        while (a.firedShots < ab.count && a.subT >= gap * a.firedShots) {
          this.spawnShot(ab, a.firedShots);
          a.firedShots++;
        }
      } else if (a.firedShots < ab.count) {
        // fired all as a spread already? handle spread here on first fire
        for (var i = 1; i < ab.count; i++) this.spawnShot(ab, i);
        a.firedShots = ab.count;
      }
    }
    if (a.type === "teleport" && ab.hits && ab.hits > 1) {
      a.subT += dt;
      var step = ab.hits;
      var per = (a.dur - a.startup - 0.1) / step;
      if (a.step < step && a.subT >= per) {
        a.subT = 0;
        this.doBlink(ab, true);
        a.step++;
      }
    }
    if (a.type === "dash") {
      a.dashLeft -= dt;
      if (a.dashLeft <= 0 && !a._dashDone) {
        a._dashDone = true;
        this.vx *= 0.3;
        if (a.recoil) { this.hp = clamp(this.hp - a.recoil, 1, this.maxHp); this.flash = 1; FX.addShake(8); }
      }
    }
  };

  Fighter.prototype.spawnShot = function (ab, idx) {
    var count = ab.count || 1;
    var spread = ab.spread || 0;
    var ang = 0;
    if (count > 1 && spread > 0) ang = (idx / (count - 1) - 0.5) * spread;
    var sp = ab.speed || 600;
    var vx = this.facing * Math.cos(ang) * sp;
    var vy = Math.sin(ang) * sp - (ab.arc ? 200 : 0);
    this.world.spawnProjectile(this, ab, {
      x: this.x + this.facing * 30, y: this.y - 150,
      vx: vx, vy: vy, r: ab.size || 24,
      dmg: ab.dmg * this.powerMul, kb: ab.kb || 150, launch: ab.launch || 0,
      life: ab.life || 1.4, pierce: ab.pierce, homing: ab.homing || 0,
      dot: ab.dot || 0, stun: ab.stun || 0, grav: ab.grav || (ab.arc ? 500 : 0),
    });
  };

  Fighter.prototype.doBlink = function (ab, isRepeat) {
    var o = this.opp();
    var side = (o.x >= this.x) ? 1 : -1;
    if (isRepeat) side = Math.random() < 0.5 ? 1 : -1;
    this.x = clamp(o.x - side * (ab.offset || 90), CFG.WALL_L, CFG.WALL_R);
    this.facing = o.x >= this.x ? 1 : -1;
    this.invuln = Math.max(this.invuln, 0.12);
    this.world.spawnEffect({ kind: "blink", x: this.x, y: this.y - 120, life: 0.28, c1: ab.fx.c1, c2: ab.fx.c2 });
    // strike — split damage across the barrage so the total matches ab.dmg
    var parts = ab.hits && ab.hits > 1 ? ab.hits : 1;
    if (Math.abs(o.x - this.x) < (ab.offset || 90) + 70 && o.invuln <= 0) {
      this.world.hit(this, o, { dmg: (ab.dmg * this.powerMul) / parts, kb: ab.kb, launch: ab.launch || 0, dir: this.facing });
    }
  };

  Fighter.prototype.beginAoe = function (ab) {
    var o = this.opp();
    var cx;
    if (ab.where === "self") cx = this.x;
    else if (ab.where === "target") cx = o.x;
    else if (ab.where === "fullscreen") cx = CFG.W / 2;
    else cx = this.x + this.facing * ((ab.radius || 180) * 0.4 + 70); // front
    var self = this;
    this.world.spawnEffect({
      kind: "aoe", x: cx, y: CFG.GROUND, life: (ab.delay || 0.4) + 0.35,
      delay: ab.delay || 0.4, radius: ab.radius || 180, fx: ab.fx, where: ab.where,
      onHit: function () {
        FX.addShake(16);
        var fs = ab.where === "fullscreen";
        if (fs || Math.abs(o.x - cx) <= (ab.radius || 180)) {
          var dir = ab.pull ? (self.x >= o.x ? 1 : -1) : (o.x >= cx ? 1 : -1);
          self.world.hit(self, o, { dmg: ab.dmg * self.powerMul, kb: ab.kb || 300, launch: ab.launch || 0, dir: dir, crush: ab.crush });
        }
      },
    });
  };

  Fighter.prototype.resolveHitbox = function () {
    var hb = this.hitbox;
    if (!hb) return;
    if (hb.cool > 0) { hb.cool -= 1 / 60; return; }
    if (hb.got >= hb.hits) return;
    var o = this.opp();
    // overlap: horizontal reach in facing dir + vertical band
    var dx = (o.x - hb.x) * this.facing;
    var within = dx > -hb.w * 0.5 && dx < hb.w * 0.6;
    var dyOk = Math.abs((o.y - 130) - hb.y) < (hb.h * 0.5 + 70);
    if (within && dyOk && o.invuln <= 0) {
      var ok = this.world.hit(this, o, { dmg: hb.dmg, kb: hb.kb, launch: hb.launch, dir: this.facing, unblockable: hb.unblockable });
      if (ok !== false) { hb.got++; hb.cool = hb.interval; }
    }
  };

  /* -------- draw -------- */
  Fighter.prototype.draw = function (ctx) {
    FX.drawNinja(ctx, this, this.ko ? 0.9 : 1);
  };

  /* ========================= PROJECTILE ========================= */
  function Projectile(owner, ab, o) {
    this.owner = owner;
    this.world = owner.world;
    this.x = o.x; this.y = o.y; this.vx = o.vx; this.vy = o.vy;
    this.r = o.r; this.dmg = o.dmg; this.kb = o.kb; this.launch = o.launch;
    this.life = o.life; this.max = o.life; this.pierce = o.pierce; this.homing = o.homing;
    this.dot = o.dot; this.stun = o.stun; this.grav = o.grav || 0;
    this.fx = ab.fx; this.facing = owner.facing; this.age = 0; this.dead = false;
    this.spin = 1; this.hitList = [];
  }
  Projectile.prototype.update = function (dt) {
    this.age += dt; this.life -= dt;
    if (this.homing) {
      var o = this.owner.opp();
      var tx = o.x, ty = o.y - 140;
      var ca = Math.atan2(this.vy, this.vx);
      var ta = Math.atan2(ty - this.y, tx - this.x);
      var diff = Math.atan2(Math.sin(ta - ca), Math.cos(ta - ca));
      var na = ca + clamp(diff, -this.homing * 6 * dt * 10, this.homing * 6 * dt * 10);
      var sp = Math.hypot(this.vx, this.vy);
      this.vx = Math.cos(na) * sp; this.vy = Math.sin(na) * sp;
    }
    this.vy += this.grav * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.x < CFG.WALL_L - 60 || this.x > CFG.WALL_R + 60 || this.y > CFG.GROUND + 10 || this.life <= 0) {
      this.dead = true;
      return;
    }
    // trail
    if (this.fx.fam === "ball" || this.fx.fam === "bijudama")
      FX.spawn({ x: this.x - this.vx * 0.01, y: this.y - this.vy * 0.01, life: 0.25, r: this.r * 0.35, color: this.fx.c2, drag: 0.9 });
    // collision
    var fs = this.world.fighters;
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      if (f === this.owner || f.ko) continue;
      if (this.hitList.indexOf(f) >= 0) continue;
      var dx = f.x - this.x, dy = (f.y - 140) - this.y;
      if (Math.abs(dx) < this.r + 46 && Math.abs(dy) < this.r + 92) {
        if (f.invuln > 0) { if (!this.pierce) { this.dead = true; } return; }
        var ok = this.world.hit(this.owner, f, { dmg: this.dmg, kb: this.kb, launch: this.launch, stun: this.stun, dot: this.dot, dir: this.vx >= 0 ? 1 : -1 });
        if (ok !== false) {
          this.hitList.push(f);
          if (!this.pierce) { this.dead = true; this.burst(); return; }
        }
      }
    }
  };
  Projectile.prototype.burst = function () {
    FX.burst(this.x, this.y, 14, this.fx.c2, 280, { life: 0.4, r: 5 });
  };
  Projectile.prototype.draw = function (ctx) {
    FX.drawEntity(ctx, this, this.age);
  };

  /* ========================= EFFECT ========================= */
  // Non-damaging visuals + area telegraphs. kind drives the drawer.
  function Effect(o) {
    Object.assign(this, o);
    this.age = 0; this.dead = false; this.fired = false;
    this.max = o.life;
  }
  Effect.prototype.update = function (dt) {
    this.age += dt;
    var p = this.age / this.max;
    if (this.kind === "aoe") {
      if (this.where === "target" && this.owner) { /* locked at spawn */ }
      if (!this.fired && this.age >= this.delay) {
        this.fired = true;
        if (this.onHit) this.onHit();
        NJ.FX.burst(this.x, this.y - 40, 26, this.fx.c2, 360, { up: 120, life: 0.6, r: 6 });
      }
    }
    if (this.kind === "pull" && this.target) { this.tx = this.target.x; this.ty = this.target.y - 130; }
    if (p >= 1) this.dead = true;
  };
  Effect.prototype.draw = function (ctx) {
    var p = clamp(this.age / this.max, 0, 1);
    var FXx = NJ.FX;
    switch (this.kind) {
      case "slash": {
        var o = this.owner;
        FXx.drawSlash(ctx, o.x, o.y, o.facing, p, this.reach, this.h, this.c1, this.c2);
        break;
      }
      case "shock":
        FXx.drawShock(ctx, this.x, this.y, p, this.radius, this.c1, this.c2);
        break;
      case "blink":
        FXx.drawBlink(ctx, this.x, this.y, p, this.c1, this.c2);
        break;
      case "aura": {
        var oo = this.owner;
        ctx.globalAlpha = (1 - p) * 0.8;
        FXx.glow(ctx, oo.x, oo.y - 120, this.r * (0.6 + p * 0.8), this.color, 0.5);
        ctx.globalAlpha = 1;
        break;
      }
      case "dashtrail": {
        var d = this.owner;
        ctx.globalAlpha = (1 - p) * 0.5;
        FXx.drawGhostFigure(ctx, d.x - d.facing * 30, d.y, d.facing, this.color, 0.4 * (1 - p));
        ctx.globalAlpha = 1;
        break;
      }
      case "pull": {
        var fx1 = this.owner;
        ctx.strokeStyle = FXx.rgba(this.c2, 1 - p); ctx.lineWidth = 3;
        var tx = this.tx || (this.target ? this.target.x : this.x);
        var ty = this.ty || (this.target ? this.target.y - 130 : this.y);
        for (var i = 0; i < 6; i++) {
          var q = (i / 6 + p) % 1;
          ctx.globalAlpha = 1 - p;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(FXx.lerp(tx, fx1.x, q), FXx.lerp(ty, fx1.y - 120, q));
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        break;
      }
      case "aoe": {
        if (!this.fired) {
          FXx.drawTelegraph(ctx, this.x, this.y, this.radius, this.age / this.delay, this.fx.c2);
        } else {
          var k = clamp((this.age - this.delay) / 0.35, 0, 1);
          // burst drawn via the entity family at the centre
          var fake = { x: this.x, y: this.y - 60 - k * 20, r: this.radius * (0.4 + k * 0.5), fx: this.fx, age: this.age, vx: 0, vy: 0, facing: 1, spin: 1 };
          ctx.globalAlpha = 1 - k;
          FXx.drawEntity(ctx, fake, this.age);
          FXx.drawShock(ctx, this.x, this.y - 40, k, this.radius, this.fx.c2, "#ffffff");
          ctx.globalAlpha = 1;
        }
        break;
      }
    }
  };

  NJ.Fighter = Fighter;
  NJ.Projectile = Projectile;
  NJ.Effect = Effect;
})((window.NJ = window.NJ || {}));
