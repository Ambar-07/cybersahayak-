import React from 'react';
import { motion } from 'motion/react';

export default function AmbientBackground() {
  return (
    <div className="fixed inset-0 z-[-1] overflow-hidden bg-[#040506] pointer-events-none">
      
      {/* ─── BASE GRID LAYER ───────────────────────────────────────────── */}
      <div 
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: `
            linear-gradient(to right, #ffffff 1px, transparent 1px),
            linear-gradient(to bottom, #ffffff 1px, transparent 1px)
          `,
          backgroundSize: '40px 40px'
        }}
      />

      {/* ─── AMBIENT ORBS ──────────────────────────────────────────────── */}
      
      {/* Orb 1: Emerald Top Left */}
      <motion.div
        animate={{
          x: [0, 100, 0, -50, 0],
          y: [0, 50, -50, 0, 0],
          scale: [1, 1.1, 1, 0.9, 1],
        }}
        transition={{
          duration: 25,
          repeat: Infinity,
          ease: "linear"
        }}
        className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] rounded-full bg-emerald-500/10 blur-[120px]"
      />

      {/* Orb 2: Cyan Middle Right */}
      <motion.div
        animate={{
          x: [0, -100, 0, 50, 0],
          y: [0, -50, 50, 0, 0],
          scale: [1, 0.9, 1.1, 1, 1],
        }}
        transition={{
          duration: 30,
          repeat: Infinity,
          ease: "linear"
        }}
        className="absolute top-[20%] right-[-10%] w-[45vw] h-[45vw] rounded-full bg-cyan-500/10 blur-[130px]"
      />

      {/* Orb 3: Purple/Blue Bottom Left */}
      <motion.div
        animate={{
          x: [0, 50, -100, 0, 0],
          y: [0, -100, 0, 50, 0],
          scale: [1, 1.2, 0.9, 1.1, 1],
        }}
        transition={{
          duration: 35,
          repeat: Infinity,
          ease: "linear"
        }}
        className="absolute bottom-[-10%] left-[10%] w-[60vw] h-[60vw] rounded-full bg-blue-500/10 blur-[140px]"
      />

    </div>
  );
}
