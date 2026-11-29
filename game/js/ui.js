// 裂距 Rift Interval — 界面：HUD（血条/能量/格挡/计时/比分）、开始界面、暂停、
// 回合结算、最终胜利。字体仅用系统字体；血条为即时血量 + 延迟伤害条双层结构。
(function (global) {
  'use strict';
  var CFG = global.RiftGame.config;
  var PAL = CFG.palette;

  function bar(ctx, x, y, w, h, frac, color, bg) {
    ctx.fillStyle = bg || 'rgba(255,255,255,0.12)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, w * frac), h);
  }

  function drawHud(ctx, game) {
    var f0 = game.fighters[0], f1 = game.fighters[1];
    var m = game.match;
    ctx.textBaseline = 'alphabetic';
    // 角色名
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = PAL.uiText;
    ctx.textAlign = 'left';
    ctx.fillText(f0.def.name + ' · ' + f0.def.latin, 64, 40);
    ctx.textAlign = 'right';
    ctx.fillText(f1.def.name + ' · ' + f1.def.latin, 1216, 40);
    // 血条：P1 从右向左减少，P2 从左向右减少；低血量红色轮廓警告
    drawHealthBar(ctx, 64, 52, 450, 24, f0, false);
    drawHealthBar(ctx, 766, 52, 450, 24, f1, true);
    // 能量槽（50 点处高亮分割线表示必杀可用）
    drawEnergyBar(ctx, 64, 85, 220, 10, f0, false);
    drawEnergyBar(ctx, 996, 85, 220, 10, f1, true);
    // 格挡槽（低于 25 点警告色）
    drawGuardBar(ctx, 64, 105, 220, 6, f0, false);
    drawGuardBar(ctx, 996, 105, 220, 6, f1, true);
    // 回合计时器
    var secs = Math.max(0, Math.ceil(m.timer / 60));
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = secs <= 10 && m.phase === 'fight' ? PAL.lowHp : PAL.uiText;
    ctx.fillText(m.suddenDeath ? '—' : String(secs), 640, 84);
    // 回合比分圆点（靠近计时器的一侧）
    drawPips(ctx, 590, 64, m.wins[0], f0.def.color);
    drawPips(ctx, 690, 64, m.wins[1], f1.def.color);
    // 回合编号
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#9FB2C3';
    ctx.fillText('ROUND ' + m.round + (m.suddenDeath ? ' · SUDDEN DEATH' : ''), 640, 116);
    // 操作提示
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#8FA3B5';
    ctx.textAlign = 'center';
    ctx.fillText('P1  A/D 移动 · W 跳跃 · F 轻攻 · G 重攻 · H 必杀 · S 格挡 · Q 冲刺    |    P2  ←/→ 移动 · ↑ 跳跃 · J 轻攻 · K 重攻 · L 必杀 · I 格挡 · O 冲刺    |    Esc 暂停 · M 静音', 640, 668);
    ctx.fillText('鼠标左键 = P2 轻攻 · 右键按住 = P2 格挡', 640, 694);
    // 提示文字（PUNISH / COUNTER / PERFECT GUARD）
    game.effects.prompts.forEach(function (pr, i) {
      ctx.globalAlpha = Math.max(0, pr.life / pr.maxLife);
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillStyle = pr.color;
      ctx.fillText(pr.text, 640, 220 + i * 44);
    });
    ctx.globalAlpha = 1;
  }

  function drawHealthBar(ctx, x, y, w, h, f, rightAligned) {
    var hpFrac = f.hp / CFG.maxHp;
    var delayedFrac = f.delayedHp / CFG.maxHp;
    // 底框
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    // 延迟伤害条（黄色）
    ctx.fillStyle = '#FACC15';
    if (rightAligned) ctx.fillRect(x + w - w * delayedFrac, y, w * delayedFrac, h);
    else ctx.fillRect(x, y, w * delayedFrac, h);
    // 即时血量
    var col = hpFrac <= 0.25 ? PAL.lowHp : f.def.color;
    ctx.fillStyle = col;
    if (rightAligned) ctx.fillRect(x + w - w * hpFrac, y, w * hpFrac, h);
    else ctx.fillRect(x, y, w * hpFrac, h);
    // 低血量红色轮廓
    if (hpFrac <= 0.25) {
      ctx.strokeStyle = PAL.lowHp;
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
    }
    // 数值
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = PAL.uiText;
    ctx.textAlign = rightAligned ? 'right' : 'left';
    ctx.fillText(String(Math.max(0, Math.round(f.hp))), rightAligned ? x + w - 6 : x + 6, y + h - 6);
  }

  function drawEnergyBar(ctx, x, y, w, h, f, rightAligned) {
    var frac = f.energy / CFG.maxEnergy;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = f.energyFlash > 0 && (f.energyFlash % 2 === 0) ? '#FFFFFF' : '#38BDF8';
    if (rightAligned) ctx.fillRect(x + w - w * frac, y, w * frac, h);
    else ctx.fillRect(x, y, w * frac, h);
    // 50 点分割线（必杀可用）
    ctx.fillStyle = '#F8FAFC';
    var sx = rightAligned ? x + w - w * 0.5 : x + w * 0.5;
    ctx.fillRect(sx - 1, y - 2, 2, h + 4);
  }

  function drawGuardBar(ctx, x, y, w, h, f, rightAligned) {
    var frac = f.guard / CFG.maxGuard;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = frac < 0.25 ? '#F59E0B' : '#A5D8FF';
    if (rightAligned) ctx.fillRect(x + w - w * frac, y, w * frac, h);
    else ctx.fillRect(x, y, w * frac, h);
  }

  function drawPips(ctx, cx, y, wins, color) {
    for (var i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(cx + i * 18 - 9, y, 7, 0, Math.PI * 2);
      if (i < wins) {
        ctx.fillStyle = color;
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  function drawCenterPanel(ctx, w, h, alpha) {
    ctx.fillStyle = 'rgba(11,18,28,' + (alpha === undefined ? 0.82 : alpha) + ')';
    var x = (1280 - w) / 2, y = (720 - h) / 2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    return { x: x, y: y, w: w, h: h };
  }

  function drawTitle(ctx, game) {
    ctx.fillStyle = 'rgba(11,18,28,0.45)';
    ctx.fillRect(0, 0, 1280, 720);
    var p = drawCenterPanel(ctx, 760, 480, 0.88);
    ctx.textAlign = 'center';
    ctx.fillStyle = PAL.uiText;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('裂距', 640, p.y + 100);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = '#2DD4BF';
    ctx.fillText('RIFT INTERVAL', 640, p.y + 140);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = '#C7D3DD';
    ctx.fillText('同屏双人对战 · 距离控制 · 读招反击 · 三局两胜', 640, p.y + 178);
    // 双方角色
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = '#2DD4BF';
    ctx.fillText('折汐 ZEXI · 流线破阵者', 400, p.y + 226);
    ctx.fillStyle = '#F97316';
    ctx.fillText('砧曜 ZHENYAO · 重力铸造师', 880, p.y + 226);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#9FB2C3';
    ctx.fillText('高机动 · 近距离压制 · 快速反击', 400, p.y + 254);
    ctx.fillText('中远距离控制 · 高伤害 · 预判压制', 880, p.y + 254);
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = '#FACC15';
    ctx.fillText('按 Enter 或点击「开始比赛」', 640, p.y + 316);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#8FA3B5';
    ctx.fillText('P1：A/D 移动 · W 跳跃 · F 轻攻 · G 重攻 · H 必杀 · S 格挡 · Q 冲刺', 640, p.y + 356);
    ctx.fillText('P2：←/→ 移动 · ↑ 跳跃 · J 轻攻 · K 重攻 · L 必杀 · I 格挡 · O 冲刺（或数字键盘）', 640, p.y + 384);
    ctx.fillText('Esc 暂停 · M 静音 · 鼠标左键 = P2 轻攻 · 右键按住 = P2 格挡', 640, p.y + 412);
    game.titleButton = { x: 490, y: p.y + 316 - 30, w: 300, h: 44 };
  }

  function drawCountdown(ctx, game) {
    var m = game.match;
    var n = 3 - Math.floor(m.phaseFrame / 60);
    ctx.textAlign = 'center';
    ctx.font = 'bold 120px system-ui, sans-serif';
    ctx.fillStyle = PAL.uiText;
    ctx.fillText('ROUND ' + m.round, 640, 300);
    ctx.font = 'bold 160px system-ui, sans-serif';
    ctx.fillStyle = '#FACC15';
    ctx.fillText(String(Math.max(1, n)), 640, 470);
  }

  function drawFightBanner(ctx, game) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 96px system-ui, sans-serif';
    ctx.fillStyle = '#FACC15';
    ctx.fillText('FIGHT!', 640, 380);
  }

  function drawKoBanner(ctx, game) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 110px system-ui, sans-serif';
    ctx.fillStyle = PAL.lowHp;
    ctx.fillText('K.O.', 640, 380);
  }

  function drawSuddenDeath(ctx) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillStyle = '#FACC15';
    ctx.fillText('SUDDEN DEATH', 640, 300);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = PAL.uiText;
    ctx.fillText('双方生命 1 点 · 先击倒对方者获胜', 640, 340);
  }

  function drawPause(ctx, game) {
    ctx.fillStyle = 'rgba(11,18,28,0.6)';
    ctx.fillRect(0, 0, 1280, 720);
    var p = drawCenterPanel(ctx, 460, 300, 0.9);
    ctx.textAlign = 'center';
    ctx.fillStyle = PAL.uiText;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('已暂停', 640, p.y + 80);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = '#C7D3DD';
    ctx.fillText('Esc 继续 · M ' + (game.audio.muted ? '取消静音' : '静音'), 640, p.y + 140);
    ctx.fillText('点击任意处继续', 640, p.y + 180);
  }

  function hitRate(s) {
    if (s.attacks === 0) return '—';
    return Math.round(s.hits / s.attacks * 100) + '%';
  }

  function drawRoundEnd(ctx, game) {
    var m = game.match;
    var w = game.fighters[m.roundWinner];
    var p = drawCenterPanel(ctx, 720, 380, 0.88);
    ctx.textAlign = 'center';
    ctx.fillStyle = w.def.color;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(w.def.name + ' 赢下第 ' + m.round + ' 回合', 640, p.y + 70);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = PAL.uiText;
    ctx.fillText('比分  ' + m.wins[0] + ' : ' + m.wins[1], 640, p.y + 112);
    // 双方四项数据
    ctx.font = '18px system-ui, sans-serif';
    var rows = [
      ['攻击命中率', function (s) { return hitRate(s); }],
      ['精准格挡', function (s) { return String(s.perfectGuards); }],
      ['惩罚攻击', function (s) { return String(s.punishes); }],
      ['抢攻反击', function (s) { return String(s.counters); }],
    ];
    ctx.fillStyle = '#9FB2C3';
    ctx.fillText('折汐', 420, p.y + 160);
    ctx.fillText('砧曜', 860, p.y + 160);
    rows.forEach(function (row, i) {
      var y = p.y + 196 + i * 34;
      ctx.fillStyle = '#8FA3B5';
      ctx.fillText(row[0], 640, y);
      ctx.fillStyle = PAL.uiText;
      ctx.fillText(row[1](game.fighters[0].stats), 420, y);
      ctx.fillText(row[1](game.fighters[1].stats), 860, y);
    });
  }

  function drawVictory(ctx, game) {
    var m = game.match;
    var w = game.fighters[m.matchWinner];
    // 背景降低亮度
    ctx.fillStyle = 'rgba(5,8,12,0.55)';
    ctx.fillRect(0, 0, 1280, 720);
    // 获胜角色专属光效
    if (w.def.id === 'zexi') {
      ctx.save();
      ctx.translate(360, 360);
      ctx.rotate(-0.5);
      ctx.fillStyle = 'rgba(45,212,191,0.18)';
      ctx.fillRect(-260, -40, 520, 80);
      ctx.restore();
    } else {
      ctx.strokeStyle = 'rgba(249,115,22,0.5)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(360, 360, 190, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(360, 360, 150, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = w.def.color;
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText(w.def.name + ' 获胜！', 620, 300);
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillStyle = PAL.uiText;
    ctx.fillText('P' + (m.matchWinner + 1) + ' · ' + w.def.latin + ' · ' + w.def.title, 620, 348);
    ctx.fillText('比分  ' + m.wins[0] + ' : ' + m.wins[1], 620, 392);
    // 整场统计
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = '#C7D3DD';
    var ms = m.matchStats[m.matchWinner];
    ctx.fillText('整场：命中率 ' + hitRate(ms) + ' · 精准格挡 ' + ms.perfectGuards +
      ' · 惩罚 ' + ms.punishes + ' · 抢攻 ' + ms.counters, 620, 440);
    // 按钮
    game.victoryButtons = [
      { id: 'rematch', label: '再战一场', x: 620, y: 490, w: 200, h: 46 },
      { id: 'swap', label: '交换角色', x: 620, y: 546, w: 200, h: 46 },
      { id: 'home', label: '返回首页', x: 850, y: 490, w: 200, h: 46 },
    ];
    game.victoryButtons.forEach(function (b) {
      ctx.fillStyle = '#1E3A4C';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = PAL.uiText;
      ctx.font = '20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.label, b.x + b.w / 2, b.y + 31);
    });
  }

  global.RiftGame.ui = {
    drawHud: drawHud,
    drawTitle: drawTitle,
    drawCountdown: drawCountdown,
    drawFightBanner: drawFightBanner,
    drawKoBanner: drawKoBanner,
    drawSuddenDeath: drawSuddenDeath,
    drawPause: drawPause,
    drawRoundEnd: drawRoundEnd,
    drawVictory: drawVictory,
  };
})(window);
