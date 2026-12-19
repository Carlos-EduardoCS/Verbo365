import { useEffect } from 'react';
import { BookOpen } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { reference, type Day } from './plan.ts';

export function DayCelebration({ day, dismiss }: { day: Day; dismiss: () => void }) {
  const reduced = useReducedMotion();

  useEffect(() => {
    const timer = window.setTimeout(dismiss, reduced ? 1600 : 2350);
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        dismiss();
      } else if (event.key === 'Tab') {
        dismiss();
      }
    }
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [dismiss, reduced]);

  return (
    <motion.button
      type="button"
      className="day-celebration"
      aria-label="Fechar confirmação de leitura"
      onClick={dismiss}
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : 0.32, ease: 'easeOut' }}
    >
      <span className="celebration-content" aria-hidden="true">
        <span className="celebration-seal">
          <svg viewBox="0 0 100 100" fill="none">
            <circle cx="50" cy="50" r="46" stroke="currentColor" strokeWidth="0.7" />
            <circle cx="50" cy="50" r="40" fill="currentColor" />
            <path
              pathLength="1"
              d="M30 50.5 44 64 71 36"
              stroke="var(--color-green)"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <strong>Leitura concluída!</strong>
        <span className="celebration-reference">{reference(day.chapters)}</span>
      </span>
      <span className="celebration-brand" aria-hidden="true">
        <BookOpen size={22} strokeWidth={1.65} /> Verbo365
      </span>
    </motion.button>
  );
}
