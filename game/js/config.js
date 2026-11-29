// 裂距 Rift Interval — 全局参数：角色属性、招式帧数、调色板、场地与规则数值。
// 全部数值照设计方案（GPT-6.2 Astra Max，2026-11-29）原样写入。
(function (global) {
  'use strict';

  var CFG = {
    canvas: { width: 1280, height: 720 },
    groundY: 580,
    arena: { left: 80, right: 1200 },
    fps: 60,
    roundTimeFrames: 3600, // 60 秒
    maxHp: 1000,
    maxEnergy: 100,
    startEnergy: 30,
    maxGuard: 100,
    startGuard: 100,
    inputBufferFrames: 6,
    guardRegenDelay: 45, // 最后一次格挡攻击后 45 帧才恢复
    guardRegenRate: 1, // 1 点/帧
    guardBreakStun: 40,
    guardBreakRestore: 35,
    perfectWindow: 4, // 进入格挡后前 4 帧
    perfectCooldown: 24,
    perfectRepressGap: 8, // 再次触发要求格挡键松开 8 个有效战斗帧
    pushbackFrames: 6, // 击退 6 帧内平均完成
    airHitFallFrames: 12, // 空中被命中后 12 帧内落地
    introFrames: 180, // ROUND 倒计时 3 秒
    fightBannerFrames: 24, // FIGHT 提示
    koPoseFrames: 30, // 胜负姿势展示
    roundEndFrames: 150, // 回合结算
    suddenIntroFrames: 60, // 决胜加赛准备
    maxParticles: 180,
    maxAfterimages: 4,
    maxSounds: 12,

    palette: {
      stageBg: '#101923',
      farBuild: '#20313F',
      midSteel: '#354957',
      ground: '#263746',
      groundEdge: '#647888',
      zexi: '#2DD4BF',
      zexiDark: '#123B4A',
      zexiLight: '#D9FFF5',
      zhenyao: '#F97316',
      zhenyaoDark: '#3C3030',
      zhenyaoLight: '#FFD166',
      hitWarm: '#FFF4D6',
      blockIce: '#A5D8FF',
      punishGold: '#FACC15',
      breakPink: '#F43F5E',
      uiBg: '#0B121C',
      uiText: '#F8FAFC',
      lowHp: '#EF4444',
    },

    fighters: {
      zexi: {
        id: 'zexi', player: 1,
        name: '折汐', latin: 'ZEXI', title: '流线破阵者',
        color: '#2DD4BF', dark: '#123B4A', light: '#D9FFF5',
        width: 64, height: 112, speed: 4.5, hp: 1000,
        moves: {
          light: { key: 'light', name: '瞬流刺', damage: 55, range: 48, hitBottom: 42, hitTop: 92, startup: 5, active: 3, recovery: 11, hitstun: 16, blockstun: 10, hitPush: 22, blockPush: 14, chip: 0, guardDamage: 14, energyCost: 0, hitstop: 3, blockstop: 2 },
          heavy: { key: 'heavy', name: '逆潮斩', damage: 112, range: 104, hitBottom: 55, hitTop: 192, startup: 11, active: 3, recovery: 20, hitstun: 24, blockstun: 14, hitPush: 45, blockPush: 25, chip: 4, guardDamage: 32, energyCost: 0, hitstop: 5, blockstop: 3 },
          special: { key: 'special', name: '裂流奔涌', damage: 180, range: 158, hitBottom: 18, hitTop: 74, startup: 15, active: 4, recovery: 28, hitstun: 35, blockstun: 17, hitPush: 72, blockPush: 38, chip: 12, guardDamage: 46, energyCost: 50, hitstop: 8, blockstop: 5 },
        },
        jump: { startup: 4, active: 36, recovery: 6, maxMove: 144, speed: 4, maxHeight: 126 },
        dash: { startup: 2, active: 10, recovery: 10, maxMove: 110, speed: 11 },
      },
      zhenyao: {
        id: 'zhenyao', player: 2,
        name: '砧曜', latin: 'ZHENYAO', title: '重力铸造师',
        color: '#F97316', dark: '#3C3030', light: '#FFD166',
        width: 76, height: 128, speed: 3.4, hp: 1000,
        moves: {
          light: { key: 'light', name: '铸钉拳', damage: 70, range: 68, hitBottom: 45, hitTop: 106, startup: 7, active: 3, recovery: 14, hitstun: 18, blockstun: 10, hitPush: 26, blockPush: 18, chip: 0, guardDamage: 16, energyCost: 0, hitstop: 3, blockstop: 2 },
          heavy: { key: 'heavy', name: '横砧扫', damage: 145, range: 146, hitBottom: 20, hitTop: 90, startup: 15, active: 4, recovery: 23, hitstun: 30, blockstun: 15, hitPush: 62, blockPush: 32, chip: 5, guardDamage: 36, energyCost: 0, hitstop: 5, blockstop: 3 },
          special: { key: 'special', name: '重核坍震', damage: 220, range: 210, hitBottom: 52, hitTop: 196, startup: 22, active: 4, recovery: 31, hitstun: 40, blockstun: 18, hitPush: 88, blockPush: 44, chip: 16, guardDamage: 52, energyCost: 50, hitstop: 8, blockstop: 5 },
        },
        jump: { startup: 5, active: 38, recovery: 8, maxMove: 114, speed: 3, maxHeight: 108 },
        dash: { startup: 4, active: 11, recovery: 14, maxMove: 99, speed: 9 },
      },
    },

    // 命中停顿（帧）：KO 最后一击 10，破防 8，精准格挡 5
    hitstopKO: 10,
    hitstopBreak: 8,
    hitstopPerfect: 5,

    // 输入映射（KeyboardEvent.code）
    keys: {
      p1: { left: 'KeyA', right: 'KeyD', jump: 'KeyW', light: 'KeyF', heavy: 'KeyG', special: 'KeyH', guard: 'KeyS', dash: 'KeyQ' },
      p2: { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', light: ['Numpad1', 'KeyJ'], heavy: ['Numpad2', 'KeyK'], special: ['Numpad3', 'KeyL'], guard: ['Numpad0', 'ArrowDown', 'KeyI'], dash: ['NumpadDecimal', 'KeyO'] },
    },
  };

  global.RiftGame = global.RiftGame || {};
  global.RiftGame.config = CFG;
})(window);
