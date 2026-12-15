import { motion } from 'framer-motion';

const PARTICLES = [
  { id: 1, left: '8%', top: '22%', size: 4, duration: 11, delay: 0 },
  { id: 2, left: '18%', top: '72%', size: 3, duration: 14, delay: 1.5 },
  { id: 3, left: '32%', top: '36%', size: 5, duration: 12, delay: 0.7 },
  { id: 4, left: '48%', top: '80%', size: 3, duration: 15, delay: 2.1 },
  { id: 5, left: '64%', top: '24%', size: 4, duration: 13, delay: 0.4 },
  { id: 6, left: '78%', top: '65%', size: 5, duration: 16, delay: 1.2 },
  { id: 7, left: '89%', top: '30%', size: 3, duration: 12, delay: 2.4 },
  { id: 8, left: '54%', top: '14%', size: 4, duration: 14, delay: 1.8 },
];

export default function AmbientBackground({ isDark = true }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {/* Calm grid overlay */}
      <div className="industrial-grid absolute inset-0 opacity-75" />

      {/* Gentle gradient waves */}
      <motion.div
        animate={{
          x: [0, 45, -20, 0],
          y: [0, -30, 25, 0],
          scale: [1, 1.08, 0.96, 1],
        }}
        transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }}
        className={`absolute -top-40 -left-32 h-[540px] w-[540px] rounded-full blur-[120px] ${
          isDark ? 'bg-cyan-500/12' : 'bg-cyan-400/18'
        }`}
      />

      <motion.div
        animate={{
          x: [0, -50, 30, 0],
          y: [0, 35, -25, 0],
          scale: [1, 0.94, 1.08, 1],
        }}
        transition={{ duration: 24, repeat: Infinity, ease: 'easeInOut' }}
        className={`absolute -bottom-44 -right-32 h-[580px] w-[580px] rounded-full blur-[130px] ${
          isDark ? 'bg-sky-600/12' : 'bg-blue-400/15'
        }`}
      />

      {/* Soft floating particles */}
      {PARTICLES.map((p) => (
        <motion.span
          key={p.id}
          style={{ left: p.left, top: p.top, width: p.size, height: p.size }}
          animate={{
            y: [0, -28, 0],
            opacity: isDark ? [0.18, 0.65, 0.18] : [0.15, 0.45, 0.15],
          }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className={`absolute rounded-full ${isDark ? 'bg-cyan-400' : 'bg-cyan-600'}`}
        />
      ))}
    </div>
  );
}
