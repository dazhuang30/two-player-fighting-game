// 裂距 Rift Interval — 渲染：舞台四层、角色矢量骨骼、动作姿态、特效绘制。
// 全部画面 Canvas 2D 程序化绘制，不使用任何外部图片；角色 12 个部件，
// 各部件以关节坐标连接；攻击动画的蓄力/释放/复位严格对应帧阶段。
(function (global) {
  'use strict';
  var CFG = global.RiftGame.config;
  var PAL = CFG.palette;

  function limb(ctx, x1, y1, x2, y2, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function disc(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function rr(ctx, x, y, w, h, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
  }

  // ---- 舞台「潮汐铸造台」：远景 / 中景 / 近景 / 战斗层 ----
  function drawStage(ctx, game, time) {
    var W = CFG.canvas.width, H = CFG.canvas.height, GY = CFG.groundY;
    // 天空
    var sky = ctx.createLinearGradient(0, 0, 0, GY);
    sky.addColorStop(0, '#0B121C');
    sky.addColorStop(0.55, '#101923');
    sky.addColorStop(1, '#16242F');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, GY + 2);
    // 海平线
    ctx.fillStyle = '#1B2E3C';
    ctx.fillRect(0, 500, W, 80);
    ctx.strokeStyle = '#2DD4BF';
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 502);
    ctx.lineTo(W, 502);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // 远景：潮汐能源塔剪影
    ctx.fillStyle = PAL.farBuild;
    drawTower(ctx, 150, 500, 60, 340);
    drawTower(ctx, 1060, 500, 80, 380);
    drawTower(ctx, 640, 500, 44, 300);
    ctx.fillStyle = '#2DD4BF';
    ctx.globalAlpha = 0.5 + 0.3 * Math.sin(time / 240); // 背景灯光呼吸 4 秒
    disc(ctx, 150, 168, 5, '#2DD4BF');
    disc(ctx, 1060, 128, 6, '#2DD4BF');
    disc(ctx, 640, 208, 4, '#2DD4BF');
    ctx.globalAlpha = 1;
    // 中景：工业管道与龙门吊（静态，不遮挡角色）
    ctx.fillStyle = PAL.midSteel;
    ctx.fillRect(0, 430, W, 14);
    ctx.fillRect(240, 300, 18, 130);
    ctx.fillRect(980, 280, 18, 150);
    ctx.fillRect(700, 330, 14, 120);
    ctx.fillRect(820, 330, 14, 120);
    ctx.fillRect(690, 318, 154, 14);
    ctx.strokeStyle = '#4A6B7E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(767, 332);
    ctx.lineTo(767, 372);
    ctx.stroke();
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(759, 372, 16, 12);
    ctx.fillStyle = '#3D5A6E';
    ctx.fillRect(60, 470, 120, 10);
    ctx.fillRect(1100, 460, 120, 10);
    // 近景：平台护栏与警示灯（不遮挡角色）
    ctx.fillStyle = '#1E2F3D';
    ctx.fillRect(0, 548, W, 8);
    for (var i = 0; i < 13; i++) {
      ctx.fillRect(40 + i * 100, 520, 6, 28);
    }
    var blink = Math.sin(time / 30) > 0;
    ctx.fillStyle = blink ? '#F97316' : '#7A4A22';
    disc(ctx, 90, 516, 4, blink ? '#F97316' : '#7A4A22');
    disc(ctx, 1190, 516, 4, blink ? '#F97316' : '#7A4A22');
    // 地面
    ctx.fillStyle = PAL.ground;
    ctx.fillRect(0, GY, W, H - GY);
    ctx.strokeStyle = PAL.groundEdge;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, GY);
    ctx.lineTo(W, GY);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.5;
    for (var g = 0; g < 6; g++) {
      ctx.beginPath();
      ctx.moveTo(180 + g * 190, GY + 4);
      ctx.lineTo(120 + g * 210, H);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // 地面拼接缝与警示标记
    ctx.fillStyle = '#FACC15';
    ctx.globalAlpha = 0.35;
    for (var s = 0; s < 8; s++) {
      ctx.fillRect(120 + s * 150, GY + 96, 46, 6);
    }
    ctx.globalAlpha = 1;
  }

  function drawTower(ctx, x, baseY, w, h) {
    ctx.beginPath();
    ctx.moveTo(x - w / 2, baseY);
    ctx.lineTo(x - w / 4, baseY - h);
    ctx.lineTo(x + w / 4, baseY - h);
    ctx.lineTo(x + w / 2, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x - w / 2 - 8, baseY - h - 14, w + 16, 10);
  }

  // ---- 角色骨骼姿态 ----
  // 局部坐标：原点在双脚中心地面处，y 向上为负；绘制时按 facing 做 x 镜像。
  function poseFor(f) {
    var t = f.animTime;
    var p = {
      lean: 0, crouch: 0, bob: Math.sin(t / 48 * Math.PI * 2) * 2,
      armF: [1.2, 1.5], armB: [1.9, 1.6], // [上臂角, 前臂角]
      legF: [1.35, 1.6], legB: [1.75, 1.45], // [大腿角, 小腿角]
      headTilt: 0, glow: 0, // 必杀蓄力光晕
    };
    var prog = 0;
    if (f.attack) {
      var mv = f.attack.move, fr = f.attack.frame;
      if (fr < mv.startup) prog = fr / mv.startup; // 蓄力 0→1
      else if (fr < mv.startup + mv.active) prog = 1; // 释放
      else prog = Math.max(0, 1 - (fr - mv.startup - mv.active) / mv.recovery); // 复位
    }
    switch (f.state) {
      case 'Walk': {
        var ph = (t % 16) / 16 * Math.PI * 2;
        p.legF = [1.57 + Math.sin(ph) * 0.5, 1.57 + Math.sin(ph + 1.2) * 0.4];
        p.legB = [1.57 + Math.sin(ph + Math.PI) * 0.5, 1.57 + Math.sin(ph + Math.PI + 1.2) * 0.4];
        p.armF = [1.2 + Math.sin(ph + Math.PI) * 0.3, 1.5];
        p.armB = [1.9 + Math.sin(ph) * 0.3, 1.6];
        p.lean = 0.08;
        break;
      }
      case 'Startup':
        p.lean = -0.12 * prog;
        p.crouch = 4 * prog;
        p.armF = [1.2 + 1.3 * prog, 1.5 - 0.8 * prog]; // 蓄力后拉
        p.armB = [1.9 - 0.4 * prog, 1.6];
        p.legF = [1.2, 1.7];
        p.legB = [1.9, 1.3];
        if (f.attack && f.attack.key === 'special') p.glow = prog;
        break;
      case 'Active':
        p.lean = 0.18;
        p.armF = [0.05, 0.05]; // 攻击臂完全伸出
        p.armB = [2.4, 1.2];
        p.legF = [1.1, 1.7];
        p.legB = [2.0, 1.2];
        if (f.attack && f.attack.key === 'special') p.glow = 1;
        break;
      case 'Recovery':
        p.lean = 0.1 * prog;
        p.armF = [0.05 + (1.2 - 0.05) * (1 - prog), 0.05 + (1.5 - 0.05) * (1 - prog)];
        p.armB = [2.4 - 0.5 * (1 - prog), 1.2 + 0.4 * (1 - prog)];
        break;
      case 'Guard':
        p.crouch = 10;
        p.armF = [0.9, -1.2]; // 双臂护住身体，前臂竖起
        p.armB = [2.2, -1.9];
        p.legF = [1.1, 1.9];
        p.legB = [2.0, 1.1];
        p.lean = -0.05;
        break;
      case 'Blockstun':
        p.crouch = 10;
        p.armF = [0.9, -1.2];
        p.armB = [2.2, -1.9];
        p.lean = -0.12;
        break;
      case 'Hitstun':
        p.lean = -0.25;
        p.headTilt = -0.3;
        p.armF = [2.6, 0.8];
        p.armB = [0.4, 1.0];
        p.legF = [1.4, 1.5];
        p.legB = [1.8, 1.5];
        break;
      case 'GuardBreak':
        p.lean = -0.4;
        p.headTilt = -0.4;
        p.armF = [2.8, 0.4];
        p.armB = [0.3, 0.6];
        p.crouch = 6;
        break;
      case 'JumpStart':
        p.crouch = 14;
        p.armF = [1.6, 1.2];
        p.armB = [2.2, 1.2];
        p.legF = [1.0, 2.0];
        p.legB = [2.1, 0.9];
        break;
      case 'Airborne':
        p.legF = [0.9, 2.2]; // 收腿
        p.legB = [1.2, 2.4];
        p.armF = [0.6, 1.0];
        p.armB = [2.6, 1.0];
        break;
      case 'Landing':
        p.crouch = 16;
        p.armF = [1.4, 1.3];
        p.armB = [2.0, 1.3];
        break;
      case 'Dash':
        p.lean = 0.35;
        var dph = (t % 8) / 8 * Math.PI * 2;
        p.legF = [1.57 + Math.sin(dph) * 0.7, 1.57 + Math.sin(dph + 1.0) * 0.6];
        p.legB = [1.57 + Math.sin(dph + Math.PI) * 0.7, 1.57 + Math.sin(dph + Math.PI + 1.0) * 0.6];
        p.armF = [2.2, 0.8];
        p.armB = [2.6, 0.8];
        break;
      case 'Victory':
        p.armF = [-1.4, -0.2]; // 胜利专属姿势：单臂高举
        p.armB = [1.8, 1.4];
        p.lean = -0.06;
        p.bob = Math.sin(t / 24 * Math.PI * 2) * 3;
        break;
      default:
        break;
    }
    return p;
  }

  function drawFighter(ctx, f, opts) {
    var def = f.def, H = def.height;
    var legLen = H * 0.48, torsoLen = H * 0.34, headR = H * 0.105; // 头部略放大，便于辨认
    var upperArm = H * 0.2, forearm = H * 0.18;
    var flat = opts && opts.flat; // 残影：单色半透明剪影
    var alpha = opts && opts.alpha !== undefined ? opts.alpha : 1;
    var scale = opts && opts.scale ? opts.scale : 1;
    var pose = poseFor(f);

    ctx.save();
    ctx.translate(f.x, CFG.groundY - f.y);
    ctx.scale(f.facing * scale, scale);
    ctx.globalAlpha = alpha;

    if (f.state === 'KO') {
      drawFallen(ctx, f, def);
      ctx.restore();
      return;
    }

    var hipY = -legLen + pose.crouch;
    var chestY = hipY - torsoLen + pose.bob * 0.3;
    var leanX = Math.sin(pose.lean) * torsoLen * 0.8;
    var chestX = leanX;
    var headX = chestX + Math.sin(pose.lean + pose.headTilt) * (torsoLen + headR);
    var headY = chestY - headR - 4 + pose.bob * 0.3;

    // 脚下阴影
    if (!flat) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 4, def.width * 0.62, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    var col = flat ? '#FFFFFF' : def.color;
    var dark = flat ? '#FFFFFF' : def.dark;
    var light = flat ? '#FFFFFF' : def.light;
    var skin = flat ? '#FFFFFF' : (def.id === 'zexi' ? '#E8D9C8' : '#C9A186');

    // 后腿、后臂（先画，在身体后方）
    drawLeg(ctx, 0, hipY, pose.legB, legLen, dark, def);
    drawArm(ctx, chestX - 8, chestY + 8, pose.armB, upperArm, forearm, dark, def, false);
    // 躯干
    if (def.id === 'zexi') {
      // 三角形护甲、修长躯干
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(chestX - 16, chestY + 4);
      ctx.lineTo(chestX + 16, chestY + 4);
      ctx.lineTo(chestX + 5, hipY);
      ctx.lineTo(chestX - 7, hipY);
      ctx.closePath();
      ctx.fill();
      // 不对称短披风
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(chestX - 10, chestY + 2);
      ctx.lineTo(chestX - 30, hipY - 6);
      ctx.lineTo(chestX - 12, hipY + 2);
      ctx.closePath();
      ctx.fill();
    } else {
      // 梯形躯干、方形护肩
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(chestX - 20, chestY + 4);
      ctx.lineTo(chestX + 20, chestY + 4);
      ctx.lineTo(chestX + 15, hipY);
      ctx.lineTo(chestX - 15, hipY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = dark;
      rr(ctx, chestX - 24, chestY - 2, 14, 12, 3, dark);
      rr(ctx, chestX + 10, chestY - 2, 14, 12, 3, dark);
    }
    // 前腿
    drawLeg(ctx, 0, hipY, pose.legF, legLen, col, def);
    // 前臂
    var handPos = drawArm(ctx, chestX + 8, chestY + 8, pose.armF, upperArm, forearm, col, def, true);
    // 必杀蓄力光晕
    if (pose.glow > 0 && !flat) {
      var glowR = 10 + 26 * pose.glow;
      var grad = ctx.createRadialGradient(handPos.x, handPos.y, 2, handPos.x, handPos.y, glowR);
      grad.addColorStop(0, light);
      grad.addColorStop(0.5, col);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.25 + 0.55 * pose.glow;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(handPos.x, handPos.y, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = alpha;
    }
    // 头部
    disc(ctx, headX, headY, headR, skin);
    if (def.id === 'zexi') {
      // 银白短发 + 青色护目镜
      ctx.fillStyle = '#E8E8E8';
      ctx.beginPath();
      ctx.arc(headX, headY - 2, headR + 1, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      rr(ctx, headX - headR, headY - 3, headR * 2, 5, 2, col);
      disc(ctx, headX + headR * 0.4, headY + 1, 2.5, '#0B121C');
    } else {
      // 暗铜护甲头 + 单侧目镜
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(headX, headY - 2, headR + 1, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = light;
      rr(ctx, headX - headR * 0.8, headY - 3, headR * 1.4, 5, 2, light);
      disc(ctx, headX + headR * 0.35, headY + 2, 2.5, '#0B121C');
    }
    // 受击闪白
    if (f.flash > 0 && !flat) {
      ctx.globalAlpha = Math.min(0.8, f.flash * 0.25);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(headX, headY, headR + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = alpha;
    }
    ctx.restore();
  }

  function drawLeg(ctx, hipX, hipY, angles, legLen, color, def) {
    var thigh = legLen / 2, shin = legLen / 2;
    var kx = hipX + Math.cos(angles[0]) * thigh;
    var ky = hipY + Math.sin(angles[0]) * thigh;
    var fx = kx + Math.cos(angles[1]) * shin;
    var fy = ky + Math.sin(angles[1]) * shin;
    var w = def.id === 'zexi' ? 10 : 14;
    limb(ctx, hipX, hipY, kx, ky, color, w);
    limb(ctx, kx, ky, fx, fy, color, w - 1);
    // 脚
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(fx + 4, fy, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawArm(ctx, sx, sy, angles, upperLen, foreLen, color, def, isFront) {
    var ex = sx + Math.cos(angles[0]) * upperLen;
    var ey = sy + Math.sin(angles[0]) * upperLen;
    var hx = ex + Math.cos(angles[1]) * foreLen;
    var hy = ey + Math.sin(angles[1]) * foreLen;
    var w = def.id === 'zexi' ? 10 : (isFront && def.id === 'zhenyao' ? 17 : 14); // 砧曜前臂为巨型机械臂
    limb(ctx, sx, sy, ex, ey, color, w);
    limb(ctx, ex, ey, hx, hy, color, w - 1);
    // 手部 / 机械拳
    if (def.id === 'zhenyao' && isFront) {
      disc(ctx, hx, hy, 9, def.dark);
      ctx.strokeStyle = def.light;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, 9, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      disc(ctx, hx, hy, 6, def.light);
    }
    // 折汐流体能量护腕
    if (def.id === 'zexi') {
      ctx.strokeStyle = def.light;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ex, ey, 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    return { x: hx, y: hy };
  }

  function drawFallen(ctx, f, def) {
    // KO 倒下：身体横卧地面
    var L = def.height * 0.9;
    ctx.fillStyle = def.dark;
    rr(ctx, -L / 2, -14, L, 22, 10, def.dark);
    ctx.fillStyle = def.color;
    rr(ctx, -L / 2 + 8, -12, L * 0.55, 18, 8, def.color);
    disc(ctx, L / 2 + 6, -4, def.height * 0.085, '#E8D9C8');
    limb(ctx, -L / 2 + 10, 6, -L / 2 - 14, 2, def.color, 7);
    limb(ctx, L / 2 - 10, 6, L / 2 + 16, 2, def.color, 7);
  }

  // ---- 特效绘制 ----
  function drawEffects(ctx, game) {
    var fx = game.effects;
    fx.rings.forEach(function (r) {
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife);
      ctx.lineWidth = r.width;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    fx.particles.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.shape === 'tri') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.8, p.size);
        ctx.lineTo(-p.size * 0.8, p.size);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'line') {
        ctx.fillRect(-p.size, -1.5, p.size * 2, 3);
      } else {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    });
    ctx.globalAlpha = 1;
    fx.floats.forEach(function (fl) {
      ctx.globalAlpha = Math.max(0, fl.life / fl.maxLife);
      ctx.fillStyle = fl.color;
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(fl.text, fl.x, fl.y);
    });
    ctx.globalAlpha = 1;
  }

  function drawAfterimages(ctx, game) {
    game.fighters.forEach(function (f, i) {
      game.effects.afterimages[i].forEach(function (snap) {
        ctx.save();
        ctx.globalAlpha = snap.life / snap.maxLife * 0.3;
        drawFighter(ctx, snap.fighter, { flat: true, alpha: 1 });
        ctx.restore();
      });
    });
  }

  global.RiftGame.renderer = {
    drawStage: drawStage,
    drawFighter: drawFighter,
    drawEffects: drawEffects,
    drawAfterimages: drawAfterimages,
  };
})(window);
