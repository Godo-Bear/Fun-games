import { DIFFICULTIES, DIFFICULTY_LABEL, useDifficulty } from '../lib/difficulty';

const HELP = {
  easy: 'Most help: extra guesses, mistakes and checks, quicker hints · 50% points',
  medium: 'A little extra help · 75% points',
  hard: 'The original rules · full points',
} as const;

/** Easy / Medium / Hard for practice rounds ("Play more"). Each daily has its own level: there's one of each a day. */
export function DifficultyPicker() {
  const [difficulty, setDifficulty] = useDifficulty();
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="inline-flex rounded-full border border-rule bg-white p-0.5 text-sm dark:border-rule-dark dark:bg-night-2" role="radiogroup" aria-label="Difficulty">
        {DIFFICULTIES.map((d) => (
          <button
            key={d}
            role="radio"
            aria-checked={difficulty === d}
            onClick={() => setDifficulty(d)}
            className={`rounded-full px-4 py-1.5 font-semibold transition-colors ${
              difficulty === d ? 'bg-ink text-white dark:bg-white dark:text-ink' : 'text-neutral-600 hover:text-ink dark:text-neutral-300 dark:hover:text-white'
            }`}
          >
            {DIFFICULTY_LABEL[d]}
          </button>
        ))}
      </div>
      <p className="text-xs text-neutral-500" aria-live="polite">
        {HELP[difficulty]}
      </p>
      <p className="max-w-sm text-center text-xs text-neutral-500">Every game has an Easy, a Medium and a Hard daily, each a different puzzle: play all three for more points. This picks the level for practice.</p>
    </div>
  );
}
