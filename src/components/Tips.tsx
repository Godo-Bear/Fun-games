import { useEffect, useState } from 'react';
import { MessageSquarePlus, UserPlus, X } from 'lucide-react';
import { useApp } from '../lib/app';
import { useSocial } from '../lib/social';
import { markTipDone, takeTip, type TipId } from '../lib/tips';
import { FeedbackButton } from './Feedback';

const TEXT: Record<TipId, { title: string; body: string }> = {
  friends: { title: 'You can add friends', body: 'Find other players in the Clubhouse, tap Add, then challenge them to any puzzle.' },
  feedback: { title: 'Tell us what you think', body: 'Got an idea, or spotted a wrong answer? Send feedback any time from the bottom of this page.' },
};

/** A rare, dismissible tip card on the home page (see src/lib/tips.ts for how often). */
export function Tips() {
  const { go } = useApp();
  const { auth, me } = useSocial();
  const [tip, setTip] = useState<TipId | null>(null);

  useEffect(() => {
    if (!auth) return;
    const t = window.setTimeout(() => {
      // someone who already has friends doesn't need the friends tip
      const skip: TipId[] = me && (me.friends.length || me.outgoing.length) ? ['friends'] : [];
      if (skip.includes('friends')) markTipDone('friends');
      setTip(takeTip(skip));
    }, 2500);
    return () => window.clearTimeout(t);
    // runs once per visit to the home page
  }, [auth]);

  if (!tip) return null;
  const close = () => setTip(null);
  const action = 'flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-sm font-bold text-white dark:bg-white dark:text-ink';
  return (
    <div className="animate-slide-up fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md rounded-2xl border border-ink bg-white p-4 shadow-xl sm:bottom-6 dark:border-neutral-500 dark:bg-night-2" role="status" aria-label="Tip">
      <button onClick={close} className="absolute top-2 right-2 rounded-full p-1.5 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800" aria-label="Close tip">
        <X size={16} />
      </button>
      <div className="flex gap-3 pr-6">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#b4a7d6] text-ink">{tip === 'friends' ? <UserPlus size={20} /> : <MessageSquarePlus size={20} />}</span>
        <div className="min-w-0">
          <p className="font-bold">{TEXT[tip].title}</p>
          <p className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-400">{TEXT[tip].body}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {tip === 'friends' ? (
              <button
                className={action}
                onClick={() => {
                  markTipDone('friends');
                  close();
                  go('#/friends');
                }}
              >
                <UserPlus size={15} /> Find players
              </button>
            ) : (
              <FeedbackButton className={action} />
            )}
            <button
              className="text-xs text-neutral-500 underline"
              onClick={() => {
                markTipDone(tip);
                close();
              }}
            >
              Don’t show this again
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
