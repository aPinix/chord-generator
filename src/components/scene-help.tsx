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
          'w-[min(34rem,calc(100vw-1.5rem))] gap-5 rounded-3xl p-5'
        )}
        sideOffset={10}
      >
        <PopoverTitle className="font-display text-lg font-bold tracking-tight">
          How it works
        </PopoverTitle>
        <FretboardLegend className="text-muted-foreground **:[.text-stage-foreground]:text-foreground" />
        <div className="border-t border-foreground/10 pt-4">
          <Credits />
        </div>
      </PopoverContent>
    </Popover>
  );
}
