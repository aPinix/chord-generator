'use client';

import { CircleHelpIcon } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover';
import { glassPanel } from '@/lib/glass';
import { cn } from '@/lib/utils';
import { FretboardLegend } from './fretboard-legend';
import { Credits } from './layout/footer';

/**
 * How the fretboard works, the finger colours, the shortcuts and the
 * credits: everything that used to sit under the neck, behind one button.
 */
export function SceneHelp() {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            aria-label="How it works"
            className="glass flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors outline-none hover:[--glass:var(--glass-lit)] focus-visible:ring-2 focus-visible:ring-stage-foreground pointer-coarse:size-10"
            type="button"
          />
        }
      >
        <CircleHelpIcon className="size-4.5" />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className={cn(
          glassPanel,
          'w-[min(35rem,calc(100vw-1.5rem))] gap-0 rounded-3xl p-0'
        )}
        sideOffset={10}
      >
        <div className="flex flex-col gap-5 p-5 pb-6">
          <div>
            <PopoverTitle className="font-display text-lg font-bold tracking-tight">
              How it works
            </PopoverTitle>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Build a chord on the neck, hear it, and save it as a diagram.
            </p>
          </div>
          <FretboardLegend />
        </div>
        <div className="border-t border-foreground/10 px-5 py-2.5">
          <Credits />
        </div>
      </PopoverContent>
    </Popover>
  );
}
