// 裂距 Rift Interval — 角色：创建、状态机、生命/能量/格挡槽、回合统计。
// 主状态任一时刻只有一个：Idle Walk Startup Active Recovery Guard Blockstun Hitstun
// JumpStart Airborne Landing Dash GuardBreak KO Victory。
(function (global) {
  'use strict';
  var CFG = global.RiftGame.config;

  function createFighter(def, player, x) {
    return {
      def: def,
      player: player, // 1 或 2
      x: x,
      y: 0, // 离地高度（像素），0 = 在地面
      facing: player === 1 ? 1 : -1,
      hp: CFG.maxHp,
      delayedHp: CFG.maxHp, // 延迟伤害条
      delayedTimer: 0,
      energy: CFG.startEnergy,
      energyFlash: 0, // 能量不足闪烁帧数
      guard: CFG.startGuard,
      lastBlockFrame: -1e9,
      state: 'Idle',
      stateFrame: 0, // 当前状态已持续帧数
      attack: null, // {key, move, frame, hitDone}
      jump: null, // {dir, frame}
      dash: null, // {dir, frame}
      stunFrames: 0, // Hitstun / Blockstun / GuardBreak 剩余帧
      stunJustApplied: false, // 本帧刚被打入硬直：接触帧不消耗硬直
      pushback: null, // {px, dir, framesLeft}
      airFall: 0, // 空中被命中后的落地剩余帧
      airFallFrom: 0,
      guardEnterFrame: -1e9, // 本次进入格挡状态的帧
      guardPressQualified: false, // 本次格挡按下是否满足精准格挡前置（松开过 8 帧且冷却结束）
      perfectCooldown: 0,
      animTime: 0,
      flash: 0, // 受击闪白帧数
      stats: { attacks: 0, hits: 0, perfectGuards: 0, punishes: 0, counters: 0 },
    };
  }

  function resetFighter(f, x) {
    f.x = x;
    f.y = 0;
    f.facing = f.player === 1 ? 1 : -1;
    f.hp = CFG.maxHp;
    f.delayedHp = CFG.maxHp;
    f.delayedTimer = 0;
    f.energy = CFG.startEnergy;
    f.energyFlash = 0;
    f.guard = CFG.startGuard;
    f.lastBlockFrame = -1e9;
    f.state = 'Idle';
    f.stateFrame = 0;
    f.attack = null;
    f.jump = null;
    f.dash = null;
    f.stunFrames = 0;
    f.stunJustApplied = false;
    f.pushback = null;
    f.airFall = 0;
    f.airFallFrom = 0;
    f.guardEnterFrame = -1e9;
    f.guardPressQualified = false;
    f.perfectCooldown = 0;
    f.flash = 0;
  }

  function resetRoundStats(f) {
    f.stats = { attacks: 0, hits: 0, perfectGuards: 0, punishes: 0, counters: 0 };
  }

  function isGrounded(f) {
    return f.y === 0 && f.airFall === 0;
  }

  function isAttacking(f) {
    return f.state === 'Startup' || f.state === 'Active' || f.state === 'Recovery';
  }

  function isBusy(f) {
    // 不能接受新动作的状态
    return isAttacking(f) || f.state === 'JumpStart' || f.state === 'Airborne' ||
      f.state === 'Landing' || f.state === 'Dash' || f.state === 'Hitstun' ||
      f.state === 'Blockstun' || f.state === 'GuardBreak' || f.state === 'KO' ||
      f.state === 'Victory';
  }

  function canAct(f) {
    return f.state === 'Idle' || f.state === 'Walk';
  }

  function canGuard(f) {
    return f.state === 'Idle' || f.state === 'Walk' || f.state === 'Guard';
  }

  function startAttack(f, key) {
    var move = f.def.moves[key];
    f.attack = { key: key, move: move, frame: 1, hitDone: false };
    f.state = 'Startup';
    f.stateFrame = 0;
    f.stats.attacks++;
    if (key === 'special') f.energy -= move.energyCost; // 立即扣除，即使随后被打断或打空
  }

  function startJump(f, dir) {
    f.jump = { dir: dir, frame: 1 };
    f.state = 'JumpStart';
    f.stateFrame = 0;
  }

  function startDash(f, dir) {
    f.dash = { dir: dir, frame: 1 };
    f.state = 'Dash';
    f.stateFrame = 0;
  }

  function enterGuard(f, frame, qualified) {
    f.state = 'Guard';
    f.stateFrame = 0;
    f.guardEnterFrame = frame;
    f.guardPressQualified = qualified;
  }

  function applyStun(f, state, frames) {
    // 处于受击硬直再次被命中：取剩余硬直与新硬直中的较大值
    if (f.state === 'Hitstun' || f.state === 'Blockstun' || f.state === 'GuardBreak') {
      f.stunFrames = Math.max(f.stunFrames, frames);
      if (state === 'GuardBreak') f.state = 'GuardBreak';
    } else {
      f.state = state;
      f.stunFrames = frames;
    }
    f.stateFrame = 0;
    f.stunJustApplied = true;
    f.attack = null;
    f.jump = null;
    f.dash = null;
  }

  function cancelAirTrajectory(f) {
    // 空中被命中：取消跳跃轨迹，接下来 12 个有效战斗帧内落地
    if (f.state === 'Airborne' || f.state === 'JumpStart' || f.state === 'Landing') {
      f.airFall = CFG.airHitFallFrames;
      f.airFallFrom = f.y;
      f.jump = null;
    }
  }

  global.RiftGame.fighter = {
    createFighter: createFighter,
    resetFighter: resetFighter,
    resetRoundStats: resetRoundStats,
    isGrounded: isGrounded,
    isAttacking: isAttacking,
    isBusy: isBusy,
    canAct: canAct,
    canGuard: canGuard,
    startAttack: startAttack,
    startJump: startJump,
    startDash: startDash,
    enterGuard: enterGuard,
    applyStun: applyStun,
    cancelAirTrajectory: cancelAirTrajectory,
  };
})(window);
