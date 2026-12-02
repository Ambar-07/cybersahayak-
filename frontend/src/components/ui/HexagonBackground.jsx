import React, { useRef, useEffect } from 'react';

export default function HexagonBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    let width = 0;
    let height = 0;
    let hexagons = [];
    let animationFrameId;

    // Hexagon geometry
    const r = 28; // Radius
    const dx = Math.sqrt(3) * r;
    const dy = 1.5 * r;
    const hoverRadius = 240; // Responsive interactive distance

    // Smooth lerp mouse physics for fluid feel
    let targetMouse = { x: -1000, y: -1000, isHovering: false };
    let currentMouse = { x: -1000, y: -1000 };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.scale(dpr, dpr);

      initGrid();
    };

    const initGrid = () => {
      hexagons = [];
      const cols = Math.ceil(width / dx) + 2;
      const rows = Math.ceil(height / dy) + 2;

      for (let row = -1; row < rows; row++) {
        for (let col = -1; col < cols; col++) {
          const x = col * dx + (row % 2 !== 0 ? dx / 2 : 0);
          const y = row * dy;
          hexagons.push({
            x,
            y,
            activation: 0,
          });
        }
      }
    };

    const drawHexagon = (x, y, radius, activation) => {
      const vertices = [];
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 180) * (60 * i - 30);
        const px = x + radius * Math.cos(angle);
        const py = y + radius * Math.sin(angle);
        vertices.push({ px, py });
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      if (activation > 0.02) {
        // Holographic cyber fill under cursor
        const fillOpacity = activation * 0.10;
        ctx.fillStyle = `rgba(16, 185, 129, ${fillOpacity})`;
        ctx.fill();

        // Vibrant neon perimeter
        const strokeOpacity = 0.06 + activation * 0.46;
        const gradient = ctx.createLinearGradient(
          x - radius, y - radius,
          x + radius, y + radius
        );
        gradient.addColorStop(0, `rgba(52, 211, 153, ${strokeOpacity})`); // Emerald-400
        gradient.addColorStop(1, `rgba(34, 211, 238, ${strokeOpacity * 0.85})`); // Cyan-400

        ctx.strokeStyle = gradient;
        ctx.lineWidth = 1.0 + activation * 0.55;
        ctx.stroke();

        // Refined vertex sparkle nodes on high activation
        if (activation > 0.38) {
          const nodeAlpha = Math.min((activation - 0.38) * 1.4, 0.85);
          ctx.fillStyle = `rgba(52, 211, 153, ${nodeAlpha})`;
          for (let i = 0; i < 6; i++) {
            ctx.beginPath();
            ctx.arc(vertices[i].px, vertices[i].py, 1.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        // Base resting grid line - elegant uniform geometry
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.038)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    };

    const animate = () => {
      // Smooth fluid mouse interpolation (lerp)
      if (targetMouse.isHovering) {
        currentMouse.x += (targetMouse.x - currentMouse.x) * 0.14;
        currentMouse.y += (targetMouse.y - currentMouse.y) * 0.14;
      } else {
        currentMouse.x += (-1000 - currentMouse.x) * 0.05;
        currentMouse.y += (-1000 - currentMouse.y) * 0.05;
      }

      // Base canvas background fill
      ctx.fillStyle = '#040506';
      ctx.fillRect(0, 0, width, height);

      // Soft radial spotlight aura following cursor
      if (targetMouse.isHovering && currentMouse.x > -500) {
        const radialGlow = ctx.createRadialGradient(
          currentMouse.x, currentMouse.y, 0,
          currentMouse.x, currentMouse.y, hoverRadius * 1.35
        );
        radialGlow.addColorStop(0, 'rgba(16, 185, 129, 0.10)');
        radialGlow.addColorStop(0.35, 'rgba(6, 182, 212, 0.04)');
        radialGlow.addColorStop(1, 'rgba(4, 5, 6, 0)');

        ctx.fillStyle = radialGlow;
        ctx.fillRect(0, 0, width, height);
      }

      // Draw all hexagons driven purely by cursor proximity
      for (let i = 0; i < hexagons.length; i++) {
        const hex = hexagons[i];

        // Mouse distance
        let mouseIntensity = 0;
        if (targetMouse.isHovering) {
          const dist = Math.hypot(hex.x - currentMouse.x, hex.y - currentMouse.y);
          if (dist < hoverRadius) {
            mouseIntensity = Math.pow(1 - (dist / hoverRadius), 1.5);
          }
        }

        // Snappy rise and silky decay
        if (mouseIntensity > hex.activation) {
          hex.activation += (mouseIntensity - hex.activation) * 0.30;
        } else {
          hex.activation = Math.max(0, hex.activation - 0.022);
        }

        drawHexagon(hex.x, hex.y, r - 3, hex.activation);
      }

      animationFrameId = requestAnimationFrame(animate);
    };

    const handleMouseMove = (e) => {
      targetMouse.x = e.clientX;
      targetMouse.y = e.clientY;
      targetMouse.isHovering = true;
    };

    const handleMouseLeave = () => {
      targetMouse.isHovering = false;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleMouseLeave);

    resize();
    animationFrameId = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-0 bg-[#040506] pointer-events-none select-none overflow-hidden">
      <canvas ref={canvasRef} className="block w-full h-full pointer-events-none" />
    </div>
  );
}