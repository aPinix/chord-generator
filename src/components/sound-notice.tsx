'use client';

import { VolumeOffIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { wakeSound, watchSound } from '@/lib/chord-audio';

/** How long the notice stays once the last note has gone unheard */
const STAY_MS = 7000;

/**
 * Says the sound is off, and turns it on when tapped.
 *
 * An iPhone only lets a tap start the sound, never a drag. So a pick that is
 * dragged across the strings before anything has been tapped plays nothing,
 * and without a word about it the guitar seems broken. This comes up in the
 * middle of the scene the moment a note goes unheard, and leaves as soon as
 * the sound is on: a tap on it, or anywhere else, does that.
 */
export function SoundNotice() {
  const [isShown, setIsShown] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = watchSound((news) => {
      clearTimeout(timer);
      setIsShown(news === 'blocked');
      if (news === 'blocked') {
        timer = setTimeout(() => setIsShown(false), STAY_MS);
      }
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, []);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none absolute top-(--room-middle) left-1/2 z-40 -translate-1/2"
      role="status"
    >
      <button
        className="sound-notice pointer-events-auto flex h-14 cursor-pointer items-center gap-3 rounded-full pr-6 pl-2 text-sm font-medium whitespace-nowrap glass outline-none hover:[--glass:var(--glass-lit)] focus-visible:ring-2 focus-visible:ring-stage-foreground active:[--glass:var(--glass-pressed)]"
        data-shown={isShown || undefined}
        inert={!isShown}
        onClick={wakeSound}
        type="button"
      >
        <span className="sound-notice-icon relative flex size-10 shrink-0 items-center justify-center rounded-full bg-pick text-white">
          <VolumeOffIcon aria-hidden className="size-5" strokeWidth={2.25} />
        </span>
        Tap to turn the sound on
      </button>
    </div>
  );
}
