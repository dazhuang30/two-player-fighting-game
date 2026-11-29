// 裂距 Rift Interval — 战斗判定：攻击框、受击框、伤害、格挡、精准格挡、破防、
// 惩罚/抢攻、能量、命中停顿。同一逻辑帧先计算双方攻击判定，再统一结算。
(function (global) {
  'use strict';
  var CFG = global.RiftGame.config;
  var F = global.RiftGame.fighter;

  function hurtBox(f) {
    return {
      left: f.x - f.def.width / 2,
      right: f.x + f.def.width / 2,
      top: CFG.groundY - f.y - f.def.height,
      bottom: CFG.groundY - f.y,
    };
  }

  // 攻击框仅在 Active 阶段存在；垂直高度以攻击者脚下地面为 0 向上
  function attackBox(f) {
    if (!f.attack || f.state !== 'Active') return null;
    var move = f.attack.move;
    var edge = f.x + f.facing * (f.def.width / 2);
    var left = f.facing === 1 ? edge : edge - move.range;
    var right = f.facing === 1 ? edge + move.range : edge;
    return {
      left: left, right: right,
      top: CFG.groundY - move.hitTop,
      bottom: CFG.groundY - move.hitBottom,
      move: move,
    };
  }

  function boxesHit(a, b) {
    // 水平边缘相接即命中（48px 间距对 48px 攻击距离命中，49px 打空）
    return a.left <= b.right && a.right >= b.left && a.top < b.bottom && a.bottom > b.top;
  }

  // 收集本帧双方的命中事件（先判定，后结算）
  function detectHits(game) {
    var hits = [];
    var a = game.fighters[0], b = game.fighters[1];
    var boxA = attackBox(a), boxB = attackBox(b);
    if (boxA && !a.attack.hitDone && boxesHit(boxA, hurtBox(b))) {
      hits.push({ attacker: a, defender: b, move: boxA.move, activeIndex: a.attack.frame - boxA.move.startup + 1 });
    }
    if (boxB && !b.attack.hitDone && boxesHit(boxB, hurtBox(a))) {
      hits.push({ attacker: b, defender: a, move: boxB.move, activeIndex: b.attack.frame - boxB.move.startup + 1 });
    }
    return hits;
  }

  function hitPoint(box, hurt) {
    // 攻击框与受击框重叠区域中心
    return {
      x: (Math.max(box.left, hurt.left) + Math.min(box.right, hurt.right)) / 2,
      y: (Math.max(box.top, hurt.top) + Math.min(box.bottom, hurt.bottom)) / 2,
    };
  }

  function pushDefender(defender, attacker, px) {
    defender.pushback = { px: px, dir: attacker.facing, framesLeft: CFG.pushbackFrames };
  }

  function dealFullDamage(game, attacker, defender, move, mult, extraStun, kind) {
    // kind: 'hit' | 'punish' | 'counter' | 'break'
    var dmg = Math.round(move.damage * mult);
    defender.hp = Math.max(0, defender.hp - dmg);
    // 命中数记在攻击方名下：回合结算的“攻击命中率 = 造成完整伤害的招式 ÷ 已发动的攻击”
    attacker.stats.hits++;
    if (kind === 'punish') attacker.stats.punishes++;
    if (kind === 'counter') attacker.stats.counters++;
    var stun = move.hitstun + extraStun;
    F.applyStun(defender, 'Hitstun', stun);
    F.cancelAirTrajectory(defender);
    pushDefender(defender, attacker, move.hitPush);
    // 能量：普通攻击命中 +10；必杀不获得基础能量；Punish/Counter 额外能量
    if (move.key !== 'special') attacker.energy = Math.min(CFG.maxEnergy, attacker.energy + 10);
    if (kind === 'punish') attacker.energy = Math.min(CFG.maxEnergy, attacker.energy + 18);
    if (kind === 'counter') attacker.energy = Math.min(CFG.maxEnergy, attacker.energy + 8);
    defender.energy = Math.min(CFG.maxEnergy, defender.energy + 5); // 受到完整伤害
    defender.delayedTimer = 8;
    defender.flash = move.key === 'light' ? 2 : move.key === 'heavy' ? 3 : 4;
    return dmg;
  }

  function resolveOneHit(game, hit, preState) {
    var attacker = hit.attacker, defender = hit.defender, move = hit.move;
    var box = attackBox(attacker);
    var hurt = hurtBox(defender);
    var pt = box ? hitPoint(box, hurt) : { x: defender.x, y: CFG.groundY - defender.y - defender.def.height / 2 };
    // 同帧换血：攻击者的招式可能已被本帧先结算的另一命中打断
    // （applyStun 会清空 attack）。招式已取消、不会二次命中，只需跳过标记；
    // 本次命中的伤害仍按结算前快照的招式（hit.move）正常结算。
    if (attacker.attack) attacker.attack.hitDone = true;
    var ev = { x: pt.x, y: pt.y, moveKey: move.key, moveName: move.name };

    // 格挡中（地面）：按住格挡且处于 Guard 状态
    if (defender.state === 'Guard' && F.isGrounded(defender)) {
      var guardAge = game.frame - defender.guardEnterFrame;
      var isPerfect = guardAge < CFG.perfectWindow && defender.guardPressQualified && defender.perfectCooldown <= 0;
      if (isPerfect) {
        // 精准格挡：削血 0，格挡槽消耗减半向上取整，格挡硬直 −3，能量 +16，冷却 24 帧
        defender.guard = Math.max(0, defender.guard - Math.ceil(move.guardDamage / 2));
        defender.energy = Math.min(CFG.maxEnergy, defender.energy + 16);
        defender.stats.perfectGuards++;
        defender.perfectCooldown = CFG.perfectCooldown;
        defender.lastBlockFrame = game.frame;
        var pstun = Math.max(0, move.blockstun - 3);
        F.applyStun(defender, 'Blockstun', pstun);
        pushDefender(defender, attacker, move.blockPush);
        if (move.key !== 'special') attacker.energy = Math.min(CFG.maxEnergy, attacker.energy + 4);
        game.events.push(Object.assign({ type: 'perfectGuard' }, ev));
        return { hitstop: CFG.hitstopPerfect, perfect: true };
      }
      if (defender.guard <= move.guardDamage) {
        // 破防：完整伤害（不再叠加削血），格挡槽清零，40 帧破防硬直，结束后恢复 35
        var dmg = dealFullDamage(game, attacker, defender, move, 1, 0, 'break');
        defender.guard = 0;
        F.applyStun(defender, 'GuardBreak', CFG.guardBreakStun);
        defender.breakRestorePending = true;
        game.events.push(Object.assign({ type: 'guardBreak', damage: dmg }, ev));
        return { hitstop: CFG.hitstopBreak, broke: true };
      }
      // 普通格挡
      var chip = move.chip;
      if (chip > 0) {
        // 削血不能直接 KO（最低保留 1 HP）；决胜加赛中削血可造成 KO
        defender.hp = game.suddenDeath ? Math.max(0, defender.hp - chip) : Math.max(1, defender.hp - chip);
        defender.delayedTimer = 8;
      }
      defender.guard = Math.max(0, defender.guard - move.guardDamage);
      defender.lastBlockFrame = game.frame;
      F.applyStun(defender, 'Blockstun', move.blockstun);
      pushDefender(defender, attacker, move.blockPush);
      if (move.key !== 'special') attacker.energy = Math.min(CFG.maxEnergy, attacker.energy + 4);
      game.events.push(Object.assign({ type: 'block', chip: chip }, ev));
      return { hitstop: move.blockstop, blocked: true };
    }

    // 命中：按结算前状态判定 Punish / Counter（互斥）
    // Counter：对手处于攻击前摇 / 攻击有效帧 / 落地收招；Punish：仅对手处于收招 / 冲刺
    var mult = 1, extraStun = 0, kind = 'hit';
    if (preState === 'Startup' || preState === 'Active' || preState === 'Landing') {
      mult = 1.1; extraStun = 2; kind = 'counter';
    } else if (preState === 'Recovery' || preState === 'Dash') {
      mult = 1.2; extraStun = 4; kind = 'punish';
    }
    var dmg = dealFullDamage(game, attacker, defender, move, mult, extraStun, kind);
    game.events.push(Object.assign({ type: kind === 'hit' ? 'hit' : kind, damage: dmg }, ev));
    return { hitstop: move.hitstop, hit: true };
  }

  // 统一结算本帧所有命中；多个命中事件同时发生取最长停顿，不累加
  function resolveHits(game, hits) {
    if (hits.length === 0) return;
    // 结算前快照双方状态（Counter / Punish 按命中前状态判定）
    var pre = {};
    pre[game.fighters[0].player] = game.fighters[0].state;
    pre[game.fighters[1].player] = game.fighters[1].state;
    var maxStop = 0;
    for (var i = 0; i < hits.length; i++) {
      // 记录本回合/SD 内第一个命中对方的玩家（加赛双 KO 裁决用）
      if (game.match.firstHit < 0) game.match.firstHit = hits[i].attacker.player - 1;
      var r = resolveOneHit(game, hits[i], pre[hits[i].defender.player]);
      if (r.hitstop > maxStop) maxStop = r.hitstop;
    }
    if (maxStop > 0) game.hitstop = Math.max(game.hitstop, maxStop);
  }

  // 每有效战斗帧调用：冷却、能量闪烁、格挡槽恢复、延迟血条
  function tickFighterTimers(game, f) {
    if (f.perfectCooldown > 0) f.perfectCooldown--;
    if (f.energyFlash > 0) f.energyFlash--;
    if (f.flash > 0) f.flash--;
    // 格挡槽恢复：最后一次格挡攻击后 45 帧，地面待机或移动且未按住格挡时 1 点/帧
    if (f.guard < CFG.maxGuard && game.frame - f.lastBlockFrame > CFG.guardRegenDelay &&
      (f.state === 'Idle' || f.state === 'Walk')) {
      f.guard = Math.min(CFG.maxGuard, f.guard + CFG.guardRegenRate);
    }
    // 延迟伤害条：停留 8 帧，然后在 18 帧内追上实际血量
    if (f.delayedHp > f.hp) {
      if (f.delayedTimer > 0) {
        f.delayedTimer--;
      } else {
        if (f.delayedChase === undefined) {
          f.delayedChase = Math.max(1, Math.ceil((f.delayedHp - f.hp) / 18));
        }
        f.delayedHp = Math.max(f.hp, f.delayedHp - f.delayedChase);
        if (f.delayedHp === f.hp) f.delayedChase = undefined;
      }
    } else if (f.delayedHp < f.hp) {
      f.delayedHp = f.hp; // 回血类情况直接跟上（本作无回血，仅防御性处理）
      f.delayedChase = undefined;
    }
  }

  global.RiftGame.combat = {
    hurtBox: hurtBox,
    attackBox: attackBox,
    detectHits: detectHits,
    resolveHits: resolveHits,
    tickFighterTimers: tickFighterTimers,
  };
})(window);
