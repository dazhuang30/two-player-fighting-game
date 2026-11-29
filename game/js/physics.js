// 裂距 Rift Interval — 物理：移动、跳跃、冲刺、击退、场地边界与身体碰撞。
// 跳跃轨迹抛物线 h = 4H·t·(1−t)；击退从命中停顿结束后开始，6 帧内平均完成；
// 双方水平身体框不得互相穿透，跳跃也不允许换边；墙角未完成的击退转移给攻击者。
(function (global) {
  'use strict';
  var CFG = global.RiftGame.config;
  var F = global.RiftGame.fighter;

  function clampX(f, x) {
    var half = f.def.width / 2;
    return Math.max(CFG.arena.left + half, Math.min(CFG.arena.right - half, x));
  }

  function bodyBoxesOverlap(a, b) {
    // 水平身体框重叠，且垂直受击框重叠
    var aL = a.x - a.def.width / 2, aR = a.x + a.def.width / 2;
    var bL = b.x - b.def.width / 2, bR = b.x + b.def.width / 2;
    if (aR <= bL || bR <= aL) return false;
    var aTop = CFG.groundY - a.y - a.def.height, aBot = CFG.groundY - a.y;
    var bTop = CFG.groundY - b.y - b.def.height, bBot = CFG.groundY - b.y;
    return aBot > bTop && bBot > aTop;
  }

  // 尝试把 f 沿 dir 移动 px，返回实际移动的距离（墙角会截断）
  function tryMoveX(f, dir, px) {
    var target = clampX(f, f.x + dir * px);
    var moved = Math.abs(target - f.x);
    f.x = target;
    return moved;
  }

  function updateFighterMotion(game, f, other) {
    var dt = 1;
    // 击退：6 帧内平均完成
    if (f.pushback) {
      var step = f.pushback.px / CFG.pushbackFrames;
      var moved = tryMoveX(f, f.pushback.dir, step);
      var missing = step - moved;
      if (missing > 0.01 && other) {
        // 墙角未完成的击退距离转移给攻击者
        tryMoveX(other, -f.pushback.dir, missing);
      }
      f.pushback.framesLeft--;
      if (f.pushback.framesLeft <= 0) f.pushback = null;
    }

    // 空中被命中后的强制落地
    if (f.airFall > 0) {
      f.airFall--;
      var t = 1 - f.airFall / CFG.airHitFallFrames;
      f.y = Math.max(0, f.airFallFrom * (1 - t));
      if (f.airFall === 0) f.y = 0;
      return;
    }

    if (f.state === 'Walk') {
      var dir = global.RiftGame.input.moveDir(game.input, f.player - 1);
      if (dir !== 0) tryMoveX(f, dir, f.def.speed);
    } else if (f.state === 'Dash' && f.dash) {
      // 冲刺方向由发动瞬间决定；Active 阶段移动
      var d = f.dash;
      var frame = d.frame;
      var dashDef = f.def.dash;
      if (frame >= dashDef.startup && frame < dashDef.startup + dashDef.active) {
        tryMoveX(f, d.dir, dashDef.speed);
      }
    } else if (f.state === 'Airborne' && f.jump) {
      var j = f.jump;
      var jumpDef = f.def.jump;
      var airFrame = j.frame - jumpDef.startup + 1; // 1..active（起跳首帧即离地）
      if (airFrame >= 1 && airFrame <= jumpDef.active) {
        var tt = airFrame / jumpDef.active;
        f.y = 4 * jumpDef.maxHeight * tt * (1 - tt);
        if (j.dir !== 0) tryMoveX(f, j.dir, jumpDef.speed);
      }
    }
  }

  // 身体碰撞：双方移动重叠时各承担一半分离距离；不得互相穿透
  function resolveBodyCollision(a, b) {
    if (!bodyBoxesOverlap(a, b)) return;
    var aL = a.x - a.def.width / 2, aR = a.x + a.def.width / 2;
    var bL = b.x - b.def.width / 2, bR = b.x + b.def.width / 2;
    var overlap = Math.min(aR, bR) - Math.max(aL, bL);
    if (overlap <= 0) return;
    var dir = a.x < b.x ? -1 : 1; // a 在左则 a 向左、b 向右
    var half = overlap / 2;
    var aMoved = tryMoveX(a, dir, half);
    var bMoved = tryMoveX(b, -dir, half);
    var rest = overlap - aMoved - bMoved;
    if (rest > 0.01) {
      // 一方顶墙：另一方承担剩余分离距离
      if (aMoved < half - 0.01) tryMoveX(b, -dir, rest);
      else if (bMoved < half - 0.01) tryMoveX(a, dir, rest);
    }
  }

  function updateFacing(f, other) {
    // 地面待机/移动/格挡时朝向对手；攻击、硬直、跳跃、冲刺期间锁定朝向
    if (f.state === 'Idle' || f.state === 'Walk' || f.state === 'Guard') {
      f.facing = other.x >= f.x ? 1 : -1;
    }
  }

  global.RiftGame.physics = {
    clampX: clampX,
    bodyBoxesOverlap: bodyBoxesOverlap,
    tryMoveX: tryMoveX,
    updateFighterMotion: updateFighterMotion,
    resolveBodyCollision: resolveBodyCollision,
    updateFacing: updateFacing,
  };
})(window);
