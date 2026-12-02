// Reusable animation presets — keep them fast & subtle (Stripe-level)

/** Simple fade + slight upward slide. Use for page wrappers, cards, sections. */
export const fadeUp = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  exit:    { opacity: 0, y: -8 },
  transition: { duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] },
};

/** Compact fade-in for smaller elements (badges, labels). */
export const fadeIn = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit:    { opacity: 0 },
  transition: { duration: 0.25, ease: 'easeOut' },
};

/** Scale-in for modals, result cards, popovers. */
export const scaleIn = {
  initial: { opacity: 0, scale: 0.97, y: 8 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit:    { opacity: 0, scale: 0.97 },
  transition: { duration: 0.3, ease: [0.25, 0.46, 0.45, 0.94] },
};

/** Parent container for staggered children. */
export const staggerContainer = {
  animate: {
    transition: {
      staggerChildren: 0.07,
      delayChildren: 0.05,
    },
  },
};

/** Child item for staggered lists/grids. */
export const staggerItem = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  exit:    { opacity: 0, y: -8 },
  transition: { duration: 0.28, ease: 'easeOut' },
};

/** Standard button micro-interaction. Spread onto motion.button. */
export const buttonTap = {
  whileHover: { scale: 1.02 },
  whileTap:   { scale: 0.97 },
};

/** Card hover lift — subtle y + shadow via Tailwind class switching. */
export const cardHover = {
  whileHover: { y: -4, transition: { duration: 0.2, ease: 'easeOut' } },
};

/** Skeleton shimmer — use as animate on a motion.div with a bg gradient. */
export const shimmer = {
  initial:  { backgroundPosition: '200% 0' },
  animate:  { backgroundPosition: '-200% 0' },
  transition: {
    duration: 1.6,
    repeat: Infinity,
    ease: 'linear',
  },
};
