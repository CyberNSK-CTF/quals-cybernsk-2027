class OrbitGlobe {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.rot = { lon: 40 * Math.PI / 180, lat: -18 * Math.PI / 180 };
    this.zoom = 0.92;
    this.stations = [];
    this.sats = []; this.prev = null; this.next = null; this.tPrev = 0; this.pollMs = 3000;
    this.selected = null; this.track = [];
    this.dragging = false; this.autoSpin = true; this.last = null;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this._resize();
    window.addEventListener('resize', () => this._resize());
    this._bind();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }
  _resize() {
    const w = this.c.clientWidth || 700;
    const fill = this.c.dataset && this.c.dataset.fill === '1';
    let h = fill ? this.c.clientHeight : 0;
    if (!h || h < 80) { h = Math.max(360, Math.round(w * 0.62)); if (!fill) this.c.style.height = h + 'px'; }
    this.c.width = w * this.dpr; this.c.height = h * this.dpr;
    this.W = w; this.H = h; this.cx = w / 2; this.cy = h / 2;
    this.R = Math.min(w, h) * (fill ? 0.46 : 0.42) * this.zoom;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }
  _bind() {
    const down = (e) => { this.dragging = true; this.autoSpin = false; this.last = pt(e); this.c.style.cursor = 'grabbing'; };
    const move = (e) => {
      if (!this.dragging) return;
      const p = pt(e);
      this.rot.lon += (p.x - this.last.x) * 0.006;
      this.rot.lat += (p.y - this.last.y) * 0.006;
      this.rot.lat = Math.max(-Math.PI / 2 + 0.15, Math.min(Math.PI / 2 - 0.15, this.rot.lat));
      this.last = p;
    };
    const up = () => { this.dragging = false; this.c.style.cursor = 'grab'; setTimeout(() => (this.autoSpin = true), 4000); };
    const pt = (e) => { const t = e.touches ? e.touches[0] : e; return { x: t.clientX, y: t.clientY }; };
    this.c.style.cursor = 'grab';
    this.c.addEventListener('mousedown', down); window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    this.c.addEventListener('touchstart', (e) => { down(e); }, { passive: true });
    this.c.addEventListener('touchmove', (e) => { move(e); }, { passive: true });
    this.c.addEventListener('touchend', up);
    this.c.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom = Math.max(0.6, Math.min(2.2, this.zoom * (e.deltaY > 0 ? 0.92 : 1.08))); this._resize(); }, { passive: false });
  }
  setSnapshot(sats) { this.prev = this.next || sats; this.next = sats; this.tPrev = performance.now(); if (!this.sats.length) this.sats = sats.map((s) => ({ ...s })); }
  setStations(st) { this.stations = st; }
  setSelected(id, track) { this.selected = id; this.track = track || []; }


  _vec(latDeg, lonDeg, rMul = 1) {
    const lat = latDeg * Math.PI / 180, lon = lonDeg * Math.PI / 180;
    let x = Math.cos(lat) * Math.cos(lon), y = Math.cos(lat) * Math.sin(lon), z = Math.sin(lat);

    const cl = Math.cos(this.rot.lon), sl = Math.sin(this.rot.lon);
    let x1 = x * cl - y * sl, y1 = x * sl + y * cl, z1 = z;

    const ct = Math.cos(this.rot.lat), st = Math.sin(this.rot.lat);
    const y2 = y1 * ct - z1 * st, z2 = y1 * st + z1 * ct;

    return { sx: this.cx + x1 * this.R * rMul, sy: this.cy - z2 * this.R * rMul, depth: y2, front: y2 > 0 };
  }

  _lerp(now) {
    if (!this.prev || !this.next) return;
    const k = Math.min(1, (now - this.tPrev) / this.pollMs);
    const by = Object.fromEntries(this.prev.map((s) => [s.id, s]));
    this.sats = this.next.map((n) => { const p = by[n.id] || n; let lon = p.lon + (n.lon - p.lon) * k; if (Math.abs(n.lon - p.lon) > 180) lon = n.lon; return { ...n, lon, lat: p.lat + (n.lat - p.lat) * k }; });
  }
  _loop(now) {
    if (this.autoSpin && !this.dragging) this.rot.lon += 0.0016;
    this._lerp(now); this.draw(); requestAnimationFrame(this._loop);
  }

  _sun() {
    const d = new Date(); const start = Date.UTC(d.getUTCFullYear(), 0, 0); const day = (d - start) / 86400000;
    const decl = -23.44 * Math.cos((2 * Math.PI / 365) * (day + 10));
    const utcH = d.getUTCHours() + d.getUTCMinutes() / 60;
    return { lat: decl, lon: -(utcH - 12) * 15 };
  }

  draw() {
    const { ctx, cx, cy, R } = this;
    ctx.clearRect(0, 0, this.W, this.H);


    const glow = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.28);
    glow.addColorStop(0, 'rgba(77,141,255,.22)'); glow.addColorStop(1, 'rgba(77,141,255,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * 1.28, 0, 7); ctx.fill();


    const sun = this._sun(); const sv = this._vec(sun.lat, sun.lon);
    const lx = sv.front ? sv.sx : cx + (sv.sx - cx) * 0.2;
    const ly = sv.front ? sv.sy : cy + (sv.sy - cy) * 0.2;
    const disc = ctx.createRadialGradient(lx, ly, R * 0.1, cx, cy, R * 1.05);
    disc.addColorStop(0, '#12325e'); disc.addColorStop(0.5, '#0b1c3a'); disc.addColorStop(1, '#050a16');
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip();
    ctx.fillStyle = disc; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);


    ctx.strokeStyle = 'rgba(90,130,200,.18)'; ctx.lineWidth = 0.6;
    for (let lat = -60; lat <= 60; lat += 30) this._circle((lon) => [lat, lon]);
    for (let lon = 0; lon < 360; lon += 30) this._circle((lat) => [lat, lon], true);


    if (window.WORLD_LAND) {
      ctx.strokeStyle = 'rgba(120,170,240,.62)'; ctx.lineWidth = 0.8; ctx.fillStyle = 'rgba(40,72,124,.35)';
      for (const ring of window.WORLD_LAND) {
        ctx.beginPath(); let started = false; let anyFront = false;
        for (const [lon, lat] of ring) {
          const v = this._vec(lat, lon);
          if (v.front) { anyFront = true; started ? ctx.lineTo(v.sx, v.sy) : (ctx.moveTo(v.sx, v.sy), started = true); }
          else started = false;
        }
        if (anyFront) ctx.stroke();
      }
    }

    this._night(sun);
    ctx.restore();


    ctx.strokeStyle = 'rgba(122,168,255,.5)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();


    for (const st of this.stations) { const v = this._vec(st.lat, st.lon); if (!v.front) continue; this._station(v, st); }


    if (this.selected && this.track.length) this._orbit();


    for (const s of this.sats) this._sat(s);
  }

  _circle(fn, isMeridian) {
    const { ctx } = this; ctx.beginPath(); let started = false;
    for (let a = 0; a <= 360; a += 4) {
      const [lat, lon] = fn(a); const v = this._vec(lat, lon);
      if (v.front) { started ? ctx.lineTo(v.sx, v.sy) : (ctx.moveTo(v.sx, v.sy), started = true); } else started = false;
    }
    ctx.stroke();
  }

  _night(sun) {

    const { ctx, cx, cy, R } = this;

    const s = this._unit(sun.lat, sun.lon);

    let a = Math.abs(s[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const u = norm(cross(s, a)); const w = norm(cross(s, u));
    const pts = [];
    for (let t = 0; t <= 360; t += 6) {
      const r = t * Math.PI / 180;
      const p = [u[0] * Math.cos(r) + w[0] * Math.sin(r), u[1] * Math.cos(r) + w[1] * Math.sin(r), u[2] * Math.cos(r) + w[2] * Math.sin(r)];
      pts.push(this._projVec(p));
    }
    ctx.save(); ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.sx, p.sy) : ctx.moveTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(3,6,14,.5)';

    ctx.fill();
    ctx.restore();
  }

  _unit(latDeg, lonDeg) { const lat = latDeg * Math.PI / 180, lon = lonDeg * Math.PI / 180; return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)]; }
  _projVec(p, rMul = 1) {
    let [x, y, z] = p;
    const cl = Math.cos(this.rot.lon), sl = Math.sin(this.rot.lon);
    let x1 = x * cl - y * sl, y1 = x * sl + y * cl, z1 = z;
    const ct = Math.cos(this.rot.lat), st = Math.sin(this.rot.lat);
    const y2 = y1 * ct - z1 * st, z2 = y1 * st + z1 * ct;
    return { sx: this.cx + x1 * this.R * rMul, sy: this.cy - z2 * this.R * rMul, depth: y2, front: y2 > 0 };
  }

  _station(v, st) {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = st.status === 'operational' ? '#37e0a0' : '#ffc234';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.moveTo(v.sx, v.sy - 4); ctx.lineTo(v.sx + 4, v.sy); ctx.lineTo(v.sx, v.sy + 4); ctx.lineTo(v.sx - 4, v.sy); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(200,220,255,.7)'; ctx.font = '10px "JetBrains Mono",monospace';
    ctx.fillText(st.code || st.name, v.sx + 7, v.sy - 5);
    ctx.restore();
  }

  _orbit() {
    const { ctx } = this;
    ctx.save();
    for (let i = 1; i < this.track.length; i++) {
      const a = this._vec(this.track[i - 1][0], this.track[i - 1][1], 1 + 0.06);
      const b = this._vec(this.track[i][0], this.track[i][1], 1 + 0.06);
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy);
      ctx.strokeStyle = (a.front && b.front) ? 'rgba(122,168,255,.7)' : 'rgba(122,168,255,.16)';
      ctx.lineWidth = a.front && b.front ? 1.5 : 1; ctx.stroke();
    }
    ctx.restore();
  }

  _sat(s) {
    const { ctx } = this;
    const rMul = 1 + Math.min(0.5, (s.altKm || 500) / 6371 * 1.4);
    const v = this._vec(s.lat, s.lon, rMul);
    const behind = !v.front;

    const dc = Math.hypot(v.sx - this.cx, v.sy - this.cy);
    if (behind && dc < this.R) return;
    const sel = s.id === this.selected;
    const col = sel ? '#7aa8ff' : ({ station: '#37d6d0', weather: '#ffc234', eo: '#4d8dff', science: '#a37bff', amateur: '#37e0a0' }[s.kind] || '#4d8dff');
    ctx.save();

    const sub = this._vec(s.lat, s.lon, 1);
    if (v.front) { ctx.strokeStyle = col + '55'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(sub.sx, sub.sy); ctx.lineTo(v.sx, v.sy); ctx.stroke(); }
    ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = sel ? 14 : 7;
    ctx.beginPath(); ctx.arc(v.sx, v.sy, sel ? 4 : 2.6, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    if (sel) { ctx.strokeStyle = 'rgba(122,168,255,.6)'; ctx.beginPath(); ctx.arc(v.sx, v.sy, 8, 0, 7); ctx.stroke(); }
    ctx.fillStyle = sel ? '#eaf0ff' : 'rgba(210,225,255,.7)'; ctx.font = (sel ? '10px' : '9px') + ' "JetBrains Mono",monospace';
    ctx.fillText(s.name.split(' ')[0], v.sx + 6, v.sy + 3);
    ctx.restore();
  }
}
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(a) { const m = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / m, a[1] / m, a[2] / m]; }
