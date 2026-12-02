import React, { useEffect, useRef } from 'react';

// Density string from lightest to darkest
const DENSITY = ' -+TNS#';

export default function AsciiBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animationFrameId;
    
    let width, height, cols, rows;
    const fontSize = 14;
    
    // Mouse tracking for interactivity
    let mouse = { x: -1000, y: -1000 };
    let currentMouse = { x: -1000, y: -1000 };

    const handleMouseMove = (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      width = window.innerWidth;
      height = window.innerHeight;
      
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.scale(dpr, dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      
      cols = Math.ceil(width / fontSize);
      rows = Math.ceil(height / fontSize);
      
      ctx.font = `500 ${fontSize}px "JetBrains Mono", "Fira Code", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', handleMouseMove);
    resize();

    let t = 0;

    const render = () => {
      t += 0.01; // Slower, calmer evolution
      
      // Smooth mouse interpolation (easing)
      currentMouse.x += (mouse.x - currentMouse.x) * 0.1;
      currentMouse.y += (mouse.y - currentMouse.y) * 0.1;

      // Solid dark obsidian background
      ctx.fillStyle = '#070809';
      ctx.fillRect(0, 0, width, height);
      
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const px = x * fontSize + fontSize / 2;
          const py = y * fontSize + fontSize / 2;

          const nx = x / cols;
          const ny = y / rows;
          
          // Generate ambient organic blobs
          const blob1 = Math.sin(nx * 5 + t) * Math.cos(ny * 5 + t * 0.8);
          const blob2 = Math.sin(nx * 8 - t * 1.2) * Math.cos(ny * 6 + t * 1.5);
          
          // Base ambient value (very faint, max ~0.15)
          let ambientValue = (blob1 + blob2) / 2; 
          ambientValue = Math.max(0, Math.min(1, ambientValue));
          ambientValue *= 0.15; 
          
          // Calculate distance to mouse
          const dx = px - currentMouse.x;
          const dy = py - currentMouse.y;
          const dist = Math.hypot(dx, dy);
          
          // Mouse highlight radius (e.g., 250px)
          const radius = 250;
          let hoverValue = 0;
          if (dist < radius) {
            // Smooth falloff from center of mouse
            const falloff = 1 - (dist / radius);
            // Ease out quad
            hoverValue = falloff * falloff * 0.85; 
          }
          
          // Combine ambient and hover values
          let finalValue = ambientValue + hoverValue;
          finalValue = Math.max(0, Math.min(1, finalValue));
          
          // Map value to character
          const charIndex = Math.floor(finalValue * (DENSITY.length - 1));
          const char = DENSITY[charIndex] || ' ';
          
          if (char !== ' ') {
            // Color calculation: Deep cyber green
            // Dim ambient color, bright toxic green on hover
            const r = Math.floor(16 + finalValue * 100);
            const g = Math.floor(40 + finalValue * 215); // Peaks at 255
            const b = Math.floor(24 + finalValue * 50);
            
            // Opacity: Extremely faint ambient, much brighter on hover
            const a = Math.max(0.02, finalValue * 0.9);
            
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a})`;
            ctx.fillText(char, px, py);
          }
        }
      }
      
      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-0"
      style={{ background: '#070809' }}
    />
  );
}
