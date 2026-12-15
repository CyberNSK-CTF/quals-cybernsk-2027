
const Charts = {
  _prep(canvas, hCss) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 600, h = hCss || canvas.clientHeight || 200;
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.height = h + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  },

  line(canvas, series, opts = {}) {
    const { ctx, w, h } = this._prep(canvas, opts.height);
    const pad = { l: 40, r: 12, t: 12, b: 22 };
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    let min = Infinity, max = -Infinity, n = 0;
    for (const s of series) for (const v of s.data) { if (v < min) min = v; if (v > max) max = v; n = Math.max(n, s.data.length); }
    if (min === max) { max = min + 1; }
    const pad2 = (max - min) * 0.08; min -= pad2; max += pad2;
    const X = (i) => pad.l + (i / (n - 1)) * iw;
    const Y = (v) => pad.t + ih - ((v - min) / (max - min)) * ih;

    ctx.strokeStyle = 'rgba(80,110,170,.14)'; ctx.lineWidth = 1; ctx.fillStyle = '#5f6f92';
    ctx.font = '10px "JetBrains Mono",monospace';
    for (let i = 0; i <= 4; i++) {
      const v = min + (max - min) * (i / 4), y = Y(v);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillText(v.toFixed(opts.dp ?? 0), 4, y + 3);
    }
    for (const s of series) {
      ctx.beginPath();
      s.data.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
      if (s.fill) {
        ctx.lineTo(X(s.data.length - 1), pad.t + ih); ctx.lineTo(X(0), pad.t + ih); ctx.closePath();
        const grd = ctx.createLinearGradient(0, pad.t, 0, pad.t + ih);
        grd.addColorStop(0, s.color + '55'); grd.addColorStop(1, s.color + '00');
        ctx.fillStyle = grd; ctx.fill();
        ctx.beginPath(); s.data.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
      }
      ctx.strokeStyle = s.color; ctx.lineWidth = 1.8; ctx.stroke();
    }
    if (opts.legend) {
      let lx = pad.l;
      for (const s of series) {
        ctx.fillStyle = s.color; ctx.fillRect(lx, 2, 9, 9);
        ctx.fillStyle = '#93a2c0'; ctx.fillText(s.label, lx + 13, 10);
        lx += 22 + ctx.measureText(s.label).width;
      }
    }
  },

  spark(canvas, data, color = '#4d8dff') {
    const { ctx, w, h } = this._prep(canvas);
    let min = Math.min(...data), max = Math.max(...data); if (min === max) max = min + 1;
    const X = (i) => (i / (data.length - 1)) * w, Y = (v) => h - ((v - min) / (max - min)) * (h - 4) - 2;
    ctx.beginPath(); data.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
    const grd = ctx.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, color + '44'); grd.addColorStop(1, color + '00');
    ctx.fillStyle = grd; ctx.fill();
    ctx.beginPath(); data.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
    ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke();
  },

  bars(canvas, items, opts = {}) {
    const { ctx, w, h } = this._prep(canvas, opts.height);
    const pad = { l: 8, r: 8, t: 8, b: 34 };
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    const max = Math.max(...items.map((i) => i.value), 1);
    const bw = iw / items.length;
    ctx.font = '10px "JetBrains Mono",monospace';
    items.forEach((it, i) => {
      const bh = (it.value / max) * ih;
      const x = pad.l + i * bw + bw * 0.18, y = pad.t + ih - bh, ww = bw * 0.64;
      const grd = ctx.createLinearGradient(0, y, 0, pad.t + ih);
      grd.addColorStop(0, (it.color || '#4d8dff')); grd.addColorStop(1, (it.color || '#4d8dff') + '33');
      ctx.fillStyle = grd; roundRect(ctx, x, y, ww, bh, 3); ctx.fill();
      ctx.fillStyle = '#93a2c0'; ctx.save(); ctx.translate(x + ww / 2, pad.t + ih + 6);
      ctx.rotate(-0.5); ctx.textAlign = 'right'; ctx.fillText(it.label, 0, 8); ctx.restore();
      ctx.fillStyle = '#dfe7f5'; ctx.textAlign = 'center'; ctx.fillText(String(it.value), x + ww / 2, y - 4); ctx.textAlign = 'left';
    });
  },
};
function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2); ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
