import { useMemo, useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import type { ClaimPuzzle, Mode } from "../data/types";
import { GAMES, MODE_LABEL } from "../data";
import { GameShell } from "../components/GameShell";
import { useToast } from "../components/Toast";
import { usePersistentState } from "../lib/storage";
import { seededShuffle } from "../lib/daily";
import {
  RULES,
  boardDifficulty,
  type Difficulty,
} from '../lib/difficulty';
import { startDifficulty } from '../lib/dailyId';
import { recordResult } from "../lib/stats";

interface Saved {
  /** slot → piece index (or null when empty) */
  slots: (number | null)[];
  /** slots confirmed correct by a check */
  locked: boolean[];
  /** each check: whether every slot was right */
  checks: boolean[][];
  status: "playing" | "won" | "lost";
  difficulty?: Difficulty;
}

/** General mode shows everyday wording instead of patent-claim terms (puzzles are stored in claim form). */
function plainPart(part: string) {
  if (part === "comprising:") return "made up of:";
  return part.replace(/^wherein\b/i, "where");
}

export function Claims({
  puzzle,
  mode,
  index,
  isDaily,
}: {
  puzzle: ClaimPuzzle;
  mode: Mode;
  index: number;
  isDaily: boolean;
}) {
  const n = puzzle.parts.length;
  const general = mode === "general";
  const parts = useMemo(
    () => (general ? puzzle.parts.map(plainPart) : puzzle.parts),
    [general, puzzle],
  );
  const order = useMemo(() => {
    // shuffle, but never hand over the answer already in order
    const s = seededShuffle(
      puzzle.parts.map((_, i) => i),
      puzzle.id + ":claims",
    );
    return s.every((v, i) => v === i) ? [...s.slice(1), s[0]] : s;
  }, [puzzle]);
  const [saved, setSaved] = usePersistentState<Saved>(
    `board:${puzzle.id}`,
    () => ({
      slots: Array(n).fill(null),
      locked: Array(n).fill(false),
      checks: [],
      status: "playing",
      difficulty: startDifficulty(puzzle.id),
    }),
  );
  const difficulty = boardDifficulty(saved);
  const MAX_CHECKS: number = RULES[difficulty].claimChecks;
  const [statsOpen, setStatsOpen] = useState(saved.status !== "playing");
  const [shake, setShake] = useState(false);
  const toast = useToast();
  const playing = saved.status === "playing";
  const placed = new Set(saved.slots.filter((x): x is number => x !== null));
  const pool = order.filter((i) => !placed.has(i));
  const full = saved.slots.every((x) => x !== null);

  const place = (piece: number) => {
    if (!playing) return;
    const slot = saved.slots.findIndex((x) => x === null);
    if (slot < 0) return;
    const slots = [...saved.slots];
    slots[slot] = piece;
    setSaved({ ...saved, slots });
  };
  const unplace = (slot: number) => {
    if (!playing || saved.locked[slot] || saved.slots[slot] === null) return;
    const slots = [...saved.slots];
    slots[slot] = null;
    setSaved({ ...saved, slots });
  };
  const clearAll = () => {
    if (!playing) return;
    setSaved({
      ...saved,
      slots: saved.slots.map((x, i) => (saved.locked[i] ? x : null)),
    });
  };

  const check = () => {
    if (!playing || !full) return;
    const row = saved.slots.map((x, i) => x === i);
    const checks = [...saved.checks, row];
    const right = row.filter(Boolean).length;
    if (right === n) {
      setSaved({ ...saved, locked: row, checks, status: "won" });
      toast(
        general
          ? checks.length === 1
            ? "Perfect build!"
            : "Built it!"
          : checks.length === 1
            ? "Watertight!"
            : "Claim allowed!",
      );
      recordResult(
        mode,
        "claims",
        puzzle.id,
        { won: true, score: checks.length, difficulty },
        isDaily,
      );
      window.setTimeout(() => setStatsOpen(true), 1400);
      return;
    }
    if (checks.length >= MAX_CHECKS) {
      setSaved({
        slots: puzzle.parts.map((_, i) => i),
        locked: Array(n).fill(true),
        checks,
        status: "lost",
        difficulty,
      });
      toast(
        general
          ? "Out of checks — here’s how it goes"
          : "Out of checks — here’s the claim",
      );
      recordResult(
        mode,
        "claims",
        puzzle.id,
        { won: false, score: checks.length, difficulty },
        isDaily,
      );
      window.setTimeout(() => setStatsOpen(true), 2000);
      return;
    }
    setShake(true);
    window.setTimeout(() => setShake(false), 500);
    setSaved({
      ...saved,
      locked: row,
      slots: saved.slots.map((x, i) => (row[i] ? x : null)),
      checks,
    });
    toast(`${right} of ${n} in the right place`);
  };

  const name = GAMES.claims.name[mode];
  const share = playing
    ? null
    : `${name} ${index < 0 ? "Unlimited" : `No. ${index + 1}`} ${saved.status === "won" ? saved.checks.length : "X"}/${MAX_CHECKS}\n${MODE_LABEL[mode].emoji} ${puzzle.title}\n` +
      saved.checks
        .map((row) => row.map((ok) => (ok ? "🟩" : "⬜")).join(""))
        .join("\n");

  const isFeature = (piece: number) => piece >= 2;

  return (
    <GameShell
      game="claims"
      mode={mode}
      puzzleId={puzzle.id}
      index={index}
      isDaily={isDaily}
      share={share}
      statsOpen={statsOpen}
      setStatsOpen={setStatsOpen}
      onGiveUp={
        playing
          ? () => {
              setSaved({ slots: puzzle.parts.map((_, i) => i), locked: Array(n).fill(true), checks: saved.checks, status: "lost", difficulty });
              recordResult(mode, "claims", puzzle.id, { won: false, score: MAX_CHECKS, difficulty }, isDaily);
              window.setTimeout(() => setStatsOpen(true), 1400);
            }
          : undefined
      }
      resultTitle={
        general
          ? saved.status === "won"
            ? saved.checks.length === 1
              ? "Perfect build!"
              : "Built it!"
            : "Not quite"
          : saved.status === "won"
            ? saved.checks.length === 1
              ? "Watertight!"
              : "Claim allowed!"
            : "Claim refused"
      }
      resultText={
        <div className="space-y-2 text-sm">
          <p className="rounded-md bg-neutral-100 p-3 font-serif leading-relaxed dark:bg-neutral-800">
            {general ? "" : "1. "}
            {parts.join(" ")}
          </p>
          <p>💡 {puzzle.fact}</p>
        </div>
      }
      howTo={
        general ? (
          <>
            <p>
              Put the pieces describing an <strong>everyday object</strong> back
              in the right order.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Tap a piece to add it to the next empty line; tap a placed piece
                to take it back.
              </li>
              <li>
                It starts with the object (“A toaster”), then{" "}
                <strong>“made up of:”</strong>, then its parts.
              </li>
              <li>
                Each part is introduced with <strong>“a”</strong> or{" "}
                <strong>“an”</strong> before it’s referred to with{" "}
                <strong>“the”</strong> — follow the chain! A “where” line comes
                last.
              </li>
              <li>
                Press <strong>Check</strong> when every line is filled: pieces
                in the right place lock in green. You have {MAX_CHECKS} checks.
              </li>
            </ul>
          </>
        ) : (
          <>
            <p>
              Put the pieces of a <strong>patent claim</strong> back in the
              right order.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Tap a piece to add it to the next empty line; tap a placed piece
                to take it back.
              </li>
              <li>
                A claim starts with what it’s for (“A toaster”), then{" "}
                <strong>“comprising:”</strong>, then its features.
              </li>
              <li>
                Each feature is introduced with <strong>“a”</strong> or{" "}
                <strong>“an”</strong> before it’s referred to with{" "}
                <strong>“the”</strong> — follow the chain! A “wherein” clause
                comes last.
              </li>
              <li>
                Press <strong>Check</strong> when every line is filled: pieces
                in the right place lock in green. You have {MAX_CHECKS} checks.
              </li>
            </ul>
          </>
        )
      }
    >
      <div className="mx-auto w-full max-w-2xl pt-4">
        <h2 className="mb-1 text-center font-serif text-2xl font-black">
          {puzzle.title}
        </h2>
        <div className="mb-3 flex items-center justify-center gap-2 text-sm">
          Checks left:
          <div className="flex gap-1.5">
            {Array.from({ length: MAX_CHECKS }, (_, i) => (
              <span
                key={i}
                className={`h-3.5 w-3.5 rounded-full transition-all duration-300 ${i < MAX_CHECKS - saved.checks.length ? "bg-[#5a594e] dark:bg-neutral-300" : "scale-0"}`}
              />
            ))}
          </div>
        </div>

        {/* the claim (or, in General mode, the description) being built */}
        <ol
          className={`space-y-1.5 rounded-lg border border-rule bg-white p-3 font-serif dark:border-rule-dark dark:bg-night-2 ${shake ? "animate-shake" : ""}`}
          aria-label={general ? "Your description" : "Your claim"}
        >
          {saved.slots.map((piece, slot) => {
            const locked = saved.locked[slot];
            return (
              <li
                key={slot}
                className={`flex items-start gap-2 ${piece !== null && isFeature(slot) ? "pl-3 sm:pl-5" : ""}`}
              >
                <span className="w-5 shrink-0 pt-2 text-right font-sans text-xs text-neutral-400">
                  {slot === 0 && !general ? "1." : ""}
                </span>
                {piece === null ? (
                  <span className="min-h-10 flex-1 rounded-md border-2 border-dashed border-rule dark:border-rule-dark" />
                ) : (
                  <button
                    onClick={() => unplace(slot)}
                    disabled={!playing || locked}
                    className={`min-h-10 flex-1 rounded-md px-3 py-2 text-left text-[15px] leading-snug transition-colors ${
                      locked
                        ? "bg-[#a0c35a] text-ink"
                        : "bg-[#efefe6] hover:bg-[#e2e2d6] dark:bg-[#3a3a3c] dark:hover:bg-[#4a4a4c]"
                    }`}
                  >
                    {parts[piece]}
                    {locked && playing && (
                      <Check
                        size={14}
                        className="ml-1 inline"
                        aria-label="Locked in"
                      />
                    )}
                  </button>
                )}
              </li>
            );
          })}
        </ol>

        {/* pieces left to place */}
        {playing && (
          <>
            <h3 className="mt-5 mb-2 text-xs font-bold tracking-widest text-neutral-500 uppercase">
              Pieces
            </h3>
            <div className="flex flex-col gap-2">
              {pool.map((i) => (
                <button
                  key={i}
                  onClick={() => place(i)}
                  className="rounded-md border border-ink bg-white px-3 py-2.5 text-left font-serif text-[15px] leading-snug hover:bg-neutral-100 active:scale-[0.99] dark:border-neutral-400 dark:bg-night-2 dark:hover:bg-neutral-800"
                >
                  {parts[i]}
                </button>
              ))}
              {pool.length === 0 && (
                <p className="text-center text-sm text-neutral-500">
                  All pieces placed — press Check.
                </p>
              )}
            </div>
            <div className="mt-5 flex justify-center gap-3">
              <button
                onClick={clearAll}
                className="flex items-center gap-1.5 rounded-full border border-ink px-5 py-3 font-semibold dark:border-neutral-300"
              >
                <RotateCcw size={16} /> Clear
              </button>
              <button
                onClick={check}
                disabled={!full}
                className="rounded-full bg-ink px-8 py-3 font-semibold text-white disabled:opacity-40 dark:bg-white dark:text-ink"
              >
                Check
              </button>
            </div>
          </>
        )}
        {!playing && (
          <div className="mt-5 text-center">
            <button
              onClick={() => setStatsOpen(true)}
              className="rounded-full border border-ink px-6 py-3 font-semibold dark:border-neutral-300"
            >
              View results
            </button>
          </div>
        )}
      </div>
    </GameShell>
  );
}
