// 裂距 Rift Interval — 音效：全部 Web Audio API 实时合成，无音频文件，无背景音乐。
// OscillatorNode 波形 + GainNode 音量包络 + BiquadFilterNode；白噪声程序生成短时
// AudioBuffer 复用；主音量 35%，单个音效最大 Gain 0.25，最大同时播放 12 个。
(function (global) {
  'use strict';

  function createAudio() {
    return {
      ctx: null,
      master: null,
      noiseBuf: null,
      active: 0,
      muted: false,
      unlocked: false,
    };
  }

  function ensureCtx(au) {
    if (au.ctx) {
      if (au.ctx.state === 'suspended') au.ctx.resume();
      return au.ctx;
    }
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    var ctx = new AC();
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 6;
    comp.connect(ctx.destination);
    var master = ctx.createGain();
    master.gain.value = au.muted ? 0 : 0.35;
    master.connect(comp);
    au.ctx = ctx;
    au.master = master;
    // 1 秒白噪声，供所有噪声类音效复用
    var len = ctx.sampleRate;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    au.noiseBuf = buf;
    au.unlocked = true;
    return ctx;
  }

  function unlock(au) {
    ensureCtx(au);
  }

  function setMuted(au, muted) {
    au.muted = muted;
    if (au.master) au.master.gain.value = muted ? 0 : 0.35;
  }

  function tone(au, opts) {
    if (au.muted) return;
    var ctx = ensureCtx(au);
    if (!ctx || au.active >= 12) return;
    var dur = opts.dur || 0.1;
    var osc = ctx.createOscillator();
    osc.type = opts.type || 'sine';
    var t0 = ctx.currentTime;
    osc.frequency.setValueAtTime(opts.f0 || 440, t0);
    if (opts.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.f1), t0 + dur);
    var g = ctx.createGain();
    var peak = Math.min(0.25, opts.vol || 0.2);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(au.master);
    au.active++;
    osc.onended = function () { au.active--; };
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseHit(au, opts) {
    if (au.muted) return;
    var ctx = ensureCtx(au);
    if (!ctx || au.active >= 12 || !au.noiseBuf) return;
    var dur = opts.dur || 0.1;
    var src = ctx.createBufferSource();
    src.buffer = au.noiseBuf;
    src.loop = true;
    var flt = ctx.createBiquadFilter();
    flt.type = opts.filter || 'bandpass';
    flt.frequency.setValueAtTime(opts.f0 || 1000, ctx.currentTime);
    if (opts.f1) flt.frequency.exponentialRampToValueAtTime(Math.max(10, opts.f1), ctx.currentTime + dur);
    flt.Q.value = opts.q || 1;
    var g = ctx.createGain();
    var peak = Math.min(0.25, opts.vol || 0.15);
    var t0 = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(au.master);
    au.active++;
    src.onended = function () { au.active--; };
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  // ---- 全部音效（设计 §6） ----
  var SFX = {
    click: function (au) { tone(au, { type: 'sine', f0: 650, f1: 900, dur: 0.045, vol: 0.15 }); },
    countdown: function (au) { tone(au, { type: 'triangle', f0: 440, dur: 0.1, vol: 0.18 }); },
    fight: function (au) { tone(au, { type: 'square', f0: 440, f1: 660, dur: 0.18, vol: 0.2 }); },
    swingLightZexi: function (au) { noiseHit(au, { filter: 'highpass', f0: 1800, dur: 0.06, vol: 0.12 }); },
    swingLightZhenyao: function (au) { noiseHit(au, { filter: 'lowpass', f0: 900, dur: 0.075, vol: 0.12 }); },
    hitLight: function (au) { tone(au, { type: 'triangle', f0: 180, f1: 80, dur: 0.09, vol: 0.22 }); noiseHit(au, { filter: 'highpass', f0: 2000, dur: 0.05, vol: 0.08 }); },
    swingHeavy: function (au) { noiseHit(au, { filter: 'bandpass', f0: 1200, f1: 500, dur: 0.14, vol: 0.15 }); },
    hitHeavy: function (au) { tone(au, { type: 'sine', f0: 110, f1: 45, dur: 0.18, vol: 0.25 }); noiseHit(au, { filter: 'lowpass', f0: 800, dur: 0.1, vol: 0.1 }); },
    chargeZexi: function (au) { tone(au, { type: 'triangle', f0: 220, f1: 1000, dur: 0.18, vol: 0.18 }); },
    hitSpecialZexi: function (au) { tone(au, { type: 'sawtooth', f0: 600, f1: 160, dur: 0.24, vol: 0.22 }); noiseHit(au, { filter: 'bandpass', f0: 900, f1: 300, dur: 0.2, vol: 0.12 }); },
    chargeZhenyao: function (au) { tone(au, { type: 'triangle', f0: 80, f1: 240, dur: 0.3, vol: 0.2 }); tone(au, { type: 'square', f0: 60, f1: 120, dur: 0.3, vol: 0.1 }); },
    hitSpecialZhenyao: function (au) { tone(au, { type: 'sine', f0: 90, f1: 35, dur: 0.3, vol: 0.25 }); noiseHit(au, { filter: 'lowpass', f0: 400, dur: 0.25, vol: 0.12 }); },
    block: function (au) { tone(au, { type: 'triangle', f0: 800, dur: 0.1, vol: 0.15 }); tone(au, { type: 'triangle', f0: 1200, dur: 0.1, vol: 0.12 }); },
    perfectGuard: function (au) { tone(au, { type: 'sine', f0: 880, dur: 0.16, vol: 0.18 }); tone(au, { type: 'sine', f0: 1320, dur: 0.16, vol: 0.15 }); },
    guardBreak: function (au) { tone(au, { type: 'square', f0: 500, f1: 100, dur: 0.22, vol: 0.2 }); noiseHit(au, { filter: 'highpass', f0: 1500, dur: 0.15, vol: 0.1 }); },
    punish: function (au) { tone(au, { type: 'sine', f0: 1000, f1: 1500, dur: 0.1, vol: 0.18 }); },
    counter: function (au) { tone(au, { type: 'triangle', f0: 1000, f1: 700, dur: 0.08, vol: 0.16 }); },
    dash: function (au) { noiseHit(au, { filter: 'bandpass', f0: 1500, f1: 400, dur: 0.11, vol: 0.12 }); },
    jump: function (au) { tone(au, { type: 'sine', f0: 180, f1: 350, dur: 0.1, vol: 0.12 }); },
    land: function (au) { tone(au, { type: 'sine', f0: 80, f1: 40, dur: 0.09, vol: 0.15 }); noiseHit(au, { filter: 'lowpass', f0: 300, dur: 0.05, vol: 0.06 }); },
    energyFail: function (au) { tone(au, { type: 'triangle', f0: 220, f1: 160, dur: 0.08, vol: 0.15 }); },
    ko: function (au) { tone(au, { type: 'sine', f0: 120, f1: 40, dur: 0.45, vol: 0.25 }); tone(au, { type: 'triangle', f0: 90, f1: 30, dur: 0.45, vol: 0.15 }); },
    victory: function (au) {
      tone(au, { type: 'sine', f0: 392, dur: 0.2, vol: 0.18 });
      setTimeout(function () { tone(au, { type: 'sine', f0: 494, dur: 0.2, vol: 0.18 }); }, 180);
      setTimeout(function () { tone(au, { type: 'sine', f0: 659, dur: 0.24, vol: 0.18 }); }, 360);
    },
  };

  function play(au, name) {
    if (SFX[name]) SFX[name](au);
  }

  global.RiftGame.audio = {
    createAudio: createAudio,
    unlock: unlock,
    setMuted: setMuted,
    play: play,
  };
})(window);
