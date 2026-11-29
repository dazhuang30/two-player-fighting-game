// 裂距 Rift Interval — 主循环：初始化、固定 60Hz 逻辑步进、调度、事件分发、菜单交互。
// 顺序（设计 §7）：1 读输入及缓冲；2 暂停/回合结算/命中停顿；3 新动作；4 击退及移动；
// 5 边界及身体碰撞；6 攻击框与受击框；7 同时检测双方攻击；8 统一结算；9 推进状态帧；
// 10 计时及胜负；11 特效/音效/UI 事件；12 绘制。
(function (global) {
  'use strict';
  var RG = global.RiftGame;
  var CFG = RG.config;
  var PAL = CFG.palette;

  function createGame(canvas) {
    var input = RG.input.createInput();
    var audio = RG.audio.createAudio();
    var game = {
      canvas: canvas,
      ctx: canvas.getContext('2d'),
      input: input,
      audio: audio,
      effects: RG.effects.createEffects(),
      match: RG.match.createMatch(),
      fighters: [
        RG.fighter.createFighter(CFG.fighters.zexi, 1, 420),
        RG.fighter.createFighter(CFG.fighters.zhenyao, 2, 860),
      ],
      events: [],
      hitstop: 0,
      frame: 0, // 有效战斗帧
      animFrame: 0, // 视觉帧
      paused: false,
      titleButton: null,
      victoryButtons: [],
    };
    return game;
  }

  function startMatch(game) {
    RG.audio.unlock(game.audio);
    RG.match.startMatch(game);
    game.paused = false;
  }

  function swapFighters(game) {
    game.fighters = [
      RG.fighter.createFighter(CFG.fighters.zhenyao, 1, 420),
      RG.fighter.createFighter(CFG.fighters.zexi, 2, 860),
    ];
  }

  function tryActions(game, f, idx) {
    var input = game.input;
    // 格挡是持续输入：地面待机/移动时立即生效；松开无收招硬直
    if (f.state === 'Guard') {
      if (!RG.input.isGuardHeld(input, idx)) {
        f.state = 'Idle';
        f.stateFrame = 0;
      }
      return;
    }
    if (!RG.fighter.canAct(f)) return;
    if (RG.input.isGuardHeld(input, idx)) {
      var qualified = (game.frame - input.lastGuardRelease[idx] >= CFG.perfectRepressGap) && f.perfectCooldown <= 0;
      RG.fighter.enterGuard(f, game.frame, qualified);
      return;
    }
    var buf = input.buffers[idx];
    if (buf) {
      input.buffers[idx] = null;
      var action = buf.action;
      if (action === 'special') {
        if (f.energy >= 50) {
          RG.fighter.startAttack(f, 'special');
          RG.audio.play(game.audio, f.def.id === 'zexi' ? 'chargeZexi' : 'chargeZhenyao');
        } else {
          f.energyFlash = 6;
          game.events.push({ type: 'energyFail' });
        }
        return;
      }
      if (action === 'light' || action === 'heavy') {
        RG.fighter.startAttack(f, action);
        return;
      }
      if (action === 'dash') {
        var dir = RG.input.moveDir(input, idx);
        if (dir === 0) dir = f.facing;
        RG.fighter.startDash(f, dir);
        RG.audio.play(game.audio, 'dash');
        return;
      }
      if (action === 'jump') {
        RG.fighter.startJump(f, RG.input.moveDir(input, idx));
        return;
      }
    }
    // 地面移动
    var dir = RG.input.moveDir(input, idx);
    f.state = dir !== 0 ? 'Walk' : 'Idle';
  }

  // 推进一名角色的状态帧（攻击/跳跃/冲刺阶段切换、硬直倒数、破防恢复）
  function advanceFighter(game, f) {
    f.animTime++;
    var atk = f.attack;
    if (atk) {
      var mv = atk.move;
      atk.frame++;
      var total = mv.startup + mv.active + mv.recovery;
      if (atk.frame < mv.startup) {
        f.state = 'Startup';
      } else if (atk.frame === mv.startup) {
        f.state = 'Active';
        // 进入 Active：挥空音效（必杀蓄力音已在发动时播放）
        if (atk.key === 'light') RG.audio.play(game.audio, f.def.id === 'zexi' ? 'swingLightZexi' : 'swingLightZhenyao');
        else if (atk.key === 'heavy') RG.audio.play(game.audio, 'swingHeavy');
      } else if (atk.frame < total) {
        f.state = 'Active';
        if (atk.frame >= mv.startup + mv.active) f.state = 'Recovery';
      } else {
        f.state = 'Idle';
        f.attack = null;
      }
      f.stateFrame++;
      return;
    }
    if (f.jump) {
      var j = f.jump, jd = f.def.jump;
      j.frame++;
      var jtotal = jd.startup + jd.active + jd.recovery;
      if (j.frame < jd.startup) {
        f.state = 'JumpStart';
      } else if (j.frame < jd.startup + jd.active) {
        if (f.state !== 'Airborne') RG.audio.play(game.audio, 'jump');
        f.state = 'Airborne';
      } else if (j.frame < jtotal) {
        f.state = 'Landing';
      } else {
        f.state = 'Idle';
        f.y = 0;
        f.jump = null;
        RG.audio.play(game.audio, 'land');
      }
      f.stateFrame++;
      return;
    }
    if (f.dash) {
      var d = f.dash, dd = f.def.dash;
      d.frame++;
      var dtotal = dd.startup + dd.active + dd.recovery;
      if (d.frame >= dtotal) {
        f.state = 'Idle';
        f.dash = null;
      } else {
        f.state = 'Dash';
        // 冲刺残影（Active 阶段每 3 帧一个）
        if (d.frame >= dd.startup && d.frame < dd.startup + dd.active && d.frame % 3 === 0) {
          var snap = { fighter: shallowFighter(f), life: 12, maxLife: 12 };
          RG.effects.addAfterimage(game.effects, f.player - 1, snap);
        }
      }
      f.stateFrame++;
      return;
    }
    if (f.state === 'Hitstun' || f.state === 'Blockstun' || f.state === 'GuardBreak') {
      if (f.stunJustApplied) {
        f.stunJustApplied = false; // 接触帧不消耗硬直
      } else {
        f.stunFrames--;
        if (f.stunFrames <= 0) {
          if (f.state === 'GuardBreak' && f.breakRestorePending) {
            f.guard = CFG.guardBreakRestore; // 破防结束恢复 35 点格挡槽
            f.breakRestorePending = false;
          }
          f.state = 'Idle';
          f.stunFrames = 0;
        }
      }
      f.stateFrame++;
      return;
    }
    f.stateFrame++;
  }

  function shallowFighter(f) {
    var c = {};
    for (var k in f) c[k] = f[k];
    if (f.attack) c.attack = { key: f.attack.key, move: f.attack.move, frame: f.attack.frame, hitDone: f.attack.hitDone };
    if (f.jump) c.jump = { dir: f.jump.dir, frame: f.jump.frame };
    if (f.dash) c.dash = { dir: f.dash.dir, frame: f.dash.frame };
    return c;
  }

  function dispatchEvents(game) {
    var evs = game.events;
    game.events = [];
    evs.forEach(function (ev) {
      var fx = game.effects, au = game.audio;
      switch (ev.type) {
        case 'hit':
          RG.effects.hitSparks(fx, ev.x, ev.y, ev.moveKey);
          RG.effects.addFloat(fx, ev.x, ev.y - 20, String(ev.damage), PAL.hitWarm);
          RG.audio.play(au, ev.moveKey === 'light' ? 'hitLight' : ev.moveKey === 'heavy' ? 'hitHeavy' : 'hitSpecialZexi');
          break;
        case 'punish':
          RG.effects.hitSparks(fx, ev.x, ev.y, ev.moveKey);
          RG.effects.addParticles(fx, ev.x, ev.y, { count: 10, speedMin: 4, speedMax: 9, life: 16, color: PAL.punishGold });
          RG.effects.addFloat(fx, ev.x, ev.y - 20, String(ev.damage), PAL.punishGold);
          RG.effects.addPrompt(fx, 'PUNISH', PAL.punishGold);
          RG.audio.play(au, 'punish');
          break;
        case 'counter':
          RG.effects.hitSparks(fx, ev.x, ev.y, ev.moveKey);
          RG.effects.addParticles(fx, ev.x, ev.y, { count: 8, speedMin: 5, speedMax: 10, life: 14, color: '#FFFFFF' });
          RG.effects.addFloat(fx, ev.x, ev.y - 20, String(ev.damage), '#FFFFFF');
          RG.effects.addPrompt(fx, 'COUNTER', '#FFFFFF');
          RG.audio.play(au, 'counter');
          break;
        case 'block':
          RG.effects.blockShield(fx, ev.x, ev.y, false);
          if (ev.chip > 0) RG.effects.addFloat(fx, ev.x, ev.y - 20, '-' + ev.chip, PAL.blockIce);
          RG.audio.play(au, 'block');
          break;
        case 'perfectGuard':
          RG.effects.blockShield(fx, ev.x, ev.y, true);
          RG.effects.addPrompt(fx, 'PERFECT GUARD', '#FFFFFF');
          RG.audio.play(au, 'perfectGuard');
          break;
        case 'guardBreak':
          RG.effects.breakBurst(fx, ev.x, ev.y);
          RG.effects.addFloat(fx, ev.x, ev.y - 20, String(ev.damage), PAL.breakPink);
          RG.effects.addPrompt(fx, 'GUARD BREAK', PAL.breakPink);
          RG.audio.play(au, 'guardBreak');
          break;
        case 'energyFail':
          RG.audio.play(au, 'energyFail');
          break;
        case 'suddenDeath':
          RG.effects.addPrompt(fx, 'SUDDEN DEATH', PAL.punishGold);
          RG.audio.play(au, 'fight');
          break;
        case 'roundWin':
          RG.audio.play(au, 'ko');
          break;
        case 'matchWin':
          RG.audio.play(au, 'victory');
          break;
        default:
          break;
      }
    });
  }

  function step(game) {
    game.animFrame++;
    var m = game.match;
    if (game.paused) {
      RG.input.endFrame(game.input);
      return;
    }
    // 命中停顿：双方动作、移动、硬直计数、回合计时器全部冻结，特效继续更新
    if (game.hitstop > 0) {
      game.hitstop--;
      RG.effects.update(game.effects);
      RG.input.endFrame(game.input);
      return;
    }
    if (m.phase === 'title') {
      game.fighters.forEach(function (f) { f.animTime++; });
      RG.effects.update(game.effects);
      RG.input.endFrame(game.input);
      return;
    }
    if (m.phase === 'intro' || m.phase === 'suddenIntro') {
      game.fighters.forEach(function (f) { f.animTime++; });
      if (m.phaseFrame % 60 === 0) RG.audio.play(game.audio, 'countdown');
      RG.match.advancePhase(game);
      if (m.phase === 'fight') RG.audio.play(game.audio, 'fight');
      RG.effects.update(game.effects);
      RG.input.endFrame(game.input);
      return;
    }
    if (m.phase === 'koPose' || m.phase === 'roundEnd') {
      game.fighters.forEach(function (f) { f.animTime++; });
      RG.match.advancePhase(game);
      RG.effects.update(game.effects);
      RG.input.endFrame(game.input);
      return;
    }
    if (m.phase === 'victory') {
      game.fighters.forEach(function (f) { f.animTime++; });
      RG.effects.update(game.effects);
      RG.input.endFrame(game.input);
      return;
    }
    // ---- 战斗帧 ----
    game.frame++;
    RG.input.ageBuffers(game.input);
    var f0 = game.fighters[0], f1 = game.fighters[1];
    tryActions(game, f0, 0);
    tryActions(game, f1, 1);
    RG.physics.updateFighterMotion(game, f0, f1);
    RG.physics.updateFighterMotion(game, f1, f0);
    RG.physics.resolveBodyCollision(f0, f1);
    RG.physics.updateFacing(f0, f1);
    RG.physics.updateFacing(f1, f0);
    var hits = RG.combat.detectHits(game);
    RG.combat.resolveHits(game, hits);
    if ((f0.hp <= 0 || f1.hp <= 0) && game.hitstop < CFG.hitstopKO) {
      game.hitstop = CFG.hitstopKO; // KO 最后一击 10 帧
    }
    advanceFighter(game, f0);
    advanceFighter(game, f1);
    RG.combat.tickFighterTimers(game, f0);
    RG.combat.tickFighterTimers(game, f1);
    if (m.fightBanner > 0) m.fightBanner--;
    if (!m.suddenDeath) m.timer--;
    RG.match.checkRoundEnd(game);
    dispatchEvents(game);
    RG.effects.update(game.effects);
    RG.input.endFrame(game.input);
  }

  function render(game) {
    var ctx = game.ctx;
    var m = game.match;
    ctx.save();
    var off = RG.effects.shakeOffset(game.effects);
    ctx.translate(off.x, off.y);
    RG.renderer.drawStage(ctx, game, game.animFrame);
    RG.renderer.drawAfterimages(ctx, game);
    RG.renderer.drawFighter(ctx, game.fighters[0]);
    RG.renderer.drawFighter(ctx, game.fighters[1]);
    RG.renderer.drawEffects(ctx, game);
    ctx.restore();
    if (m.phase !== 'title') RG.ui.drawHud(ctx, game);
    if (m.phase === 'title') {
      RG.ui.drawTitle(ctx, game);
    } else if (m.phase === 'intro') {
      RG.ui.drawCountdown(ctx, game);
    } else if (m.phase === 'suddenIntro') {
      RG.ui.drawSuddenDeath(ctx);
    } else if (m.phase === 'fight' && m.fightBanner > 0) {
      RG.ui.drawFightBanner(ctx, game);
    } else if (m.phase === 'koPose') {
      ctx.fillStyle = 'rgba(5,8,12,0.35)'; // KO 背景压暗
      ctx.fillRect(0, 0, 1280, 720);
      RG.ui.drawKoBanner(ctx, game);
    } else if (m.phase === 'roundEnd') {
      RG.ui.drawRoundEnd(ctx, game);
    } else if (m.phase === 'victory') {
      RG.ui.drawVictory(ctx, game);
    }
    if (game.paused) RG.ui.drawPause(ctx, game);
  }

  function canvasPos(canvas, clientX, clientY) {
    var r = canvas.getBoundingClientRect();
    return {
      x: (clientX - r.left) * (CFG.canvas.width / r.width),
      y: (clientY - r.top) * (CFG.canvas.height / r.height),
    };
  }

  function init() {
    var canvas = document.getElementById('game');
    var game = createGame(canvas);
    var input = game.input;

    RG.input.attachListeners(input, {
      onFirstGesture: function () { RG.audio.unlock(game.audio); },
      onPauseKey: function () {
        var ph = game.match.phase;
        if (ph === 'fight' || ph === 'intro' || ph === 'suddenIntro' || ph === 'koPose' || ph === 'roundEnd') {
          game.paused = !game.paused;
          RG.audio.play(game.audio, 'click');
        }
      },
      onConfirmKey: function () {
        if (game.match.phase === 'title') startMatch(game);
        else if (game.match.phase === 'victory') startMatch(game);
      },
      onMuteKey: function () {
        RG.audio.setMuted(game.audio, !game.audio.muted);
      },
      onGuardRelease: function (player) {
        input.lastGuardRelease[player] = game.frame;
      },
      onBlur: function () {
        var ph = game.match.phase;
        if (ph === 'fight' || ph === 'intro' || ph === 'suddenIntro') game.paused = true;
      },
    });

    // 鼠标：战斗中左键 = P2 轻攻、右键按住 = P2 格挡；菜单中点击确认
    canvas.addEventListener('mousedown', function (e) {
      RG.audio.unlock(game.audio);
      var pos = canvasPos(canvas, e.clientX, e.clientY);
      if (e.button === 0) {
        input.mouse.leftDown = true;
        input.mouse.leftPressed = true;
        if (game.match.phase === 'fight') {
          RG.input.bufferAction(input, 1, 'light');
        } else if (game.match.phase === 'title') {
          if (game.titleButton && pos.x >= game.titleButton.x && pos.x <= game.titleButton.x + game.titleButton.w &&
            pos.y >= game.titleButton.y && pos.y <= game.titleButton.y + game.titleButton.h) {
            startMatch(game);
          }
        } else if (game.match.phase === 'victory' && game.victoryButtons) {
          for (var i = 0; i < game.victoryButtons.length; i++) {
            var b = game.victoryButtons[i];
            if (pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h) {
              if (b.id === 'rematch') startMatch(game);
              else if (b.id === 'swap') { swapFighters(game); startMatch(game); }
              else if (b.id === 'home') { game.match.phase = 'title'; game.match.phaseFrame = 0; }
              break;
            }
          }
        } else if (game.paused) {
          game.paused = false;
        }
      } else if (e.button === 2) {
        input.mouse.rightDown = true;
      }
    });
    canvas.addEventListener('mouseup', function (e) {
      if (e.button === 0) input.mouse.leftDown = false;
      if (e.button === 2) input.mouse.rightDown = false;
    });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // 固定帧主循环：requestAnimationFrame 驱动绘制，固定 1/60 秒步长更新逻辑
    var last = performance.now();
    var acc = 0;
    var rafId = 0;
    function frame(now) {
      var dt = Math.min(100, now - last);
      last = now;
      acc += dt;
      var steps = 0;
      while (acc >= 1000 / 60 && steps < 6) {
        step(game);
        acc -= 1000 / 60;
        steps++;
      }
      if (steps === 6) acc = 0;
      render(game);
      rafId = requestAnimationFrame(frame);
    }
    rafId = requestAnimationFrame(frame);

    // 调试/测试钩子：仅当 URL 带有 ?debug=1 时挂载（正常游玩不暴露）。
    // 供截图脚本观察状态与验收测试单步推进逻辑帧；不参与任何战斗结算。
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('debug') === '1') {
      global.__rift = {
        game: game,
        step: function () { step(game); },
        startMatch: function () { startMatch(game); },
        stopLoop: function () { cancelAnimationFrame(rafId); },
        version: 'rift-interval-1.0.0',
      };
    }
    return game;
  }

  global.RiftGame.main = { init: init, createGame: createGame, step: step, render: render };
  document.addEventListener('DOMContentLoaded', init);
})(window);
