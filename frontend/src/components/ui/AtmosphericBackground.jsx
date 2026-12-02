import React, { useEffect, useRef } from 'react';

export default function AtmosphericBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    let animationFrameId;

    const resize = () => {
      // High-DPI support
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.scale(dpr, dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
    };

    window.addEventListener('resize', resize);
    resize();

    const render = (time) => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const t = time * 0.0005;

      // ─── 1. BASE VOID ────────────────────────────────────────────────
      ctx.fillStyle = '#070809'; // Deep obsidian
      ctx.fillRect(0, 0, width, height);

      // ─── 2. VERY SUBTLE SLOW-MOVING AURORAS ──────────────────────────
      const cx1 = width * 0.4 + Math.sin(t * 0.5) * 100;
      const cy1 = height * 0.3 + Math.cos(t * 0.4) * 80;
      const r1 = Math.max(width, height) * 0.6;
      
      const grad1 = ctx.createRadialGradient(cx1, cy1, 0, cx1, cy1, r1);
      grad1.addColorStop(0, 'rgba(16, 185, 129, 0.03)'); // Extremely faint emerald
      grad1.addColorStop(0.5, 'rgba(16, 185, 129, 0.01)');
      grad1.addColorStop(1, 'rgba(0, 0, 0, 0)');
      
      ctx.fillStyle = grad1;
      ctx.fillRect(0, 0, width, height);

      const cx2 = width * 0.7 + Math.cos(t * 0.6) * 120;
      const cy2 = height * 0.4 + Math.sin(t * 0.3) * 90;
      const r2 = Math.max(width, height) * 0.5;

      const grad2 = ctx.createRadialGradient(cx2, cy2, 0, cx2, cy2, r2);
      grad2.addColorStop(0, 'rgba(14, 165, 233, 0.02)'); // Extremely faint cyan
      grad2.addColorStop(0.5, 'rgba(14, 165, 233, 0.005)');
      grad2.addColorStop(1, 'rgba(0, 0, 0, 0)');
      
      ctx.fillStyle = grad2;
      ctx.fillRect(0, 0, width, height);

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-0"
      style={{
        background: '#070809',
        // Optional subtle CSS noise
        // backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)' opacity='0.02'/%3E%3C/svg%3E")`
      }}
    />
  );
}
