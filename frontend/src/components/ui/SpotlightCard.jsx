import React, { useRef, useState, useEffect, createContext, useContext } from "react";
import { cn } from "@/lib/utils";

const SpotlightContext = createContext({ mouseX: -1000, mouseY: -1000 });

export function SpotlightContainer({ children, className }) {
  const containerRef = useRef(null);
  const [mousePosition, setMousePosition] = useState({ x: -1000, y: -1000 });

  const handleMouseMove = (e) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setMousePosition({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const handleMouseLeave = () => {
    setMousePosition({ x: -1000, y: -1000 });
  };

  return (
    <SpotlightContext.Provider value={{ mouseX: mousePosition.x, mouseY: mousePosition.y }}>
      <div
        ref={containerRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className={cn("relative group/spotlight", className)}
      >
        {children}
      </div>
    </SpotlightContext.Provider>
  );
}

export function SpotlightCard({ children, className, glowColor = "rgba(129, 140, 248, 0.15)" }) {
  const cardRef = useRef(null);
  const [cardRect, setCardRect] = useState(null);
  const { mouseX, mouseY } = useContext(SpotlightContext);

  // Measure card position relative to container
  useEffect(() => {
    if (!cardRef.current) return;
    
    const updateRect = () => {
      // Need offset relative to the parent container
      const parent = cardRef.current.closest('.group\\/spotlight');
      if (!parent) return;
      
      const pRect = parent.getBoundingClientRect();
      const cRect = cardRef.current.getBoundingClientRect();
      
      setCardRect({
        left: cRect.left - pRect.left,
        top: cRect.top - pRect.top,
      });
    };

    updateRect();
    window.addEventListener('resize', updateRect);
    return () => window.removeEventListener('resize', updateRect);
  }, []);

  // Calculate position of mouse inside THIS card
  const relativeX = cardRect ? mouseX - cardRect.left : -1000;
  const relativeY = cardRect ? mouseY - cardRect.top : -1000;

  return (
    <div
      ref={cardRef}
      className={cn(
        "relative rounded-3xl border border-white/5 bg-white/[0.02] overflow-hidden backdrop-blur-md",
        className
      )}
    >
      {/* Interactive Border Glow */}
      <div
        className="pointer-events-none absolute -inset-px rounded-3xl opacity-0 transition duration-300 group-hover/spotlight:opacity-100"
        style={{
          background: `radial-gradient(400px circle at ${relativeX}px ${relativeY}px, ${glowColor}, transparent 40%)`,
        }}
      />
      
      {/* Mask to keep border glow only on the border */}
      <div className="absolute inset-[1px] rounded-[calc(1.5rem-1px)] bg-card/90" />
      
      {/* Subtle Inner Background Glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition duration-300 group-hover/spotlight:opacity-100 mix-blend-overlay"
        style={{
          background: `radial-gradient(400px circle at ${relativeX}px ${relativeY}px, rgba(255,255,255,0.06), transparent 40%)`,
        }}
      />

      <div className="relative h-full z-10">{children}</div>
    </div>
  );
}
