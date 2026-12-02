import { CircleSlashIcon, MousePointerClickIcon } from 'lucide-react';
import { Kbd } from '@/components/ui/kbd';
import { cn } from '@/lib/utils';
import { PickIcon } from './pick-icon';

const FINGERS = [
  { finger: 1, name: 'Index' },
  { finger: 2, name: 'Middle' },
  { finger: 3, name: 'Ring' },
  { finger: 4, name: 'Pinky' },
  { finger: undefined, name: 'Any' },
] as const;

const SHORTCUTS = [
  { keys: 'Space', action: 'Strum' },
  { keys: 'S', action: 'Strum slowly' },
  { keys: 'Z', action: 'Zen mode' },
  { keys: '1–9', action: 'Saved chords' },
  { keys: 'I', action: 'Instrument' },
  { keys: 'T', action: 'Tuning' },
  { keys: 'D', action: 'Diagram' },
  { keys: '⌘F', action: 'Find a chord' },
  { keys: '⌘K', action: 'Browse chords' },
  { keys: '⌘Z', action: 'Undo' },
  { keys: '⌘⇧Z', action: 'Redo' },
] as const;

/** "Tap" on touch screens, "Click" with a mouse. */
const Press = () => (
  <>
    <span className="pointer-coarse:hidden">Click</span>
    <span className="hidden pointer-coarse:inline">Tap</span>
  </>
);

const Eyebrow = ({ children }: { children: React.ReactNode }) => (
  <h3 className="text-[0.6875rem] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
    {children}
  </h3>
);

interface StepProps {
  icon: React.ReactNode;
  title: React.ReactNode;
  children: React.ReactNode;
}

/** One thing to do on the neck: a picture of it, what to do, what happens */
const Step = ({ icon, title, children }: StepProps) => (
  <li className="flex items-center gap-3">
    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-foreground/6 text-foreground">
      {icon}
    </span>
    <p className="min-w-0 text-[0.8125rem] leading-snug text-muted-foreground">
      <span className="block font-medium text-foreground">{title}</span>
      {children}
    </p>
  </li>
);

interface FretboardLegendProps {
  className?: string;
}

/**
 * What each press does on the neck, the colour of each finger and, where
 * there is a keyboard, its shortcuts.
 */
export const FretboardLegend = ({ className }: FretboardLegendProps) => {
  return (
    <div
      className={cn(
        'grid gap-x-8 gap-y-5 md:grid-cols-[minmax(0,1fr)_auto] pointer-coarse:grid-cols-1',
        className
      )}
    >
      <div className="flex flex-col gap-5">
        <section className="flex flex-col gap-3">
          <Eyebrow>On the neck</Eyebrow>
          <ul className="flex flex-col gap-2.5">
            <Step
              icon={<MousePointerClickIcon className="size-4.5" />}
              title={
                <>
                  <Press /> a fret
                </>
              }
            >
              to put a finger there
            </Step>
            <Step
              icon={
                <span
                  className="finger-dot flex size-5 items-center justify-center rounded-full text-xs font-bold"
                  data-finger={2}
                  data-flat=""
                >
                  2
                </span>
              }
              title={
                <>
                  <Press /> it again
                </>
              }
            >
              to change which finger it is
            </Step>
            <Step
              icon={<CircleSlashIcon className="size-4.5" />}
              title={
                <>
                  <Press /> a string's letter
                </>
              }
            >
              to mute the string, or open it again
            </Step>
            <Step
              icon={<PickIcon className="h-4.5 w-4 text-pick" />}
              title="Drag the pick"
            >
              across the strings to play them
            </Step>
          </ul>
        </section>

        <section className="flex flex-col gap-3">
          <Eyebrow>Fingers</Eyebrow>
          <ul className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-[0.8125rem] text-muted-foreground">
            {FINGERS.map(({ finger, name }) => (
              <li className="flex items-center gap-1.5" key={name}>
                <span
                  className="finger-dot flex size-5 items-center justify-center rounded-full text-xs font-bold"
                  data-finger={finger}
                  data-flat=""
                >
                  {finger}
                </span>
                {name}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Keyboard shortcuts are no use on a phone */}
      <section className="flex flex-col gap-3 max-md:hidden md:border-l md:border-foreground/10 md:pl-8 pointer-coarse:hidden">
        <Eyebrow>Keyboard</Eyebrow>
        <dl className="grid grid-cols-[auto_auto] items-center gap-x-3 gap-y-1.5 text-[0.8125rem]">
          {SHORTCUTS.map(({ keys, action }) => (
            <div className="contents" key={action}>
              <dt className="flex justify-end">
                <Kbd className="bg-foreground/8 text-foreground">{keys}</Kbd>
              </dt>
              <dd className="whitespace-nowrap text-muted-foreground">
                {action}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
};
