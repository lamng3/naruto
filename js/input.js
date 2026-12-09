/* ============================================================
   Shinobi Clash — input.js
   Keyboard + touch. Both drive the same Fighter.input shape the
   AI uses: held flags (left/right/block) and consumed edges
   (jumpQ/atkQ/heavyQ/qQ/wQ/eQ/rQ).
   ============================================================ */
(function (NJ) {
  "use strict";

  var Input = (NJ.Input = {});
  var human = null;
  Input.isTouch = ("ontouchstart" in window) || navigator.maxTouchPoints > 0;
  Input.onPause = null;

  var HELD = { left: "left", right: "right", block: "block" };

  // keycode -> action
  var KEYMAP = {
    ArrowLeft: "left", KeyA: "left",
    ArrowRight: "right", KeyD: "right",
    ArrowDown: "block", KeyS: "block",
    Space: "jump", ArrowUp: "jump",
    KeyJ: "atk", KeyK: "heavy",
    KeyQ: "q", KeyW: "w", KeyE: "e", KeyR: "r",
  };

  // Double-tap a direction within 300ms -> a dash edge. Detected here (on real
  // key/pointer events) so it never depends on per-frame sampling.
  function tapDash(action) {
    if (!human || (action !== "left" && action !== "right")) return;
    var now = window.performance && performance.now ? performance.now() : Date.now();
    var lk = action === "left" ? "_ltL" : "_ltR";
    if (now - (human[lk] || -1e9) < 300) human.input[action === "left" ? "dashLQ" : "dashRQ"] = true;
    human[lk] = now;
  }

  function setEdge(f, action) {
    switch (action) {
      case "jump": f.input.jumpQ = true; break;
      case "atk": f.input.atkQ = true; break;
      case "heavy": f.input.heavyQ = true; break;
      case "q": f.input.qQ = true; break;
      case "w": f.input.wQ = true; break;
      case "e": f.input.eQ = true; break;
      case "r": f.input.rQ = true; break;
    }
  }

  Input.bind = function (fighter) {
    human = fighter;
    if (human) {
      human.input.left = human.input.right = human.input.block = false;
    }
  };
  Input.unbind = function () {
    if (human) human.input.left = human.input.right = human.input.block = false;
    human = null;
  };

  Input.init = function () {
    // ---------- keyboard ----------
    window.addEventListener("keydown", function (e) {
      // Never swallow browser/OS shortcuts (Cmd+R reload, Ctrl+T, etc.)
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.code === "KeyP" || e.code === "Escape") && Input.onPause) {
        Input.onPause();
        e.preventDefault();
        return;
      }
      var a = KEYMAP[e.code];
      if (!a) return;
      e.preventDefault();
      if (!human) return;
      if (HELD[a]) {
        human.input[HELD[a]] = true;
        if (!e.repeat) tapDash(a);
      } else if (!e.repeat) setEdge(human, a);
    }, { passive: false });

    window.addEventListener("keyup", function (e) {
      var a = KEYMAP[e.code];
      if (!a || !human) return;
      if (HELD[a]) human.input[HELD[a]] = false;
    });

    // release everything if focus is lost
    window.addEventListener("blur", function () {
      if (human) human.input.left = human.input.right = human.input.block = false;
    });

    // ---------- touch ----------
    var pad = document.getElementById("touch");
    if (pad) {
      var btns = pad.querySelectorAll("[data-btn]");
      btns.forEach(function (btn) {
        var act = btn.getAttribute("data-btn");
        var held = HELD[act] ? act : null;

        function down(ev) {
          ev.preventDefault();
          btn.classList.add("pressed");
          if (!human) return;
          if (held) { human.input[held] = true; tapDash(held); }
          else setEdge(human, act === "attack" ? "atk" : act);
        }
        function up(ev) {
          ev.preventDefault();
          btn.classList.remove("pressed");
          if (human && held) human.input[held] = false;
        }
        btn.addEventListener("pointerdown", down);
        btn.addEventListener("pointerup", up);
        btn.addEventListener("pointercancel", up);
        btn.addEventListener("pointerleave", up);
        btn.addEventListener("contextmenu", function (e) { e.preventDefault(); });
      });
    }

    // block page gestures over the canvas
    var game = document.getElementById("game");
    game.addEventListener("touchmove", function (e) { e.preventDefault(); }, { passive: false });
    game.addEventListener("gesturestart", function (e) { e.preventDefault(); });
    document.addEventListener("dblclick", function (e) { e.preventDefault(); }, { passive: false });
  };
})((window.NJ = window.NJ || {}));
