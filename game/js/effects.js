// 裂距 Rift Interval — 特效：命中粒子、残影、冲击环、屏幕震动、伤害数字、提示文字。
// 粒子上限 180 个，超限优先移除最旧粒子；震动只作用于舞台与战斗画面，不影响 HUD。
(function (global) {
  'use strict';
  var CFG = global.RiftGame.config;

  function createEffects() {
    return {
      particles: [], // {x,y,vx,vy,life,maxLife,size,color,shape,rot,vr}
      rings: [], // {x,y,r,maxR,life,maxLife,color,width}
      floats: [], // {x,y,text,color,life,maxLife}
      prompts: [], // {text,color,life,maxLife}
      afterimages: [[], []], // 每名角色最多 4 个残影
      shakeMag: 0,
      shakeFrames: 0,
    };
  }

  function addParticles(fx, x, y, opts) {
    var count = opts.count || 8;
    for (var i = 0; i < count; i++) {
      if (fx.particles.length >= CFG.maxParticles) fx.particles.shift(); // 超限移除最旧
      var a = Math.random() * Math.PI * 2;
      var sp = opts.speedMin + Math.random() * (opts.speedMax - opts.speedMin);
      fx.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1,
        life: opts.life, maxLife: opts.life,
        size: 2 + Math.random() * 4,
        color: opts.color,
        shape: ['tri', 'line', 'diamond'][i % 3],
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.4,
      });
    }
  }

  function hitSparks(fx, x, y, moveKey) {
    var spec = {
      light: { count: 8, r: 12, sMin: 3, sMax: 6, life: 12, shake: 1.5, shakeFrames: 4 },
      heavy: { count: 16, r: 24, sMin: 5, sMax: 9, life: 18, shake: 4, shakeFrames: 8 },
      special: { count: 24, r: 38, sMin: 6, sMax: 12, life: 24, shake: 7, shakeFrames: 12 },
    }[moveKey] || { count: 8, r: 12, sMin: 3, sMax: 6, life: 12, shake: 1.5, shakeFrames: 4 };
    addParticles(fx, x, y, { count: spec.count, speedMin: spec.sMin, speedMax: spec.sMax, life: spec.life, color: CFG.palette.hitWarm });
    fx.rings.push({ x: x, y: y, r: spec.r * 0.4, maxR: spec.r * 2.2, life: spec.life, maxLife: spec.life, color: CFG.palette.hitWarm, width: 3 });
    if (moveKey === 'special') {
      fx.rings.push({ x: x, y: y, r: spec.r * 0.2, maxR: spec.r * 2.8, life: spec.life + 6, maxLife: spec.life + 6, color: '#FFFFFF', width: 2 });
    }
    addShake(fx, spec.shake, spec.shakeFrames);
  }

  function blockShield(fx, x, y, perfect) {
    addParticles(fx, x, y, { count: 6, speedMin: 1, speedMax: 3, life: 10, color: CFG.palette.blockIce });
    fx.rings.push({ x: x, y: y, r: 10, maxR: 46, life: 12, maxLife: 12, color: perfect ? '#FFFFFF' : CFG.palette.blockIce, width: 3 });
    if (perfect) {
      fx.rings.push({ x: x, y: y, r: 6, maxR: 60, life: 16, maxLife: 16, color: CFG.palette.blockIce, width: 2 });
    }
  }

  function breakBurst(fx, x, y) {
    addParticles(fx, x, y, { count: 20, speedMin: 4, speedMax: 10, life: 20, color: CFG.palette.breakPink });
    fx.rings.push({ x: x, y: y, r: 12, maxR: 80, life: 18, maxLife: 18, color: CFG.palette.breakPink, width: 4 });
    addShake(fx, 6, 10);
  }

  function addFloat(fx, x, y, text, color) {
    fx.floats.push({ x: x, y: y, text: text, color: color, life: 36, maxLife: 36 });
  }

  function addPrompt(fx, text, color) {
    fx.prompts.push({ text: text, color: color, life: 45, maxLife: 45 });
  }

  function addShake(fx, mag, frames) {
    if (mag > fx.shakeMag) fx.shakeMag = mag;
    if (frames > fx.shakeFrames) fx.shakeFrames = frames;
  }

  function addAfterimage(fx, playerIdx, snapshot) {
    var list = fx.afterimages[playerIdx];
    list.push(snapshot);
    if (list.length > CFG.maxAfterimages) list.shift();
  }

  // 每渲染帧更新（命中停顿期间特效/震动/提示继续更新）
  function update(fx) {
    for (var i = fx.particles.length - 1; i >= 0; i--) {
      var p = fx.particles[i];
      p.x += p.vx; p.y += p.vy;
      p.vy += 0.15; // 轻微重力
      p.rot += p.vr;
      p.life--;
      if (p.life <= 0) fx.particles.splice(i, 1);
    }
    for (var j = fx.rings.length - 1; j >= 0; j--) {
      var r = fx.rings[j];
      r.r += (r.maxR - r.r) * 0.25;
      r.life--;
      if (r.life <= 0) fx.rings.splice(j, 1);
    }
    for (var k = fx.floats.length - 1; k >= 0; k--) {
      var fl = fx.floats[k];
      fl.y -= 30 / 36; // 向上移动 30px、持续 36 帧
      fl.life--;
      if (fl.life <= 0) fx.floats.splice(k, 1);
    }
    for (var m = fx.prompts.length - 1; m >= 0; m--) {
      fx.prompts[m].life--;
      if (fx.prompts[m].life <= 0) fx.prompts.splice(m, 1);
    }
    if (fx.shakeFrames > 0) {
      fx.shakeFrames--;
      if (fx.shakeFrames === 0) fx.shakeMag = 0;
    }
    for (var p2 = 0; p2 < 2; p2++) {
      var list = fx.afterimages[p2];
      for (var n = list.length - 1; n >= 0; n--) {
        list[n].life--;
        if (list[n].life <= 0) list.splice(n, 1);
      }
    }
  }

  function shakeOffset(fx) {
    if (fx.shakeFrames <= 0 || fx.shakeMag <= 0) return { x: 0, y: 0 };
    var k = fx.shakeFrames / 12; // 幅度随剩余时间线性衰减
    var m = fx.shakeMag * Math.max(0, k);
    return { x: (Math.random() - 0.5) * 2 * m, y: (Math.random() - 0.5) * 2 * m };
  }

  global.RiftGame.effects = {
    createEffects: createEffects,
    addParticles: addParticles,
    hitSparks: hitSparks,
    blockShield: blockShield,
    breakBurst: breakBurst,
    addFloat: addFloat,
    addPrompt: addPrompt,
    addShake: addShake,
    addAfterimage: addAfterimage,
    update: update,
    shakeOffset: shakeOffset,
  };
})(window);
