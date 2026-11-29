// 裂距 Rift Interval — 回合：计时、KO、比分、三局两胜、决胜加赛、回合统计。
// 60 秒 = 3600 个有效战斗帧（命中停顿/暂停/回合结算期间不扣时间）；
// 最后一帧出现 KO 时优先判定 KO；双方同时 KO 或时间耗尽血量相同则进入决胜加赛。
(function (global) {
  'use strict';
  var CFG = global.RiftGame.config;
  var F = global.RiftGame.fighter;

  function createMatch() {
    return {
      phase: 'title', // title intro fight koPose roundEnd suddenIntro victory
      phaseFrame: 0,
      round: 1,
      wins: [0, 0],
      timer: CFG.roundTimeFrames,
      suddenDeath: false,
      roundWinner: -1, // 0 或 1，本回合胜者；-1 未定
      matchWinner: -1,
      fightBanner: 0, // FIGHT 提示剩余帧
      firstHit: -1, // 本回合/SD 内第一个命中对方的玩家（0/1），加赛双 KO 裁决用
      sdRestarts: 0, // 本回合内加赛重启次数（双 KO），达到上限后按 firstHit 裁决
      matchStats: [
        { hits: 0, perfectGuards: 0, punishes: 0, counters: 0, attacks: 0 },
        { hits: 0, perfectGuards: 0, punishes: 0, counters: 0, attacks: 0 },
      ],
    };
  }

  function startMatch(game) {
    var m = game.match;
    m.phase = 'intro';
    m.phaseFrame = 0;
    m.round = 1;
    m.wins = [0, 0];
    m.suddenDeath = false;
    m.roundWinner = -1;
    m.matchWinner = -1;
    m.matchStats = [
      { hits: 0, perfectGuards: 0, punishes: 0, counters: 0, attacks: 0 },
      { hits: 0, perfectGuards: 0, punishes: 0, counters: 0, attacks: 0 },
    ];
    resetRound(game);
  }

  function resetRound(game) {
    var m = game.match;
    m.timer = CFG.roundTimeFrames;
    m.roundWinner = -1;
    m.fightBanner = 0;
    m.firstHit = -1;
    m.sdRestarts = 0;
    var f0 = game.fighters[0], f1 = game.fighters[1];
    F.resetFighter(f0, 420);
    F.resetFighter(f1, 860);
    F.resetRoundStats(f0);
    F.resetRoundStats(f1);
    game.effects.particles.length = 0;
    game.effects.rings.length = 0;
    game.effects.floats.length = 0;
    game.effects.prompts.length = 0;
    game.hitstop = 0;
  }

  function startSuddenDeath(game) {
    var m = game.match;
    m.suddenDeath = true;
    m.phase = 'suddenIntro';
    m.phaseFrame = 0;
    // 重置计时器（加赛不再倒计时；防止旧的 timer<=0 再次触发加赛），
    // firstHit 重新记录（本次加赛内的先手命中用于双 KO 裁决）
    m.timer = CFG.roundTimeFrames;
    m.firstHit = -1;
    var f0 = game.fighters[0], f1 = game.fighters[1];
    // 双方生命重置为 1，能量重置为 50、格挡槽重置为 100，位置重置，不再设倒计时
    [f0, f1].forEach(function (f, i) {
      f.hp = 1;
      f.delayedHp = 1;
      f.energy = 50;
      f.guard = CFG.maxGuard;
      f.x = i === 0 ? 420 : 860;
      f.y = 0;
      f.state = 'Idle';
      f.stateFrame = 0;
      f.attack = null;
      f.jump = null;
      f.dash = null;
      f.stunFrames = 0;
      f.pushback = null;
      f.airFall = 0;
      f.guardEnterFrame = -1e9;
    });
    game.events.push({ type: 'suddenDeath' });
  }

  // 检查 KO / 时间耗尽。返回 true 表示本回合已决出胜负（或进入加赛）。
  function checkRoundEnd(game) {
    var m = game.match;
    if (m.phase !== 'fight') return false;
    var f0 = game.fighters[0], f1 = game.fighters[1];
    var ko0 = f0.hp <= 0, ko1 = f1.hp <= 0;
    if (ko0 && ko1) {
      // 双方同时 KO：正常回合进入决胜加赛；加赛中再次双 KO 允许重启一次，
      // 第二次双 KO 按本次加赛先手命中裁决（firstHit），避免无限重启
      if (!m.suddenDeath) { startSuddenDeath(game); return true; }
      if (m.sdRestarts < 1) { m.sdRestarts++; startSuddenDeath(game); return true; }
      endRound(game, m.firstHit < 0 ? 0 : m.firstHit);
      return true;
    }
    if (ko0 || ko1) {
      endRound(game, ko0 ? 1 : 0);
      return true;
    }
    if (m.timer <= 0) {
      // 加赛中不倒计时：只在非加赛才处理时间耗尽（加赛只能以 KO 结束）
      if (m.suddenDeath) return false;
      if (f0.hp === f1.hp) {
        startSuddenDeath(game); return true;
      }
      endRound(game, f0.hp > f1.hp ? 0 : 1);
      return true;
    }
    return false;
  }

  function endRound(game, winnerIdx) {
    var m = game.match;
    m.roundWinner = winnerIdx;
    m.wins[winnerIdx]++;
    var w = game.fighters[winnerIdx], l = game.fighters[1 - winnerIdx];
    if (w.hp > 0) { w.state = 'Victory'; w.stateFrame = 0; }
    if (l.hp <= 0) { l.state = 'KO'; l.stateFrame = 0; }
    // 累计整场统计
    for (var i = 0; i < 2; i++) {
      var s = game.fighters[i].stats, ms = m.matchStats[i];
      ms.hits += s.hits; ms.perfectGuards += s.perfectGuards;
      ms.punishes += s.punishes; ms.counters += s.counters; ms.attacks += s.attacks;
    }
    m.phase = 'koPose';
    m.phaseFrame = 0;
    game.events.push({ type: 'roundWin', winner: winnerIdx });
  }

  function advancePhase(game) {
    var m = game.match;
    m.phaseFrame++;
    if (m.phase === 'intro' && m.phaseFrame >= CFG.introFrames) {
      m.phase = 'fight';
      m.phaseFrame = 0;
      m.fightBanner = CFG.fightBannerFrames;
    } else if (m.phase === 'suddenIntro' && m.phaseFrame >= CFG.suddenIntroFrames) {
      m.phase = 'fight';
      m.phaseFrame = 0;
      m.fightBanner = CFG.fightBannerFrames;
    } else if (m.phase === 'koPose' && m.phaseFrame >= CFG.koPoseFrames) {
      m.phase = 'roundEnd';
      m.phaseFrame = 0;
    } else if (m.phase === 'roundEnd' && m.phaseFrame >= CFG.roundEndFrames) {
      if (m.wins[0] >= 2 || m.wins[1] >= 2) {
        m.matchWinner = m.wins[0] >= 2 ? 0 : 1;
        m.phase = 'victory';
        m.phaseFrame = 0;
        game.events.push({ type: 'matchWin', winner: m.matchWinner });
      } else {
        m.round++;
        m.suddenDeath = false;
        m.phase = 'intro';
        m.phaseFrame = 0;
        resetRound(game);
      }
    }
  }

  global.RiftGame.match = {
    createMatch: createMatch,
    startMatch: startMatch,
    resetRound: resetRound,
    startSuddenDeath: startSuddenDeath,
    checkRoundEnd: checkRoundEnd,
    endRound: endRound,
    advancePhase: advancePhase,
  };
})(window);
