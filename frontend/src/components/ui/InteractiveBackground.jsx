import React, { useEffect, useRef } from 'react';

export default function InteractiveBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d', { alpha: false });
    
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = window.devicePixelRatio || 1;
    
    // Handle resizing
    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.scale(dpr, dpr);
    };
    
    window.addEventListener('resize', resize);
    resize();
    
    // Mouse tracking with lerping target
    const mouse = { x: width / 2, y: height / 2, targetX: width / 2, targetY: height / 2 };
    
    const onMouseMove = (e) => {
      mouse.targetX = e.clientX;
      mouse.targetY = e.clientY;
    };
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    
    // Initialize Particles
    // Reduce particle count on smaller screens for performance
    const numParticles = width < 768 ? 60 : 150;
    const particles = [];
    
    for (let i = 0; i < numParticles; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        originX: Math.random() * width,
        originY: Math.random() * height,
        size: Math.random() * 1.5 + 0.5,
        speedX: (Math.random() - 0.5) * 0.2,
        speedY: (Math.random() - 0.5) * 0.2,
        depth: Math.random() * 0.8 + 0.2, // Depth factor for parallax
        opacity: Math.random() * 0.4 + 0.1,
        angle: Math.random() * Math.PI * 2,
        oscillationSpeed: Math.random() * 0.015 + 0.005,
      });
    }
    
    let animationFrameId;
    
    // Main Render Loop
    const render = () => {
      // Smoothly interpolate mouse position (Lerp)
      mouse.x += (mouse.targetX - mouse.x) * 0.05;
      mouse.y += (mouse.targetY - mouse.y) * 0.05;
      
      // 1. Draw Deep Gradient Background
      const bgGradient = ctx.createRadialGradient(
        width / 2, 0, 0,
        width / 2, height / 2, Math.max(width, height)
      );
      bgGradient.addColorStop(0, '#09090b'); // Very dark zinc
      bgGradient.addColorStop(1, '#000000'); // Pure black
      ctx.fillStyle = bgGradient;
      ctx.fillRect(0, 0, width, height);
      
      // 2. Draw Subtle Radial Cursor Glow
      const glowRadius = width < 768 ? 200 : 400;
      const glowGradient = ctx.createRadialGradient(
        mouse.x, mouse.y, 0,
        mouse.x, mouse.y, glowRadius
      );
      // Soft green/emerald glow that fits the premium AI aesthetic
      glowGradient.addColorStop(0, 'rgba(16, 185, 129, 0.06)'); // Emerald-500
      glowGradient.addColorStop(0.5, 'rgba(5, 150, 105, 0.02)'); // Emerald-600
      glowGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      
      ctx.fillStyle = glowGradient;
      ctx.fillRect(0, 0, width, height);
      
      // 3. Draw and Update Particles
      particles.forEach(p => {
        // Ambient movement
        p.angle += p.oscillationSpeed;
        p.originX += p.speedX;
        p.originY += p.speedY;
        
        // Screen wrap
        if (p.originX < -50) p.originX = width + 50;
        if (p.originX > width + 50) p.originX = -50;
        if (p.originY < -50) p.originY = height + 50;
        if (p.originY > height + 50) p.originY = -50;
        
        // Mouse interaction
        const mouseOffsetX = (mouse.x - width / 2) * p.depth * 0.05;
        const mouseOffsetY = (mouse.y - height / 2) * p.depth * 0.05;
        
        const dx = mouse.targetX - (p.originX + mouseOffsetX);
        const dy = mouse.targetY - (p.originY + mouseOffsetY);
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        let repelX = 0;
        let repelY = 0;
        const interactionRadius = 120;
        
        // Gentle repulsion
        if (dist < interactionRadius) {
          const force = Math.pow((interactionRadius - dist) / interactionRadius, 2);
          repelX = -(dx / dist) * force * 20 * p.depth;
          repelY = -(dy / dist) * force * 20 * p.depth;
        }
        
        // Calculate final target position with all forces
        const targetX = p.originX + mouseOffsetX + repelX + Math.cos(p.angle) * 3;
        const targetY = p.originY + mouseOffsetY + repelY + Math.sin(p.angle) * 3;
        
        // Lerp particle to target for smooth movement
        p.x += (targetX - p.x) * 0.1;
        p.y += (targetY - p.y) * 0.1;
        
        // Draw particle
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        
        // Far particles are dimmer, near are brighter
        const baseOpacity = p.opacity * p.depth;
        // Make particles slightly brighter when near cursor
        const proximityBoost = dist < 200 ? (200 - dist) / 200 * 0.3 : 0;
        
        ctx.fillStyle = `rgba(167, 243, 208, ${Math.min(baseOpacity + proximityBoost, 1)})`; // emerald-200
        ctx.fill();
      });
      
      animationFrameId = requestAnimationFrame(render);
    };
    
    render();
    
    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <>
      {/* Hardware-accelerated canvas background */}
      <canvas 
        ref={canvasRef} 
        className="fixed top-0 left-0 w-full h-full -z-20 pointer-events-none" 
      />
      {/* CSS-based subtle noise overlay for premium texture without JS overhead */}
      <div 
        className="fixed top-0 left-0 w-full h-full -z-10 pointer-events-none opacity-[0.03] mix-blend-overlay"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
        }}
      />
    </>
  );
}
