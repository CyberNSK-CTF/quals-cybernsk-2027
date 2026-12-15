class OrbitMap {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.sats = [];
    this.prev = null; this.next = null; this.tPrev = 0; this.tNext = 0;
    this.stations = [];
    this.planes = [];
    this.selected = null;
    this.track = [];
    this.footprintAlt = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this._resize();
    window.addEventListener('resize', () => { this._resize(); this.draw(); });
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }
  _resize() {
    const w = this.c.clientWidth || 900;
    const fill = this.c.dataset && this.c.dataset.fill === '1';
    let h = fill ? this.c.clientHeight : 0;
    if (!h || h < 80) { h = Math.round(w * 0.5); if (!fill) this.c.style.height = h + 'px'; }
    this.c.width = w * this.dpr; this.c.height = h * this.dpr;
    this.W = w; this.H = h;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }
  px(lon, lat) { return [(lon + 180) / 360 * this.W, (90 - lat) / 180 * this.H]; }

  setSnapshot(sats) {
    this.prev = this.next || sats;
    this.next = sats;
    this.tPrev = this.tNext || performance.now();
    this.tNext = performance.now();
    this.interval = Math.max(500, this.tNext - this.tPrev);
    this.tPrev = performance.now();
    if (!this.sats.length) this.sats = sats.map((s) => ({ ...s }));
  }
  setStations(st) { this.stations = st; }
  setPlanes(p) { this.planes = p || []; }
  setSelected(id, track, alt) { this.selected = id; this.track = track || []; this.footprintAlt = alt || 0; }

  _lerpSats(now) {
    if (!this.prev || !this.next) return;
    const k = Math.min(1, (now - this.tPrev) / (this.pollMs || 3000));
    const byId = Object.fromEntries(this.prev.map((s) => [s.id, s]));
    this.sats = this.next.map((n) => {
      const p = byId[n.id] || n;
      let lon = p.lon + (n.lon - p.lon) * k;
      if (Math.abs(n.lon - p.lon) > 180) lon = n.lon;
      const lat = p.lat + (n.lat - p.lat) * k;
      return { ...n, lon, lat };
    });
  }

  _loop(now) {
    this._lerpSats(now);
    this.draw();
    requestAnimationFrame(this._loop);
  }

  _subsolar() {
    const d = new Date();
    const start = Date.UTC(d.getUTCFullYear(), 0, 0);
    const day = (d - start) / 86400000;
    const decl = -23.44 * Math.cos((2 * Math.PI / 365) * (day + 10));
    const utcH = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
    const lon = -(utcH - 12) * 15;
    return { decl, lon };
  }

  draw() {
    const { ctx, W, H } = this;
    ctx.clearRect(0, 0, W, H);

    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#060a16'); g.addColorStop(1, '#04060e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);


    if (window.WORLD_LAND) {
      ctx.beginPath();
      for (const ring of window.WORLD_LAND) {
        for (let i = 0; i < ring.length; i++) {
          const [x, y] = this.px(ring[i][0], ring[i][1]);
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.closePath();
      }
      ctx.fillStyle = 'rgba(30,52,92,.55)';
      ctx.fill();
      ctx.lineWidth = 0.7; ctx.strokeStyle = 'rgba(90,140,220,.5)'; ctx.stroke();
    }


    this._drawNight();


    ctx.lineWidth = 0.5; ctx.strokeStyle = 'rgba(80,110,170,.16)';
    ctx.beginPath();
    for (let lon = -150; lon <= 150; lon += 30) { const [x] = this.px(lon, 0); ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let lat = -60; lat <= 60; lat += 30) { const [, y] = this.px(0, lat); ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(80,110,170,.28)'; ctx.beginPath();
    const [, ey] = this.px(0, 0); ctx.moveTo(0, ey); ctx.lineTo(W, ey); ctx.stroke();


    for (const p of this.planes) this._drawPlane(p);


    for (const st of this.stations) this._drawStation(st);


    if (this.selected && this.track.length) this._drawTrack();


    for (const s of this.sats) this._drawSat(s);
  }

  _drawNight() {
    const { ctx, W, H } = this;
    const { decl, lon: sunLon } = this._subsolar();
    const declR = decl * Math.PI / 180 || 1e-6;
    const pts = [];
    for (let lon = -180; lon <= 180; lon += 2) {
      const H2 = (lon - sunLon) * Math.PI / 180;
      let lat = Math.atan(-Math.cos(H2) / Math.tan(declR)) * 180 / Math.PI;
      pts.push(this.px(lon, lat));
    }
    ctx.save();
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    if (decl >= 0) { ctx.lineTo(W, H); ctx.lineTo(0, H); } else { ctx.lineTo(W, 0); ctx.lineTo(0, 0); }
    ctx.closePath();
    ctx.fillStyle = 'rgba(2,4,10,.5)';
    ctx.fill();

    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.strokeStyle = 'rgba(255,194,52,.28)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }

  _drawPlane(p) {
    const { ctx } = this;
    const [x, y] = this.px(p.lon, p.lat);
    ctx.save();
    ctx.translate(x, y); ctx.rotate((p.hdg || 0) * Math.PI / 180);
    ctx.fillStyle = p.onGround ? 'rgba(150,165,190,.5)' : '#ffc400';
    ctx.beginPath(); ctx.moveTo(0, -3.2); ctx.lineTo(2.2, 3); ctx.lineTo(0, 1.6); ctx.lineTo(-2.2, 3); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  _drawStation(st) {
    const { ctx } = this;
    const [x, y] = this.px(st.lon, st.lat);
    ctx.save();
    ctx.strokeStyle = st.status === 'operational' ? 'rgba(55,224,160,.4)' : 'rgba(255,194,52,.4)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.stroke();
    ctx.fillStyle = st.status === 'operational' ? '#37e0a0' : '#ffc234';
    ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 4, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(200,220,255,.75)'; ctx.font = '10px "JetBrains Mono",monospace';
    ctx.fillText(st.code || st.name, x + 8, y - 6);
    ctx.restore();
  }

  _drawTrack() {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    let prevX = null;
    for (const [lat, lon] of this.track) {
      const [x, y] = this.px(lon, lat);
      if (prevX !== null && Math.abs(x - prevX) > this.W / 2) ctx.moveTo(x, y);
      else (prevX === null ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
      prevX = x;
    }
    ctx.strokeStyle = 'rgba(122,168,255,.55)'; ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);

    const sel = this.sats.find((s) => s.id === this.selected);
    if (sel) {
      const R = 6371, alt = this.footprintAlt || sel.altKm || 500;
      const ang = Math.acos(R / (R + alt)) * 180 / Math.PI;
      const [cx, cy] = this.px(sel.lon, sel.lat);
      ctx.beginPath(); ctx.ellipse(cx, cy, (ang / 360) * this.W, (ang / 180) * this.H, 0, 0, 7);
      ctx.strokeStyle = 'rgba(77,141,255,.35)'; ctx.fillStyle = 'rgba(77,141,255,.06)';
      ctx.lineWidth = 1; ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  _drawSat(s) {
    const { ctx } = this;
    const [x, y] = this.px(s.lon, s.lat);
    const sel = s.id === this.selected;
    const col = sel ? '#7aa8ff' : ({ station: '#37d6d0', weather: '#ffc234', eo: '#4d8dff', science: '#a37bff', amateur: '#37e0a0' }[s.kind] || '#4d8dff');
    ctx.save();
    ctx.shadowColor = col; ctx.shadowBlur = sel ? 16 : 8;
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(x, y, sel ? 4.5 : 3, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    if (sel) {
      ctx.strokeStyle = 'rgba(122,168,255,.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.stroke();
    }
    ctx.fillStyle = sel ? '#eaf0ff' : 'rgba(200,220,255,.6)';
    ctx.font = (sel ? '10px' : '9px') + ' "JetBrains Mono",monospace';
    ctx.fillText(s.name.split(' ')[0], x + 6, y + 3);
    ctx.restore();
  }
}
