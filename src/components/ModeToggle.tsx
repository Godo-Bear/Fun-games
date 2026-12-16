import type { Mode } from '../data/types';
import { MODE_LABEL } from '../data';

export function ModeToggle({ mode, onChange, size = 'lg' }: { mode: Mode; onChange: (m: Mode) => void; size?: 'lg' | 'sm' }) {
  const modes: Mode[] = ['medtech', 'general'];
  const pad = size === 'lg' ? 'px-3 py-2 text-sm min-[380px]:px-4 sm:px-5 sm:text-base' : 'px-3 py-1 text-xs';
  return (
    <div className="relative inline-grid grid-cols-2 rounded-full border border-ink bg-white p-1 shadow-sm dark:border-neutral-500 dark:bg-night-2" role="radiogroup" aria-label="Puzzle mode">
      <span
        className="absolute top-1 bottom-1 rounded-full bg-ink transition-all duration-300 ease-out dark:bg-white"
        style={{ left: mode === 'medtech' ? 4 : '50%', width: 'calc(50% - 4px)' }}
        aria-hidden
      />
      {modes.map((m) => (
        <button
          key={m}
          role="radio"
          aria-checked={mode === m}
          onClick={() => onChange(m)}
          className={`relative z-10 whitespace-nowrap rounded-full font-bold transition-colors duration-300 ${pad} ${
            mode === m ? 'text-white dark:text-ink' : 'text-ink dark:text-neutral-200'
          }`}
        >
          <span className="mr-1.5" aria-hidden>
            {MODE_LABEL[m].emoji}
          </span>
          {/* very narrow phones get a shorter label */}
          <span className="min-[380px]:hidden">{m === 'medtech' ? 'MedTech' : 'General'}</span>
          <span className="hidden min-[380px]:inline">{MODE_LABEL[m].short}</span>
        </button>
      ))}
    </div>
  );
}
