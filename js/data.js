/* ============================================================
   Shinobi Clash — data.js
   Global config, balance, difficulty presets, and the roster.

   Separation of concerns:
     - ability.type  = MECHANIC (how it behaves; executed by fighter.js)
     - ability.fx    = LOOK     (how it is drawn; rendered by fx.js)
   This lets ~15 fighters x 4 abilities reuse a small engine.
   ============================================================ */
(function (NJ) {
  "use strict";

  NJ.CFG = {
    W: 1280,
    H: 720,
    GROUND: 612, // y of the floor (feet rest here)
    GRAV: 2300, // px/s^2
    WALL_L: 70,
    WALL_R: 1210,
    START_GAP: 300, // starting distance from centre
    MAX_HP: 1000,
    MAX_CHAKRA: 100,
    CHAKRA_REGEN: 9.5, // per second
    MAX_ULT: 100,
    ULT_GAIN_DEAL: 0.085, // meter per point of damage dealt
    ULT_GAIN_TAKE: 0.05, // meter per point of damage taken
    ROUND_TIME: 75,
    ROUNDS_TO_WIN: 2,
    WALK: 330, // base walk speed px/s
    DASH_SPEED: 820,
    DASH_TIME: 0.2,
    JUMP_V: 1080,
    FIGHTER_W: 70, // body half-handled in collision
    HIT_W: 96, // body hurtbox width
    HIT_H: 180,
    GUARD_MULT: 0.18, // damage taken while blocking
    CHIP: 0.04, // chip damage through block (fraction)
    COMBO_DECAY: 1.1, // seconds before a combo counter resets
    FScale: 1.28, // visual scale of the fighter figure
  };

  // Basic taijutsu (free). A light auto-combo and a heavy launcher.
  NJ.BASIC = {
    light: [
      { dmg: 42, reach: 96, h: 150, startup: 0.07, active: 0.08, recovery: 0.17, kb: 150, launch: 0, step: 60 },
      { dmg: 46, reach: 100, h: 150, startup: 0.07, active: 0.08, recovery: 0.19, kb: 180, launch: 0, step: 66 },
      { dmg: 78, reach: 118, h: 160, startup: 0.1, active: 0.1, recovery: 0.34, kb: 520, launch: 260, step: 90 },
    ],
    heavy: { dmg: 88, reach: 120, h: 200, startup: 0.18, active: 0.1, recovery: 0.42, kb: 300, launch: 620, step: 40 },
  };

  NJ.DIFF = {
    genin: { react: 0.42, aggro: 0.5, block: 0.22, jutsu: 0.35, ult: 0.4, retreat: 0.4, label: "Genin" },
    chunin: { react: 0.26, aggro: 0.68, block: 0.42, jutsu: 0.58, ult: 0.7, retreat: 0.45, label: "Chūnin" },
    jonin: { react: 0.15, aggro: 0.82, block: 0.6, jutsu: 0.72, ult: 0.9, retreat: 0.5, label: "Jōnin" },
    kage: { react: 0.08, aggro: 0.92, block: 0.74, jutsu: 0.85, ult: 1.0, retreat: 0.55, label: "Kage" },
  };

  // Helper to keep ability literals short.
  function fx(fam, c1, c2, s) {
    return { fam: fam, c1: c1, c2: c2 || c1, s: s || 1 };
  }

  /* ---------------------------------------------------------------
     ROSTER
     stats: 1..5 ratings (shown as bars; also scale real values)
     look:  parameters for the procedural ninja renderer (fx.js)
     --------------------------------------------------------------- */
  NJ.ROSTER = [
    {
      id: "naruto",
      name: "Naruto",
      title: "Nine-Tails Chakra Mode",
      stats: { power: 4, speed: 4, range: 3, defense: 4 },
      look: {
        skin: "#f3c79e", outfit: "#ffb02e", outfit2: "#1a1d26", trim: "#e8482b",
        hair: "#ffd84d", hairStyle: "spiky", band: "leaf", bandColor: "#2b4a8b",
        eyes: "sage", aura: "#ffcf4a", accessory: "cloak", marks: "whisker",
      },
      abilities: {
        Q: { key: "Q", name: "Rasengan", type: "dash", cost: 26, cd: 3, dmg: 120, dashSpeed: 1040, dashTime: 0.17, reach: 110, kb: 560, launch: 120, invuln: true, startup: 0.05, recovery: 0.3, fx: fx("ball", "#6fd0ff", "#eaf7ff", 1.1), desc: "Dash in with a spiralling chakra sphere." },
        W: { key: "W", name: "Shadow Clones", type: "melee", cost: 24, cd: 4, dmg: 150, reach: 150, h: 200, hits: 4, kb: 300, launch: 180, startup: 0.14, active: 0.3, recovery: 0.3, step: 70, fx: fx("clone", "#ffb02e", "#1a1d26", 1), desc: "A swarm of clones hammers a wide area." },
        E: { key: "E", name: "Rasenshuriken", type: "projectile", cost: 34, cd: 5, dmg: 170, size: 42, speed: 760, life: 1.3, kb: 360, launch: 80, startup: 0.2, recovery: 0.34, fx: fx("wind", "#bfeaff", "#ffffff", 1.3), desc: "Hurl a screaming blade of wind chakra." },
        R: { key: "R", name: "Tailed-Beast Bomb", type: "aoe", isUlt: true, ultCost: 100, where: "front", radius: 300, dmg: 360, delay: 0.5, kb: 900, launch: 420, startup: 0.5, recovery: 0.7, fx: fx("bijudama", "#111318", "#ff5a2b", 1.6), desc: "Kurama fires a condensed bijū bomb that detonates the field." },
      },
    },
    {
      id: "sasuke",
      name: "Sasuke",
      title: "Rinnegan Avenger",
      stats: { power: 4, speed: 4, range: 4, defense: 3 },
      look: {
        skin: "#f0cda8", outfit: "#2b2f3a", outfit2: "#5b3a86", trim: "#8f6fc0",
        hair: "#16181f", hairStyle: "ducktail", band: "slash", bandColor: "#2b2f3a",
        eyes: "rinnesharingan", aura: "#7a4bd0", accessory: "sword", marks: "none",
      },
      abilities: {
        Q: { key: "Q", name: "Chidori", type: "dash", cost: 26, cd: 2.8, dmg: 118, dashSpeed: 1180, dashTime: 0.15, reach: 108, kb: 420, launch: 90, invuln: true, startup: 0.05, recovery: 0.3, fx: fx("lightning", "#cfe9ff", "#ffffff", 1), desc: "A lightning-blade dash that pierces guard poorly but fast." },
        W: { key: "W", name: "Great Fireball", type: "projectile", cost: 24, cd: 3.2, dmg: 110, size: 54, speed: 560, life: 1.5, kb: 260, startup: 0.2, recovery: 0.3, fx: fx("fire", "#ff7a1a", "#ffd23f", 1.4), desc: "Breathe a rolling ball of flame." },
        E: { key: "E", name: "Amaterasu", type: "projectile", cost: 32, cd: 5.5, dmg: 95, size: 34, speed: 420, life: 2.2, homing: 0.08, pierce: true, kb: 120, dot: 14, startup: 0.22, recovery: 0.3, fx: fx("fire", "#1a1030", "#9b5cff", 1), desc: "Slow black flames that home and burn over time." },
        R: { key: "R", name: "Susano'o — Indra's Arrow", type: "projectile", isUlt: true, ultCost: 100, dmg: 330, size: 60, speed: 1500, life: 1.0, pierce: true, kb: 700, launch: 200, startup: 0.55, recovery: 0.6, fx: fx("construct", "#7a4bd0", "#d9c2ff", 1.6), desc: "The perfect Susano'o looses an arrow of lightning across the arena." },
      },
    },
    {
      id: "kakashi",
      name: "Kakashi",
      title: "The Copy Ninja",
      stats: { power: 3, speed: 4, range: 3, defense: 3 },
      look: {
        skin: "#f1c9a5", outfit: "#2f3540", outfit2: "#12632f", trim: "#1b6fb3",
        hair: "#d7dbe3", hairStyle: "silver_up", band: "slant", bandColor: "#2b4a8b",
        eyes: "mangekyo", aura: "#9fd6ff", accessory: "mask", marks: "none",
      },
      abilities: {
        Q: { key: "Q", name: "Lightning Blade", type: "dash", cost: 25, cd: 3, dmg: 112, dashSpeed: 1120, dashTime: 0.16, reach: 106, kb: 400, launch: 80, invuln: true, startup: 0.05, recovery: 0.32, fx: fx("lightning", "#bfe3ff", "#ffffff", 1), desc: "The original Chidori — a clean piercing dash." },
        W: { key: "W", name: "Water Dragon", type: "projectile", cost: 26, cd: 3.4, dmg: 120, size: 58, speed: 640, life: 1.4, kb: 420, launch: 60, startup: 0.22, recovery: 0.32, fx: fx("water", "#2f8fd6", "#bfe9ff", 1.4), desc: "A coiling dragon of water surges forward." },
        E: { key: "E", name: "Kamui", type: "counter", cost: 28, cd: 6, dmg: 0, duration: 0.55, invuln: true, move: -220, startup: 0.04, recovery: 0.2, fx: fx("blink", "#9b5cff", "#2a0b4a", 1), desc: "Warp space to phase through an attack and reposition." },
        R: { key: "R", name: "Kamui Double Susano'o", type: "melee", isUlt: true, ultCost: 100, dmg: 320, reach: 180, h: 260, hits: 5, kb: 760, launch: 360, startup: 0.4, active: 0.4, recovery: 0.6, step: 120, fx: fx("construct", "#9fd6ff", "#e7f4ff", 1.6), desc: "A twin-Mangekyō Susano'o batters the foe into another dimension." },
      },
    },
    {
      id: "madara",
      name: "Madara",
      title: "Ghost of the Uchiha",
      stats: { power: 5, speed: 3, range: 4, defense: 5 },
      look: {
        skin: "#e9c39a", outfit: "#3a2b4a", outfit2: "#6b1f2a", trim: "#9a7fc0",
        hair: "#15151c", hairStyle: "long", band: "none", bandColor: "#2b2f3a",
        eyes: "rinnegan", aura: "#8f6fd6", accessory: "armor", marks: "none",
      },
      abilities: {
        Q: { key: "Q", name: "Susano'o Slash", type: "melee", cost: 26, cd: 3, dmg: 135, reach: 196, h: 240, hits: 1, kb: 560, launch: 120, startup: 0.18, active: 0.14, recovery: 0.34, step: 50, fx: fx("blade", "#8f6fd6", "#e7dcff", 1.6), desc: "A giant ethereal blade carves the space ahead." },
        W: { key: "W", name: "Flame Dragon Bombs", type: "projectile", cost: 28, cd: 3.6, dmg: 70, size: 30, speed: 600, life: 1.4, count: 3, spread: 0.26, kb: 220, startup: 0.2, recovery: 0.34, fx: fx("fire", "#ff5a2b", "#ffd23f", 1), desc: "A volley of three fire-dragon heads." },
        E: { key: "E", name: "Wood Dragon Bind", type: "pull", cost: 26, cd: 5, dmg: 60, range: 560, kb: 0, startup: 0.2, recovery: 0.3, fx: fx("wood", "#7a5a2e", "#b78b4a", 1.2), desc: "Snaking wood drags the enemy into range." },
        R: { key: "R", name: "Tengai Shinsei", type: "aoe", isUlt: true, ultCost: 100, where: "target", radius: 260, dmg: 380, delay: 0.85, kb: 820, launch: 480, startup: 0.5, recovery: 0.8, fx: fx("meteor", "#7a3a1a", "#ff7a1a", 1.8), desc: "Pull a meteor from the sky onto the enemy's head." },
      },
    },
    {
      id: "obito",
      name: "Obito",
      title: "Ten-Tails Jinchūriki",
      stats: { power: 5, speed: 3, range: 4, defense: 4 },
      look: {
        skin: "#e7c49c", outfit: "#20242e", outfit2: "#3a7d5a", trim: "#8fe0c0",
        hair: "#15151c", hairStyle: "spikyLong", band: "none", bandColor: "#2b2f3a",
        eyes: "rinnesharingan", aura: "#58e0b0", accessory: "cloak", marks: "tentail",
      },
      abilities: {
        Q: { key: "Q", name: "Phase Strike", type: "teleport", cost: 26, cd: 3.2, dmg: 120, offset: 96, kb: 440, launch: 160, invuln: true, startup: 0.12, recovery: 0.34, fx: fx("blink", "#58e0b0", "#0b2a20", 1.1), desc: "Phase out, reappear beside the foe and strike." },
        W: { key: "W", name: "Truth-Seeking Orbs", type: "projectile", cost: 28, cd: 3.4, dmg: 80, size: 26, speed: 540, life: 1.6, count: 3, spread: 0.0, delayShots: 0.12, kb: 220, startup: 0.16, recovery: 0.3, fx: fx("ball", "#0d0d12", "#5a5a66", 0.9), desc: "Launch a line of black spheres that erase defence." },
        E: { key: "E", name: "Gudōdama Staff", type: "melee", cost: 24, cd: 3.2, dmg: 128, reach: 220, h: 220, hits: 1, kb: 520, launch: 220, startup: 0.2, active: 0.12, recovery: 0.34, step: 60, fx: fx("construct", "#2a2a33", "#58e0b0", 1.3), desc: "Sweep a long staff of condensed chakra." },
        R: { key: "R", name: "Ten-Tails Rampage", type: "aoe", isUlt: true, ultCost: 100, where: "front", radius: 320, dmg: 370, delay: 0.5, kb: 860, launch: 420, startup: 0.5, recovery: 0.7, fx: fx("construct", "#2fae86", "#d9fff2", 1.7), desc: "The beast's avatar crashes down across the field." },
      },
    },
    {
      id: "guy",
      name: "Might Guy",
      title: "Eighth Gate Open",
      stats: { power: 5, speed: 5, range: 2, defense: 2 },
      look: {
        skin: "#f0c49a", outfit: "#1f8f3a", outfit2: "#1a6f2e", trim: "#e8482b",
        hair: "#111318", hairStyle: "bowl", band: "none", bandColor: "#1f8f3a",
        eyes: "gate", aura: "#ff4d3d", accessory: "scarf", marks: "none",
      },
      abilities: {
        Q: { key: "Q", name: "Leaf Hurricane", type: "melee", cost: 20, cd: 2.2, dmg: 96, reach: 118, h: 200, hits: 2, kb: 360, launch: 120, startup: 0.08, active: 0.14, recovery: 0.24, step: 110, fx: fx("leaf", "#6fe06f", "#eafff0", 1), desc: "A spinning kick that closes distance fast." },
        W: { key: "W", name: "Morning Peacock", type: "melee", cost: 28, cd: 3.6, dmg: 150, reach: 150, h: 220, hits: 6, kb: 260, launch: 100, startup: 0.1, active: 0.34, recovery: 0.3, step: 90, fx: fx("fire", "#ff7a1a", "#ffd23f", 1.1), desc: "A flurry of punches so fast the air ignites." },
        E: { key: "E", name: "Front Lotus", type: "dash", cost: 26, cd: 4.5, dmg: 140, dashSpeed: 1260, dashTime: 0.16, reach: 96, kb: 300, launch: 560, grab: true, invuln: true, startup: 0.06, recovery: 0.4, fx: fx("leaf", "#eafff0", "#6fe06f", 1), desc: "Rush in and launch the foe skyward." },
        R: { key: "R", name: "Night Guy", type: "dash", isUlt: true, ultCost: 100, dmg: 440, dashSpeed: 2200, dashTime: 0.12, reach: 130, kb: 1000, launch: 300, invuln: true, recoil: 140, startup: 0.4, recovery: 0.9, fx: fx("gate", "#ff4d3d", "#7fd0ff", 1.8), desc: "The red tiger of the Eighth Gate — one blow, but it burns you too." },
      },
    },
    {
      id: "gaara",
      name: "Gaara",
      title: "Kazekage of the Sand",
      stats: { power: 3, speed: 2, range: 5, defense: 5 },
      look: {
        skin: "#f2cda6", outfit: "#7a1f24", outfit2: "#3a1f1f", trim: "#d9b56a",
        hair: "#b2322a", hairStyle: "short", band: "none", bandColor: "#2b2f3a",
        eyes: "panda", aura: "#d9b56a", accessory: "gourd", marks: "ai",
      },
      abilities: {
        Q: { key: "Q", name: "Sand Shuriken", type: "projectile", cost: 20, cd: 2.2, dmg: 78, size: 24, speed: 820, life: 1.2, count: 2, spread: 0.1, kb: 180, startup: 0.12, recovery: 0.24, fx: fx("sand", "#d9b56a", "#8a6a34", 1), desc: "Fling compressed sand needles." },
        W: { key: "W", name: "Sand Tsunami", type: "aoe", cost: 30, cd: 4, where: "front", radius: 210, dmg: 130, delay: 0.3, kb: 520, launch: 260, startup: 0.2, recovery: 0.36, fx: fx("sand", "#c9a85a", "#8a6a34", 1.5), desc: "A wave of sand crashes forward and launches." },
        E: { key: "E", name: "Sand Armour", type: "buff", cost: 24, cd: 7, stat: "armor", amount: 0.55, duration: 6, startup: 0.1, recovery: 0.2, fx: fx("sand", "#d9b56a", "#8a6a34", 1), desc: "Clad in a shell of sand that absorbs damage." },
        R: { key: "R", name: "Sand Burial", type: "aoe", isUlt: true, ultCost: 100, where: "target", radius: 220, dmg: 350, delay: 0.55, kb: 300, launch: 0, crush: true, startup: 0.5, recovery: 0.7, fx: fx("sand", "#b8954a", "#5a4420", 1.7), desc: "Engulf the enemy in a great hand of sand and crush." },
      },
    },
    {
      id: "itachi",
      name: "Itachi",
      title: "Shadow of the Clan",
      stats: { power: 4, speed: 4, range: 4, defense: 3 },
      look: {
        skin: "#f0cba6", outfit: "#20232c", outfit2: "#7a1f2a", trim: "#b03040",
        hair: "#14151b", hairStyle: "ponytail", band: "slash", bandColor: "#2b2f3a",
        eyes: "mangekyo", aura: "#b03a52", accessory: "cloak", marks: "akatsuki",
      },
      abilities: {
        Q: { key: "Q", name: "Shuriken Shadow", type: "projectile", cost: 22, cd: 2.4, dmg: 54, size: 18, speed: 940, life: 1.1, count: 5, spread: 0.3, kb: 120, startup: 0.1, recovery: 0.24, fx: fx("wind", "#cdd3e0", "#ffffff", 0.7), desc: "A fan of shuriken multiplied by illusion." },
        W: { key: "W", name: "Great Fireball", type: "projectile", cost: 24, cd: 3, dmg: 112, size: 52, speed: 580, life: 1.5, kb: 260, startup: 0.2, recovery: 0.3, fx: fx("fire", "#ff7a1a", "#ffd23f", 1.3), desc: "A classic Uchiha fireball." },
        E: { key: "E", name: "Tsukuyomi", type: "projectile", cost: 30, cd: 6, dmg: 60, size: 28, speed: 700, life: 1.0, stun: 1.1, kb: 80, startup: 0.18, recovery: 0.3, fx: fx("genjutsu", "#b03a52", "#1a0a12", 1.1), desc: "Catch the eyes and freeze the foe in illusion." },
        R: { key: "R", name: "Susano'o — Totsuka", type: "melee", isUlt: true, ultCost: 100, dmg: 320, reach: 210, h: 260, hits: 1, kb: 720, launch: 420, startup: 0.4, active: 0.2, recovery: 0.6, step: 90, fx: fx("construct", "#b03a52", "#ffd0da", 1.7), desc: "Seal the enemy on the blade of the ethereal giant." },
      },
    },
    {
      id: "minato",
      name: "Minato",
      title: "The Yellow Flash",
      stats: { power: 4, speed: 5, range: 3, defense: 3 },
      look: {
        skin: "#f3c79e", outfit: "#20242e", outfit2: "#e8e2d0", trim: "#e8482b",
        hair: "#ffd84d", hairStyle: "spiky", band: "leaf", bandColor: "#2b4a8b",
        eyes: "normal", aura: "#ffd23f", accessory: "coat", marks: "none",
      },
      abilities: {
        Q: { key: "Q", name: "Rasengan", type: "dash", cost: 24, cd: 2.6, dmg: 110, dashSpeed: 1060, dashTime: 0.16, reach: 106, kb: 520, launch: 120, invuln: true, startup: 0.05, recovery: 0.3, fx: fx("ball", "#6fd0ff", "#eaf7ff", 1), desc: "A compact spiralling sphere on the dash-in." },
        W: { key: "W", name: "Flying Raijin", type: "teleport", cost: 26, cd: 3, dmg: 130, offset: 92, kb: 480, launch: 180, invuln: true, startup: 0.02, recovery: 0.28, fx: fx("blink", "#ffd23f", "#ff7a1a", 1), desc: "Vanish and reappear on the foe in a yellow flash." },
        E: { key: "E", name: "Marking Kunai", type: "projectile", cost: 20, cd: 2.4, dmg: 66, size: 20, speed: 1000, life: 1.1, count: 3, spread: 0.18, kb: 160, startup: 0.08, recovery: 0.22, fx: fx("wind", "#ffe08a", "#fff6d0", 0.8), desc: "Three space-time kunai thrown at once." },
        R: { key: "R", name: "Raijin Barrage", type: "teleport", isUlt: true, ultCost: 100, dmg: 340, offset: 90, hits: 6, kb: 640, launch: 300, invuln: true, startup: 0.2, recovery: 0.7, fx: fx("blink", "#ffd23f", "#fff2b0", 1.4), desc: "Teleport around the enemy striking from every angle." },
      },
    },
    {
      id: "tsunade",
      name: "Tsunade",
      title: "The Slug Princess",
      stats: { power: 5, speed: 2, range: 2, defense: 4 },
      look: {
        skin: "#f4cda6", outfit: "#2f6f5a", outfit2: "#e8e2d0", trim: "#d98fb0",
        hair: "#f3e3a8", hairStyle: "ponytail", band: "none", bandColor: "#2b2f3a",
        eyes: "normal", aura: "#8fe0c0", accessory: "coat", marks: "diamond",
      },
      abilities: {
        Q: { key: "Q", name: "Chakra Smash", type: "melee", cost: 24, cd: 2.6, dmg: 150, reach: 120, h: 200, hits: 1, kb: 640, launch: 200, armor: true, startup: 0.2, active: 0.12, recovery: 0.36, step: 90, fx: fx("impact", "#8fe0c0", "#ffffff", 1.5), desc: "A monstrous punch that shrugs off a hit on the way in." },
        W: { key: "W", name: "Heaven Kick", type: "melee", cost: 26, cd: 3.4, dmg: 140, reach: 130, h: 260, hits: 1, kb: 300, launch: 560, startup: 0.22, active: 0.12, recovery: 0.4, step: 60, fx: fx("impact", "#bfe9ff", "#ffffff", 1.4), desc: "An axe kick that cracks the ground and launches." },
        E: { key: "E", name: "Creation Rebirth", type: "heal", cost: 36, cd: 9, amount: 220, startup: 0.3, recovery: 0.4, fx: fx("heal", "#8fe0c0", "#eafff4", 1.2), desc: "Byakugō healing restores a chunk of health." },
        R: { key: "R", name: "Hundred Strength Seal", type: "melee", isUlt: true, ultCost: 100, dmg: 360, reach: 150, h: 240, hits: 1, kb: 900, launch: 260, armor: true, startup: 0.34, active: 0.14, recovery: 0.6, step: 120, fx: fx("impact", "#d98fb0", "#ffffff", 2), desc: "Strength of a Hundred — a seal-powered blow that ends arguments." },
      },
    },
    {
      id: "killerb",
      name: "Killer B",
      title: "Eight-Tails Jinchūriki",
      stats: { power: 4, speed: 4, range: 3, defense: 4 },
      look: {
        skin: "#6a4a33", outfit: "#20242e", outfit2: "#e8e2d0", trim: "#c0392b",
        hair: "#e8e2d0", hairStyle: "short", band: "cloud", bandColor: "#2b2f3a",
        eyes: "shades", aura: "#c02b2b", accessory: "swords", marks: "tattoo",
      },
      abilities: {
        Q: { key: "Q", name: "Seven-Sword Dance", type: "melee", cost: 24, cd: 2.8, dmg: 130, reach: 150, h: 210, hits: 5, kb: 280, launch: 160, startup: 0.1, active: 0.3, recovery: 0.3, step: 90, fx: fx("blade", "#dfe6f0", "#ffffff", 1.2), desc: "An unpredictable seven-blade kenjutsu storm." },
        W: { key: "W", name: "Lariat", type: "dash", cost: 24, cd: 3.2, dmg: 128, dashSpeed: 1180, dashTime: 0.16, reach: 104, kb: 620, launch: 100, armor: true, startup: 0.06, recovery: 0.32, fx: fx("impact", "#c02b2b", "#ffd0c0", 1.3), desc: "A full-body clothesline that bulls through attacks." },
        E: { key: "E", name: "Ink Clone", type: "counter", cost: 22, cd: 5, dmg: 70, duration: 0.5, invuln: true, move: 160, riposte: true, startup: 0.04, recovery: 0.22, fx: fx("blink", "#20242e", "#5a5a66", 1), desc: "Slip behind an ink double and counter." },
        R: { key: "R", name: "Tailed-Beast Bomb", type: "projectile", isUlt: true, ultCost: 100, dmg: 350, size: 58, speed: 820, life: 1.3, pierce: true, kb: 760, launch: 260, startup: 0.5, recovery: 0.7, fx: fx("bijudama", "#15161c", "#ff5a2b", 1.5), desc: "Gyūki lends its chakra for a devastating bijū bomb." },
      },
    },
    {
      id: "pain",
      name: "Pain",
      title: "The Deva Path",
      stats: { power: 4, speed: 3, range: 5, defense: 3 },
      look: {
        skin: "#e8d2b8", outfit: "#20232c", outfit2: "#7a1f2a", trim: "#b03040",
        hair: "#d98f3a", hairStyle: "spiky", band: "slash", bandColor: "#2b2f3a",
        eyes: "rinnegan", aura: "#9ab0c8", accessory: "cloak", marks: "piercings",
      },
      abilities: {
        Q: { key: "Q", name: "Shinra Tensei", type: "push", cost: 28, cd: 3.6, dmg: 120, radius: 300, kb: 820, launch: 120, startup: 0.22, recovery: 0.4, fx: fx("shock", "#cfe0f0", "#ffffff", 1.6), desc: "Almighty Push repels everything around you." },
        W: { key: "W", name: "Bansho Ten'in", type: "pull", cost: 24, cd: 4, dmg: 50, range: 620, kb: 0, startup: 0.2, recovery: 0.3, fx: fx("pull", "#9ab0c8", "#ffffff", 1.3), desc: "Universal Pull drags the enemy helplessly in." },
        E: { key: "E", name: "Asura Missiles", type: "projectile", cost: 28, cd: 3.4, dmg: 66, size: 22, speed: 740, life: 1.6, count: 4, spread: 0.0, delayShots: 0.1, homing: 0.05, kb: 200, startup: 0.16, recovery: 0.3, fx: fx("ball", "#3a3f4a", "#ff7a1a", 0.9), desc: "The Asura Path salvoes mechanical missiles." },
        R: { key: "R", name: "Chibaku Tensei", type: "aoe", isUlt: true, ultCost: 100, where: "target", radius: 260, dmg: 360, delay: 0.7, kb: 400, launch: 500, pull: true, startup: 0.5, recovery: 0.8, fx: fx("ball", "#20242e", "#9ab0c8", 1.9), desc: "Form a miniature moon that rips the foe off the earth." },
      },
    },
    {
      id: "hashirama",
      name: "Hashirama",
      title: "The First Hokage",
      stats: { power: 4, speed: 3, range: 4, defense: 5 },
      look: {
        skin: "#e9c39a", outfit: "#7a1f24", outfit2: "#3a2b24", trim: "#d9b56a",
        hair: "#15151c", hairStyle: "long", band: "none", bandColor: "#2b2f3a",
        eyes: "sage", aura: "#6fbf6a", accessory: "armor", marks: "none",
      },
      abilities: {
        Q: { key: "Q", name: "Wood Dragon", type: "projectile", cost: 26, cd: 3.2, dmg: 120, size: 56, speed: 560, life: 1.5, kb: 420, launch: 60, startup: 0.22, recovery: 0.34, fx: fx("wood", "#7a5a2e", "#b78b4a", 1.4), desc: "A serpent of living wood charges the foe." },
        W: { key: "W", name: "Wood Golem Fist", type: "melee", cost: 28, cd: 3.4, dmg: 150, reach: 200, h: 240, hits: 1, kb: 620, launch: 160, startup: 0.22, active: 0.14, recovery: 0.36, step: 50, fx: fx("wood", "#8a6a34", "#b78b4a", 1.7), desc: "A colossal wooden fist slams the ground ahead." },
        E: { key: "E", name: "Deep Forest Bloom", type: "heal", cost: 34, cd: 9, amount: 200, startup: 0.3, recovery: 0.4, fx: fx("heal", "#6fbf6a", "#eafff0", 1.2), desc: "Sage-art vitality blooms and mends your wounds." },
        R: { key: "R", name: "Sage Art — Wood Golem", type: "aoe", isUlt: true, ultCost: 100, where: "front", radius: 300, dmg: 350, delay: 0.5, kb: 800, launch: 360, startup: 0.5, recovery: 0.8, fx: fx("wood", "#5a4420", "#b78b4a", 1.9), desc: "A towering Buddha-golem sweeps the battlefield." },
      },
    },
    {
      id: "rocklee",
      name: "Rock Lee",
      title: "The Hidden Lotus",
      stats: { power: 4, speed: 5, range: 2, defense: 3 },
      look: {
        skin: "#f0c49a", outfit: "#1f8f3a", outfit2: "#1a6f2e", trim: "#e8482b",
        hair: "#111318", hairStyle: "bowl", band: "waist", bandColor: "#2b4a8b",
        eyes: "normal", aura: "#6fe06f", accessory: "scarf", marks: "none",
      },
      abilities: {
        Q: { key: "Q", name: "Leaf Whirlwind", type: "melee", cost: 20, cd: 2, dmg: 90, reach: 116, h: 200, hits: 2, kb: 340, launch: 120, startup: 0.07, active: 0.14, recovery: 0.22, step: 110, fx: fx("leaf", "#6fe06f", "#eafff0", 1), desc: "A rapid spin kick, Guy-sensei style." },
        W: { key: "W", name: "Leaf Rising Wind", type: "melee", cost: 22, cd: 3, dmg: 100, reach: 96, h: 300, hits: 1, kb: 200, launch: 620, antiair: true, startup: 0.1, active: 0.12, recovery: 0.3, step: 40, fx: fx("leaf", "#eafff0", "#6fe06f", 1.1), desc: "An upward heel kick that pops the foe into the air." },
        E: { key: "E", name: "Drunken Fist", type: "dash", cost: 24, cd: 4, dmg: 120, dashSpeed: 1200, dashTime: 0.18, reach: 100, kb: 260, launch: 180, invuln: true, hits: 3, startup: 0.05, recovery: 0.34, fx: fx("leaf", "#9fe09f", "#eafff0", 1), desc: "An unpredictable weaving rush of blows." },
        R: { key: "R", name: "Front Lotus Barrage", type: "melee", isUlt: true, ultCost: 100, dmg: 400, reach: 150, h: 260, hits: 8, kb: 820, launch: 300, startup: 0.36, active: 0.5, recovery: 0.7, step: 130, fx: fx("gate", "#6fe06f", "#ffd23f", 1.7), desc: "Open the gates and unleash the Hidden Lotus." },
      },
    },
    {
      id: "sakura",
      name: "Sakura",
      title: "Strength of a Hundred",
      stats: { power: 5, speed: 3, range: 2, defense: 4 },
      look: {
        skin: "#f4cda6", outfit: "#c0506f", outfit2: "#e8e2d0", trim: "#7a2f45",
        hair: "#f4a6c0", hairStyle: "bob", band: "leaf", bandColor: "#b03040",
        eyes: "normal", aura: "#f08fb0", accessory: "none", marks: "diamond",
      },
      abilities: {
        Q: { key: "Q", name: "Cherry Impact", type: "aoe", cost: 24, cd: 2.8, where: "front", radius: 180, dmg: 130, delay: 0.25, kb: 440, launch: 240, startup: 0.2, recovery: 0.36, fx: fx("impact", "#f08fb0", "#ffffff", 1.5), desc: "Smash the earth; the shockwave erupts ahead." },
        W: { key: "W", name: "Chakra Scalpel", type: "melee", cost: 22, cd: 2.6, dmg: 120, reach: 110, h: 190, hits: 2, kb: 260, launch: 80, startup: 0.1, active: 0.14, recovery: 0.26, step: 80, fx: fx("impact", "#bfe9ff", "#ffffff", 1), desc: "Precise chakra blades that cut deep up close." },
        E: { key: "E", name: "Mitotic Heal", type: "heal", cost: 34, cd: 9, amount: 210, startup: 0.3, recovery: 0.4, fx: fx("heal", "#f08fb0", "#fff0f6", 1.2), desc: "The Hundred-Seal mends your body in moments." },
        R: { key: "R", name: "Hundred Seal Release", type: "aoe", isUlt: true, ultCost: 100, where: "front", radius: 240, dmg: 360, delay: 0.4, kb: 820, launch: 320, startup: 0.4, recovery: 0.7, fx: fx("impact", "#f08fb0", "#ffffff", 2), desc: "Release the seal and shatter the ground with a titan's fist." },
      },
    },
  ];

  NJ.byId = function (id) {
    return NJ.ROSTER.find(function (c) {
      return c.id === id;
    });
  };
})((window.NJ = window.NJ || {}));
