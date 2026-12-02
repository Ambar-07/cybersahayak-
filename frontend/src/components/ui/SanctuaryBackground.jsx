import React, { useRef, useEffect } from 'react';

// 4x4 Bayer dithering matrix for crisp retro-modern texture (inspired by tactile dithered art)
const BAYER_4 = [
  [0 / 16, 8 / 16, 2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16, 6 / 16],
  [3 / 16, 11 / 16, 1 / 16, 9 / 16],
  [15 / 16, 7 / 16, 13 / 16, 5 / 16],
];

export default function SanctuaryBackground({ variant = 'hero' }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isHero = variant === 'hero';
    const isWorkspace = variant === 'workspace';
    const showThreats = isHero;
    const showInteractiveLinks = !isWorkspace;
    const skylineScale = isWorkspace ? 0.62 : 1.0;
    const intensity = isWorkspace ? 0.55 : isHero ? 1.0 : 0.85;

    let width = 0;
    let height = 0;
    let rafId = 0;

    // Offscreen static layers (dithered nocturnal skyline + horizon mist)
    const cityCanvas = document.createElement('canvas');
    const cctx = cityCanvas.getContext('2d');

    const pointer = { x: -1000, y: -1000, sx: -1000, sy: -1000, active: false };

    let windows = [];
    let nodes = [];
    let threats = [];
    const bursts = [];
    const ripples = [];
    let lastThreatAt = 0;

    // Build a tasteful Bayer-dithered nocturnal city/neighborhood silhouette along the bottom
    const buildCityscape = () => {
      cityCanvas.width = width;
      cityCanvas.height = height;
      cctx.clearRect(0, 0, width, height);
      windows = [];

      const baseLine = height;
      const buildings = [];
      let x = -10;
      // Deterministic pseudo-random for stable skyline on resize
      let seed = 42;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
      };

      while (x < width + 40) {
        const bw = 28 + Math.floor(rand() * 44);
        // Taller near left/right edges, lower gentle valley in center so hero buttons & dome stay cleanly separated
        const centerDist = Math.abs((x + bw / 2) / Math.max(width, 1) - 0.5) * 2;
        const maxH = height * (0.055 + centerDist * 0.125) * skylineScale;
        const bh = Math.floor((height * 0.038 + rand() * maxH) * (isWorkspace ? 0.78 : 1));
        const roofType = rand() > 0.72 ? 'dome' : rand() > 0.5 ? 'step' : 'flat';
        buildings.push({ x, w: bw, h: bh, roofType });

        // Warm lit citizen home windows inside the building
        const padX = 6;
        const padY = 8;
        for (let wy = baseLine - bh + padY; wy < baseLine - 10; wy += 10) {
          for (let wx = x + padX; wx < x + bw - padX - 3; wx += 8) {
            if (rand() < 0.34) {
              windows.push({
                x: Math.round(wx),
                y: Math.round(wy),
                warm: rand() < 0.72, // warm amber home light vs soft teal screen light
                phase: rand() * Math.PI * 2,
                speed: 0.35 + rand() * 0.7,
              });
            }
          }
        }

        x += bw - 2 + Math.floor(rand() * 8);
      }

      // Draw crisp dithered silhouette for each building
      const cell = 2;
      for (const b of buildings) {
        const topY = baseLine - b.h;
        // Solid deep emerald-slate silhouette core
        cctx.fillStyle = '#06110e';
        cctx.fillRect(b.x, topY, b.w, b.h);

        if (b.roofType === 'step') {
          cctx.fillRect(b.x + Math.floor(b.w * 0.22), topY - 10, Math.floor(b.w * 0.56), 10);
        } else if (b.roofType === 'dome') {
          cctx.beginPath();
          cctx.arc(b.x + b.w / 2, topY, Math.min(b.w * 0.34, 14), Math.PI, 0);
          cctx.fill();
        }

        // Bayer-dithered emerald top-edge rim catching the protective dome light
        for (let py = topY; py < Math.min(baseLine, topY + 26); py += cell) {
          const fade = 1 - (py - topY) / 26;
          const bRow = BAYER_4[(py / cell) & 3];
          for (let px = b.x; px < b.x + b.w; px += cell) {
            if (fade * 0.65 > bRow[(px / cell) & 3]) {
              cctx.fillStyle = 'rgba(52, 211, 153, 0.20)';
              cctx.fillRect(px, py, cell, cell);
            }
          }
        }

        // Crisp 1px top highlight edge
        cctx.fillStyle = 'rgba(52, 211, 153, 0.28)';
        cctx.fillRect(b.x, topY, b.w, 1);
      }
    };

    const buildConstellation = () => {
      const densityDivisor = isWorkspace ? 52000 : 26000;
      const maxNodes = isWorkspace ? 26 : 54;
      const count = Math.min(maxNodes, Math.max(14, Math.floor((width * height) / densityDivisor)));
      nodes = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height * 0.82,
        vx: (Math.random() - 0.5) * (isWorkspace ? 0.12 : 0.24),
        vy: (Math.random() - 0.5) * (isWorkspace ? 0.10 : 0.18),
        r: Math.random() > 0.7 ? 1.9 : 1.3,
        phase: Math.random() * Math.PI * 2,
      }));
    };

    const spawnThreatStreak = () => {
      // Incoming subtle coral/amber threat streak from top sky that gets deflected by the protective dome or cursor
      const x = width * (0.08 + Math.random() * 0.84);
      const targetX = width * (0.25 + Math.random() * 0.5);
      const dx = targetX - x;
      const dy = height * 0.75;
      const len = Math.hypot(dx, dy) || 1;
      const speed = 2.6 + Math.random() * 1.4;
      threats.push({
        x,
        y: -14,
        vx: (dx / len) * speed,
        vy: (dy / len) * speed,
        trail: [],
      });
    };

    const emitDeflectBurst = (x, y, count = 14) => {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const spd = 0.8 + Math.random() * 2.2;
        bursts.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 0.4,
          born: performance.now(),
          life: 650 + Math.random() * 350,
          size: Math.random() > 0.4 ? 2.5 : 1.8,
          cyan: Math.random() > 0.55,
        });
      }
      ripples.push({ x, y, born: performance.now(), maxR: 72, life: 700 });
    };

    // Dome arc math: protective shield canopy spanning cleanly above the city & well below hero CTAs
    const getDomeY = (x) => {
      const nx = (x / Math.max(width, 1)) - 0.5; // -0.5 .. 0.5
      const baseRatio = isWorkspace ? 0.84 : 0.78;
      const archCurve = isWorkspace ? 0.24 : 0.34;
      return height * baseRatio + nx * nx * height * archCurve;
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildCityscape();
      buildConstellation();
    };

    const render = (now) => {
      const t = now * 0.001;

      if (pointer.active) {
        pointer.sx += (pointer.x - pointer.sx) * 0.14;
        pointer.sy += (pointer.y - pointer.sy) * 0.14;
      }

      // 1. Rich twilight-emerald sky gradient (inviting, never dead flat black)
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#04080a');
      sky.addColorStop(0.52, '#061110');
      sky.addColorStop(0.84, '#091f1a');
      sky.addColorStop(1, '#061411');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // 2. Living Aurora Canopy sweeping softly across the sky
      const aurora1X = width * (0.28 + Math.sin(t * 0.22) * 0.12);
      const aurora1Y = height * (0.26 + Math.cos(t * 0.18) * 0.05);
      const g1 = ctx.createRadialGradient(aurora1X, aurora1Y, 10, aurora1X, aurora1Y, width * 0.42);
      g1.addColorStop(0, `rgba(16, 185, 129, ${(0.16 * intensity).toFixed(3)})`);
      g1.addColorStop(0.5, `rgba(20, 184, 166, ${(0.06 * intensity).toFixed(3)})`);
      g1.addColorStop(1, 'rgba(4, 8, 10, 0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, width, height);

      const aurora2X = width * (0.74 + Math.cos(t * 0.19) * 0.12);
      const aurora2Y = height * (0.32 + Math.sin(t * 0.24) * 0.06);
      const g2 = ctx.createRadialGradient(aurora2X, aurora2Y, 10, aurora2X, aurora2Y, width * 0.40);
      g2.addColorStop(0, `rgba(6, 182, 212, ${(0.14 * intensity).toFixed(3)})`);
      g2.addColorStop(0.5, `rgba(16, 185, 129, ${(0.05 * intensity).toFixed(3)})`);
      g2.addColorStop(1, 'rgba(4, 8, 10, 0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, width, height);

      // 3. Protective Canopy Dome Arch glowing softly over the city horizon
      ctx.save();
      ctx.beginPath();
      for (let x = 0; x <= width; x += 16) {
        const y = getDomeY(x) + Math.sin(x * 0.01 + t * 0.9) * 2.5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const domeGrad = ctx.createLinearGradient(0, height * 0.68, width, height * 0.68);
      domeGrad.addColorStop(0, `rgba(34, 211, 238, ${(0.08 * intensity).toFixed(3)})`);
      domeGrad.addColorStop(0.3, `rgba(52, 211, 153, ${(0.34 * intensity).toFixed(3)})`);
      domeGrad.addColorStop(0.5, `rgba(110, 231, 183, ${(0.44 * intensity).toFixed(3)})`);
      domeGrad.addColorStop(0.7, `rgba(34, 211, 238, ${(0.34 * intensity).toFixed(3)})`);
      domeGrad.addColorStop(1, `rgba(52, 211, 153, ${(0.08 * intensity).toFixed(3)})`);
      ctx.strokeStyle = domeGrad;
      ctx.lineWidth = isWorkspace ? 1.1 : 1.6;
      ctx.shadowColor = `rgba(52, 211, 153, ${(0.55 * intensity).toFixed(3)})`;
      ctx.shadowBlur = isWorkspace ? 8 : 14;
      ctx.stroke();

      // Secondary delicate dashed inner shield arc
      ctx.shadowBlur = 0;
      ctx.setLineDash([4, 8]);
      ctx.beginPath();
      for (let x = 0; x <= width; x += 20) {
        const y = getDomeY(x) + 14;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 4. Interactive Constellation Trust Mesh (illuminates & connects smoothly around cursor)
      const connectDist = 145;
      const cursorDist = 220;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!reducedMotion) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < 0 || n.x > width) n.vx *= -1;
          if (n.y < 10 || n.y > height * 0.74) n.vy *= -1;
        }

        let nearCursor = 0;
        if (showInteractiveLinks && pointer.active) {
          const dc = Math.hypot(n.x - pointer.sx, n.y - pointer.sy);
          if (dc < cursorDist) {
            nearCursor = 1 - dc / cursorDist;
            // Subtle magnetic link from cursor to nearby trust nodes
            if (dc < 155) {
              ctx.beginPath();
              ctx.moveTo(pointer.sx, pointer.sy);
              ctx.lineTo(n.x, n.y);
              ctx.strokeStyle = `rgba(52, 211, 153, ${nearCursor * 0.34 * intensity})`;
              ctx.lineWidth = 1;
              ctx.stroke();
            }
          }
        }

        // Pairwise connections between nearby nodes
        for (let j = i + 1; j < nodes.length; j++) {
          const m = nodes[j];
          const d = Math.hypot(n.x - m.x, n.y - m.y);
          if (d < connectDist) {
            const base = (1 - d / connectDist) * 0.12 * intensity;
            const boost = nearCursor * (1 - d / connectDist) * 0.25;
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(m.x, m.y);
            ctx.strokeStyle = `rgba(45, 212, 191, ${base + boost})`;
            ctx.lineWidth = 0.85;
            ctx.stroke();
          }
        }

        const twinkle = 0.35 + 0.25 * Math.sin(t * 1.8 + n.phase);
        ctx.beginPath();
        ctx.fillStyle = nearCursor > 0.2
          ? `rgba(110, 231, 183, ${Math.min(0.95, (twinkle + nearCursor * 0.6) * intensity)})`
          : `rgba(148, 210, 189, ${twinkle * 0.8 * intensity})`;
        ctx.arc(n.x, n.y, n.r + nearCursor * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Incoming "threat streaks" deflected automatically by the protective dome OR by your cursor (hero only)
      if (showThreats && !reducedMotion && now - lastThreatAt > 2600 && threats.length < 3) {
        spawnThreatStreak();
        lastThreatAt = now;
      }

      for (let i = threats.length - 1; i >= 0; i--) {
        const th = threats[i];
        th.trail.push({ x: th.x, y: th.y });
        if (th.trail.length > 14) th.trail.shift();

        th.x += th.vx;
        th.y += th.vy;

        // Draw subtle coral/amber streak tail
        for (let k = 1; k < th.trail.length; k++) {
          const a = (k / th.trail.length) * 0.55;
          ctx.beginPath();
          ctx.moveTo(th.trail[k - 1].x, th.trail[k - 1].y);
          ctx.lineTo(th.trail[k].x, th.trail[k].y);
          ctx.strokeStyle = `rgba(251, 113, 133, ${a})`;
          ctx.lineWidth = (k / th.trail.length) * 2.2;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.fillStyle = 'rgba(253, 164, 175, 0.95)';
        ctx.arc(th.x, th.y, 2.4, 0, Math.PI * 2);
        ctx.fill();

        // Check deflection against cursor halo OR protective dome arch!
        const hitCursor = pointer.active && Math.hypot(th.x - pointer.sx, th.y - pointer.sy) < 92;
        const hitDome = th.y >= getDomeY(th.x);
        if (hitCursor || hitDome || th.x < -30 || th.x > width + 30) {
          if (hitCursor || hitDome) {
            emitDeflectBurst(th.x, hitDome ? getDomeY(th.x) : th.y, hitCursor ? 18 : 13);
          }
          threats.splice(i, 1);
        }
      }

      // 6. Emerald deflection spark bursts
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        const age = (now - b.born) / b.life;
        if (age >= 1) {
          bursts.splice(i, 1);
          continue;
        }
        b.x += b.vx;
        b.y += b.vy;
        b.vx *= 0.96;
        b.vy *= 0.96;
        const a = Math.pow(1 - age, 1.4) * 0.9;
        ctx.fillStyle = b.cyan
          ? `rgba(34, 211, 238, ${a})`
          : `rgba(52, 211, 153, ${a})`;
        ctx.fillRect(Math.round(b.x), Math.round(b.y), b.size, b.size);
      }

      // 7. Expanding protective wave ripples (on click or threat deflection)
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        const age = (now - rp.born) / rp.life;
        if (age >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        const radius = 8 + age * rp.maxR;
        const a = Math.pow(1 - age, 1.5) * 0.48;
        ctx.beginPath();
        ctx.strokeStyle = `rgba(52, 211, 153, ${a})`;
        ctx.lineWidth = 1.5;
        ctx.arc(rp.x, rp.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 8. Soft cursor spotlight ring
      if (pointer.active) {
        const spot = ctx.createRadialGradient(
          pointer.sx, pointer.sy, 0,
          pointer.sx, pointer.sy, isWorkspace ? 140 : 170
        );
        spot.addColorStop(0, `rgba(52, 211, 153, ${(0.13 * intensity).toFixed(3)})`);
        spot.addColorStop(0.45, `rgba(34, 211, 238, ${(0.04 * intensity).toFixed(3)})`);
        spot.addColorStop(1, 'rgba(4, 8, 10, 0)');
        ctx.fillStyle = spot;
        ctx.fillRect(0, 0, width, height);
      }

      // 9. Dithered nocturnal citizen skyline & gently twinkling warm home windows
      ctx.save();
      ctx.globalAlpha = isWorkspace ? 0.52 : 1;
      ctx.drawImage(cityCanvas, 0, 0, width, height);

      for (let i = 0; i < windows.length; i++) {
        const w = windows[i];
        const glow = 0.42 + 0.35 * Math.sin(t * w.speed + w.phase);
        const nearX = pointer.active ? Math.max(0, 1 - Math.abs(w.x - pointer.sx) / 200) : 0;
        const a = Math.min(0.95, glow + nearX * 0.35) * (isWorkspace ? 0.6 : 1);
        ctx.fillStyle = w.warm
          ? `rgba(251, 191, 36, ${a * 0.72})`
          : `rgba(52, 211, 153, ${a * 0.65})`;
        ctx.fillRect(w.x, w.y, 3, 4);
      }
      ctx.restore();

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    const onMouseMove = (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      if (!pointer.active) {
        pointer.sx = e.clientX;
        pointer.sy = e.clientY;
        pointer.active = true;
      }
    };

    const onMouseDown = (e) => {
      if (reducedMotion || isWorkspace) return;
      ripples.push({ x: e.clientX, y: e.clientY, born: performance.now(), maxR: 170, life: 950 });
      emitDeflectBurst(e.clientX, e.clientY, 10);
      if (ripples.length > 6) ripples.shift();
    };

    const onMouseLeave = () => {
      pointer.active = false;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mousedown', onMouseDown, { passive: true });
    window.addEventListener('mouseleave', onMouseLeave);

    resize();
    if (showThreats && !reducedMotion) {
      lastThreatAt = performance.now() - 1800;
    }
    rafId = requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseleave', onMouseLeave);
      cancelAnimationFrame(rafId);
    };
  }, [variant]);

  return (
    <div className="fixed inset-0 z-0 bg-[#04080a] pointer-events-none select-none overflow-hidden">
      <canvas ref={canvasRef} className="block w-full h-full pointer-events-none" />
    </div>
  );
}
