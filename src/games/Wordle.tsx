import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Mode, WordlePuzzle } from '../data/types';
import { GAMES, MODE_LABEL, PUZZLES } from '../data';
import { WORDLE_VALID } from '../data/dictionary/wordleValid';
import { GameShell } from '../components/GameShell';
import { Keyboard, type KeyState } from '../components/Keyboard';
import { useToast } from '../components/Toast';
import { usePersistentState } from '../lib/storage';
import { startDifficulty } from '../lib/dailyId';
import { recordResult } from '../lib/stats';
import { RULES, boardDifficulty, type Difficulty } from '../lib/difficulty';

type Mark = 'correct' | 'present' | 'absent';
const WORD_LEN = 5;
const FLIP_STEP = 300;
const PRAISE = ['Genius', 'Magnificent', 'Impressive', 'Splendid', 'Great', 'Phew'];

let validSet: Set<string> | null = null;
function isValid(word: string) {
  if (!validSet) {
    validSet = new Set(WORDLE_VALID.split(' '));
    for (const set of Object.values(PUZZLES)) set.wordle.forEach((p) => validSet!.add(p.answer));
  }
  return validSet.has(word);
}

export function evaluate(guess: string, answer: string): Mark[] {
  const res: Mark[] = Array(WORD_LEN).fill('absent');
  const remaining: Record<string, number> = {};
  for (let i = 0; i < WORD_LEN; i++) {
    if (guess[i] === answer[i]) res[i] = 'correct';
    else remaining[answer[i]] = (remaining[answer[i]] ?? 0) + 1;
  }
  for (let i = 0; i < WORD_LEN; i++) {
    if (res[i] === 'correct') continue;
    if (remaining[guess[i]]) {
      res[i] = 'present';
      remaining[guess[i]]--;
    }
  }
  return res;
}

const TILE: Record<Mark | 'empty' | 'filled', string> = {
  empty: 'border-2 border-rule dark:border-rule-dark',
  filled: 'border-2 border-[#878a8c] dark:border-[#565758]',
  correct: 'border-2 border-hit bg-hit text-white dark:border-[#538d4e] dark:bg-[#538d4e]',
  present: 'border-2 border-near bg-near text-white dark:border-[#b59f3b] dark:bg-[#b59f3b]',
  absent: 'border-2 border-miss bg-miss text-white dark:border-[#3a3a3c] dark:bg-[#3a3a3c]',
};

function Tile({ letter, mark, delay, animate, bounce }: { letter: string; mark?: Mark; delay: number; animate: boolean; bounce: boolean }) {
  const [shown, setShown] = useState(!animate);
  useEffect(() => {
    if (!animate) return;
    const t = window.setTimeout(() => setShown(true), delay + 250);
    return () => window.clearTimeout(t);
  }, [animate, delay]);
  const cls = mark && shown ? TILE[mark] : letter ? TILE.filled : TILE.empty;
  return (
    <div
      className={`flex aspect-square w-full items-center justify-center text-[min(2rem,7vw,4.6dvh)] leading-none font-bold uppercase select-none ${cls} ${
        bounce ? 'animate-bounce-up' : animate && mark ? 'animate-flip' : letter && !mark ? 'animate-pop' : ''
      }`}
      style={{ animationDelay: (animate && mark) || bounce ? `${bounce ? delay / 3 : delay}ms` : undefined }}
    >
      {letter}
    </div>
  );
}

interface Saved {
  guesses: string[];
  status: 'playing' | 'won' | 'lost';
  difficulty?: Difficulty;
}

export function Wordle({ puzzle, mode, index, isDaily }: { puzzle: WordlePuzzle; mode: Mode; index: number; isDaily: boolean }) {
  const answer = puzzle.answer.toUpperCase();
  const [saved, setSaved] = usePersistentState<Saved>(`board:${puzzle.id}`, () => ({ guesses: [], status: 'playing', difficulty: startDifficulty(puzzle.id) }));
  const difficulty = boardDifficulty(saved);
  const MAX_GUESSES: number = RULES[difficulty].wordleGuesses;
  const [current, setCurrent] = useState('');
  const [shakeRow, setShakeRow] = useState(false);
  const [animRow, setAnimRow] = useState<number | null>(null);
  const [bounceRow, setBounceRow] = useState<number | null>(null);
  const [keyRows, setKeyRows] = useState(saved.guesses.length);
  const [statsOpen, setStatsOpen] = useState(saved.status !== 'playing');
  const busy = useRef(false);
  const toast = useToast();

  const marks = useMemo(() => saved.guesses.map((g) => evaluate(g, answer)), [saved.guesses, answer]);

  const keyStates = useMemo(() => {
    const ks: Record<string, KeyState> = {};
    const rank = { absent: 0, present: 1, correct: 2 };
    saved.guesses.slice(0, keyRows).forEach((g, r) =>
      g.split('').forEach((ch, i) => {
        const m = marks[r][i];
        if (!ks[ch] || rank[m] > rank[ks[ch] as Mark]) ks[ch] = m;
      }),
    );
    return ks;
  }, [saved.guesses, marks, keyRows]);

  const finish = useCallback(
    (won: boolean, guesses: number) => {
      recordResult(mode, 'wordle', puzzle.id, { won, score: guesses, difficulty }, isDaily);
    },
    [mode, puzzle.id, isDaily, difficulty],
  );

  const onKey = useCallback(
    (key: string) => {
      if (saved.status !== 'playing' || busy.current) return;
      if (key === 'Enter') {
        if (current.length < WORD_LEN) {
          setShakeRow(true);
          toast('Not enough letters');
          window.setTimeout(() => setShakeRow(false), 600);
          return;
        }
        if (current !== puzzle.answer && !isValid(current)) {
          setShakeRow(true);
          toast('Not in word list');
          window.setTimeout(() => setShakeRow(false), 600);
          return;
        }
        const guesses = [...saved.guesses, current];
        const row = guesses.length - 1;
        const won = current === answer;
        const lost = !won && guesses.length >= MAX_GUESSES;
        busy.current = true;
        setAnimRow(row);
        setSaved({ guesses, status: won ? 'won' : lost ? 'lost' : 'playing', difficulty });
        setCurrent('');
        const revealMs = FLIP_STEP * (WORD_LEN - 1) + 550;
        window.setTimeout(() => {
          setKeyRows(guesses.length);
          busy.current = false;
          if (won) {
            setBounceRow(row);
            toast(PRAISE[row], 2000);
            finish(true, guesses.length);
            window.setTimeout(() => setStatsOpen(true), 1800);
          } else if (lost) {
            toast(answer, 3000);
            finish(false, guesses.length);
            window.setTimeout(() => setStatsOpen(true), 1800);
          }
        }, revealMs);
        return;
      }
      if (key === 'Backspace') {
        setCurrent((c) => c.slice(0, -1));
        return;
      }
      if (/^[A-Z]$/.test(key) && current.length < WORD_LEN) setCurrent((c) => c + key);
    },
    [saved, current, answer, setSaved, toast, finish],
  );

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'Enter' || e.key === 'Backspace') {
        e.preventDefault();
        onKey(e.key);
      } else if (/^[a-zA-Z]$/.test(e.key)) onKey(e.key.toUpperCase());
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onKey]);

  const name = GAMES.wordle.name[mode];
  const share =
    saved.status === 'playing'
      ? null
      : `${name} ${index < 0 ? 'Unlimited' : `No. ${index + 1}`} ${saved.status === 'won' ? saved.guesses.length : 'X'}/${MAX_GUESSES}\n${MODE_LABEL[mode].emoji} ${MODE_LABEL[mode].long}\n\n` +
        marks.map((row) => row.map((m) => (m === 'correct' ? '🟩' : m === 'present' ? '🟨' : '⬛')).join('')).join('\n');

  const rows = Array.from({ length: MAX_GUESSES }, (_, r) => {
    if (r < saved.guesses.length) return { letters: saved.guesses[r], marks: marks[r] };
    if (r === saved.guesses.length && saved.status === 'playing') return { letters: current, marks: undefined };
    return { letters: '', marks: undefined };
  });

  return (
    <GameShell
      game="wordle"
      mode={mode}
      puzzleId={puzzle.id}
      index={index}
      isDaily={isDaily}
      share={share}
      statsOpen={statsOpen}
      setStatsOpen={setStatsOpen}
      onGiveUp={
        saved.status === 'playing'
          ? () => {
              setSaved({ ...saved, status: 'lost' });
              setCurrent('');
              finish(false, MAX_GUESSES);
              window.setTimeout(() => setStatsOpen(true), 300);
            }
          : undefined
      }
      resultTitle={saved.status === 'won' ? PRAISE[saved.guesses.length - 1] + '!' : 'So close!'}
      resultText={
        <>
          <p>
            The word was <strong className="tracking-wider">{answer}</strong>.
          </p>
          {puzzle.blurb && <p className="mt-2 rounded-md bg-neutral-100 p-3 text-sm dark:bg-neutral-800">💡 {puzzle.blurb}</p>}
        </>
      }
      howTo={
        <>
          <p>
            Guess the {mode === 'medtech' ? 'IP Australia / medtech' : 'hidden'} word in <strong>{MAX_GUESSES} tries</strong>. Each guess must be a valid 5-letter word.
          </p>
          <p>The colour of the tiles will change to show how close your guess was.</p>
          <div className="space-y-2">
            {(mode === 'medtech'
              ? [
                  ['STENT', 0, 'correct', 'S is in the word and in the correct spot.'],
                  ['CLAIM', 1, 'present', 'L is in the word but in the wrong spot.'],
                  ['VALVE', 3, 'absent', 'V is not in the word in any spot.'],
                ]
              : [
                  ['BEACH', 0, 'correct', 'B is in the word and in the correct spot.'],
                  ['SPOON', 1, 'present', 'P is in the word but in the wrong spot.'],
                  ['TIGER', 3, 'absent', 'E is not in the word in any spot.'],
                ]
            ).map(([w, idx, m, text]) => (
              <div key={w as string}>
                <div className="flex gap-1">
                  {(w as string).split('').map((ch, i) => (
                    <div key={i} className={`flex h-9 w-9 items-center justify-center text-lg font-bold ${i === idx ? TILE[m as Mark] : TILE.filled}`}>
                      {ch}
                    </div>
                  ))}
                </div>
                <p className="mt-1 text-sm">{text as string}</p>
              </div>
            ))}
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">Use your keyboard or the on-screen keys. A new puzzle unlocks every day — or open the archive to practise.</p>
        </>
      }
    >
      <div className="flex flex-1 flex-col items-center justify-between gap-3 pt-3 sm:gap-4 sm:pt-4">
        {/* sized by width and height so the keyboard always fits on a phone */}
        <div
          className="grid gap-[5px]"
          style={{ width: `min(100%, 330px, max(${Math.round((200 * 6) / MAX_GUESSES)}px, calc((100dvh - 330px) * ${(5 / MAX_GUESSES).toFixed(3)})))`, gridTemplateRows: `repeat(${MAX_GUESSES}, minmax(0, 1fr))` }}
        >
          {rows.map((row, r) => (
            <div key={r} className={`grid grid-cols-5 gap-[5px] ${shakeRow && r === saved.guesses.length ? 'animate-shake' : ''}`}>
              {Array.from({ length: WORD_LEN }, (_, i) => (
                <Tile
                  key={`${r}-${i}-${row.marks ? 'm' : 'u'}`}
                  letter={row.letters[i] ?? ''}
                  mark={row.marks?.[i]}
                  animate={animRow === r}
                  delay={i * FLIP_STEP}
                  bounce={bounceRow === r}
                />
              ))}
            </div>
          ))}
        </div>
        <Keyboard onKey={onKey} states={keyStates} />
      </div>
    </GameShell>
  );
}
