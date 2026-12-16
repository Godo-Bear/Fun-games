import { Delete } from 'lucide-react';

export type KeyState = 'correct' | 'present' | 'absent' | undefined;

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

const STATE_CLASS: Record<string, string> = {
  correct: 'bg-hit text-white dark:bg-[#538d4e]',
  present: 'bg-near text-white dark:bg-[#b59f3b]',
  absent: 'bg-miss text-white dark:bg-[#3a3a3c]',
  none: 'bg-[#d3d6da] text-ink dark:bg-[#818384] dark:text-white',
};

interface Props {
  onKey: (key: string) => void;
  states?: Record<string, KeyState>;
  enterLabel?: string;
  compact?: boolean;
}

export function Keyboard({ onKey, states = {}, enterLabel = 'Enter', compact }: Props) {
  const h = compact ? 'h-10 sm:h-11' : 'h-12 sm:h-14';
  return (
    <div className="mx-auto w-full max-w-[500px] select-none px-1" role="group" aria-label="Keyboard">
      {ROWS.map((row, i) => (
        <div key={row} className="mb-2 flex justify-center gap-1.5">
          {i === 1 && <div className="flex-[0.5]" />}
          {i === 2 && (
            <button onClick={() => onKey('Enter')} className={`${h} flex-[1.5] rounded font-bold text-xs uppercase ${STATE_CLASS.none} active:scale-95 transition-transform`}>
              {enterLabel}
            </button>
          )}
          {row.split('').map((k) => (
            <button
              key={k}
              onClick={() => onKey(k)}
              className={`${h} flex-1 rounded text-sm font-bold uppercase transition-colors duration-300 active:scale-95 ${STATE_CLASS[states[k] ?? 'none']}`}
              aria-label={k}
            >
              {k}
            </button>
          ))}
          {i === 2 && (
            <button onClick={() => onKey('Backspace')} className={`${h} flex flex-[1.5] items-center justify-center rounded ${STATE_CLASS.none} active:scale-95 transition-transform`} aria-label="Backspace">
              <Delete size={20} />
            </button>
          )}
          {i === 1 && <div className="flex-[0.5]" />}
        </div>
      ))}
    </div>
  );
}
