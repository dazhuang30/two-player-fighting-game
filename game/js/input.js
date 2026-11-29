// 裂距 Rift Interval — 输入：键盘/鼠标监听、输入缓冲、按键状态。
// 统一用 KeyboardEvent.code 物理键位；动作键只在按下瞬间触发（忽略自动重复）；
// 移动与格挡用持续按住状态；输入缓冲 6 帧，优先级：格挡 > 必杀 > 重攻 > 轻攻 > 冲刺 > 跳跃 > 移动。
(function (global) {
  'use strict';
  var CFG = global.RiftGame.config;

  // 动作优先级（数字越小越高）
  var PRIORITY = { special: 2, heavy: 3, light: 4, dash: 5, jump: 6 };

  function codeList(entry) {
    return Array.isArray(entry) ? entry : [entry];
  }

  function createInput() {
    return {
      held: {}, // code -> true（当前按住）
      pressed: [], // 本逻辑帧新按下的 code（边沿），主循环每帧清空
      mouse: { leftDown: false, leftPressed: false, rightDown: false },
      buffers: [null, null], // 每名玩家一个缓冲槽 {action, age}
      lastGuardRelease: [-1e9, -1e9], // 每名玩家上次松开格挡键的有效战斗帧
      focusLost: false,
    };
  }

  // 把一个物理按键映射到（玩家，动作）；返回 null 表示不是战斗键
  function mapCode(input, code) {
    var p1 = CFG.keys.p1, p2 = CFG.keys.p2;
    if (code === p1.left) return { player: 0, action: 'left' };
    if (code === p1.right) return { player: 0, action: 'right' };
    if (code === p1.jump) return { player: 0, action: 'jump' };
    if (code === p1.light) return { player: 0, action: 'light' };
    if (code === p1.heavy) return { player: 0, action: 'heavy' };
    if (code === p1.special) return { player: 0, action: 'special' };
    if (code === p1.guard) return { player: 0, action: 'guard' };
    if (code === p1.dash) return { player: 0, action: 'dash' };
    if (code === p2.left) return { player: 1, action: 'left' };
    if (code === p2.right) return { player: 1, action: 'right' };
    if (code === p2.jump) return { player: 1, action: 'jump' };
    if (codeList(p2.light).indexOf(code) >= 0) return { player: 1, action: 'light' };
    if (codeList(p2.heavy).indexOf(code) >= 0) return { player: 1, action: 'heavy' };
    if (codeList(p2.special).indexOf(code) >= 0) return { player: 1, action: 'special' };
    if (codeList(p2.guard).indexOf(code) >= 0) return { player: 1, action: 'guard' };
    if (codeList(p2.dash).indexOf(code) >= 0) return { player: 1, action: 'dash' };
    return null;
  }

  function isGuardHeld(input, player) {
    var keys = player === 0 ? CFG.keys.p1 : CFG.keys.p2;
    var list = codeList(keys.guard);
    for (var i = 0; i < list.length; i++) if (input.held[list[i]]) return true;
    if (player === 1 && input.mouse.rightDown) return true;
    return false;
  }

  function moveDir(input, player) {
    var keys = player === 0 ? CFG.keys.p1 : CFG.keys.p2;
    var l = input.held[keys.left] ? 1 : 0;
    var r = input.held[keys.right] ? 1 : 0;
    return r - l; // 同时按左右 = 0
  }

  // 新按下动作键时写入缓冲槽（同一帧多个动作取优先级最高者）
  function bufferAction(input, player, action) {
    if (!PRIORITY[action]) return;
    var cur = input.buffers[player];
    if (!cur || PRIORITY[action] < PRIORITY[cur.action]) {
      input.buffers[player] = { action: action, age: 0 };
    }
  }

  function attachListeners(input, hooks) {
    // hooks: { onFirstGesture, onPauseKey, onConfirmKey, onMuteKey, onBlur }
    function isCombatKey(code) {
      return !!mapCode(input, code) || code === 'Escape' || code === 'Enter' || code === 'KeyM';
    }

    global.addEventListener('keydown', function (e) {
      if (isCombatKey(e.code)) e.preventDefault();
      if (e.repeat) return; // 忽略系统自动重复
      if (!input.held[e.code]) {
        input.held[e.code] = true;
        input.pressed.push(e.code);
      }
      if (hooks.onFirstGesture) hooks.onFirstGesture();
      var m = mapCode(input, e.code);
      if (m && PRIORITY[m.action]) bufferAction(input, m.player, m.action);
      if (e.code === 'Escape' && hooks.onPauseKey) hooks.onPauseKey();
      if (e.code === 'Enter' && hooks.onConfirmKey) hooks.onConfirmKey();
      if (e.code === 'KeyM' && hooks.onMuteKey) hooks.onMuteKey();
    });

    global.addEventListener('keyup', function (e) {
      input.held[e.code] = false;
      var m = mapCode(input, e.code);
      if (m && m.action === 'guard' && hooks.onGuardRelease) {
        hooks.onGuardRelease(m.player);
      }
    });

    global.addEventListener('blur', function () {
      // 失去窗口焦点立即自动暂停并清空输入状态
      for (var k in input.held) input.held[k] = false;
      input.buffers = [null, null];
      input.mouse.leftDown = false;
      input.mouse.rightDown = false;
      input.focusLost = true;
      if (hooks.onBlur) hooks.onBlur();
    });

    return input;
  }

  // 每逻辑帧结束时调用：清空本帧边沿记录
  function endFrame(input) {
    input.pressed.length = 0;
    input.mouse.leftPressed = false;
  }

  // 仅在有效战斗帧消耗缓冲时间（命中停顿期间不过期）
  function ageBuffers(input) {
    for (var i = 0; i < 2; i++) {
      var b = input.buffers[i];
      if (!b) continue;
      b.age++;
      if (b.age > CFG.inputBufferFrames) input.buffers[i] = null;
    }
  }

  global.RiftGame.input = {
    createInput: createInput,
    mapCode: mapCode,
    isGuardHeld: isGuardHeld,
    moveDir: moveDir,
    bufferAction: bufferAction,
    attachListeners: attachListeners,
    endFrame: endFrame,
    ageBuffers: ageBuffers,
  };
})(window);
