import { useEffect, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';

// The home landscape, gently alive: it leans toward the pointer, sinks as the
// page scrolls, and a band of mist drifts across the water. Still under reduced motion.
// No entrance animation here: the server-rendered image must be visible without JavaScript.
export default function HeroArt() {
  const reduced = useReducedMotion();
  // Render exactly what the server rendered until hydration finishes, then start moving.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const still = !hydrated || reduced;
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const x = useSpring(px, { stiffness: 60, damping: 20, mass: 0.6 });
  const y = useSpring(py, { stiffness: 60, damping: 20, mass: 0.6 });
  const { scrollY } = useScroll();
  const sink = useTransform(scrollY, [0, 600], [0, 48]);
  const mistX = useTransform(x, v => v * -1.6);

  useEffect(() => {
    if (still) return;
    const move = (event: PointerEvent) => {
      px.set((event.clientX / window.innerWidth - 0.5) * 18);
      py.set((event.clientY / window.innerHeight - 0.5) * 12);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, [still, px, py]);

  return (
    <motion.div className="hero-art" style={still ? undefined : { y: sink }}>
      <motion.img
        src="/images/albion-landscape.webp"
        srcSet="/images/albion-landscape-560.webp 560w, /images/albion-landscape-840.webp 840w, /images/albion-landscape.webp 1122w"
        sizes="(max-width: 740px) min(calc(100vw - 40px), 340px), min(42vw, 500px)"
        alt=""
        width={1122}
        height={1402}
        fetchPriority="high"
        style={still ? undefined : { x, y }}
      />
      <motion.span className="hero-mist" style={still ? undefined : { x: mistX }} aria-hidden="true" />
    </motion.div>
  );
}
