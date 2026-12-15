import { useEffect, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';

export default function CursorGlow({ intensity = 'normal', isDark = true }) {
  const [visible, setVisible] = useState(false);
  const mouseX = useMotionValue(-500);
  const mouseY = useMotionValue(-500);

  const springX = useSpring(mouseX, { stiffness: 240, damping: 28, mass: 0.4 });
  const springY = useSpring(mouseY, { stiffness: 240, damping: 28, mass: 0.4 });

  const coreX = useSpring(mouseX, { stiffness: 520, damping: 32, mass: 0.2 });
  const coreY = useSpring(mouseY, { stiffness: 520, damping: 32, mass: 0.2 });

  useEffect(() => {
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    if (isTouch) return;

    const handleMove = (e) => {
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
      if (!visible) setVisible(true);
    };

    const handleLeave = () => setVisible(false);

    window.addEventListener('mousemove', handleMove, { passive: true });
    document.addEventListener('mouseleave', handleLeave);

    return () => {
      window.removeEventListener('mousemove', handleMove);
      document.removeEventListener('mouseleave', handleLeave);
    };
  }, [mouseX, mouseY, visible]);

  if (!visible) return null;

  const haloSize = intensity === 'landing' ? 520 : 380;
  const haloOpacity = intensity === 'landing' ? (isDark ? 0.22 : 0.14) : isDark ? 0.12 : 0.08;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden" aria-hidden="true">
      {/* Soft ambient spotlight following mouse */}
      <motion.div
        style={{
          x: springX,
          y: springY,
          width: haloSize,
          height: haloSize,
          translateX: '-50%',
          translateY: '-50%',
          background: isDark
            ? `radial-gradient(circle, rgba(6, 182, 212, ${haloOpacity}) 0%, rgba(14, 165, 233, ${
                haloOpacity * 0.45
              }) 38%, rgba(6, 182, 212, 0) 72%)`
            : `radial-gradient(circle, rgba(8, 145, 178, ${haloOpacity}) 0%, rgba(56, 189, 248, ${
                haloOpacity * 0.4
              }) 40%, rgba(8, 145, 178, 0) 72%)`,
        }}
        className="absolute rounded-full blur-2xl"
      />

      {/* Crisp inner accent glow on landing */}
      {intensity === 'landing' && (
        <motion.div
          style={{
            x: coreX,
            y: coreY,
            width: 84,
            height: 84,
            translateX: '-50%',
            translateY: '-50%',
            background: isDark
              ? 'radial-gradient(circle, rgba(34, 211, 238, 0.28) 0%, rgba(6, 182, 212, 0) 70%)'
              : 'radial-gradient(circle, rgba(6, 182, 212, 0.18) 0%, rgba(6, 182, 212, 0) 70%)',
          }}
          className="absolute rounded-full blur-md"
        />
      )}
    </div>
  );
}
