'use client';

import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  HandIcon,
  RotateCcwIcon,
} from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useHotkey } from '@/hooks/use-hotkey';
import {
  GUITAR_TYPES,
  type GuitarType,
  setGuitarType,
} from '@/lib/chord-audio';
import { glassPanel } from '@/lib/glass';
import type { Instrument } from '@/lib/instruments';
import {
  findTuningPreset,
  isStandardTuning,
  noteName,
  TUNING_RANGE,
  type TuningNotes,
} from '@/lib/tunings';
import { cn } from '@/lib/utils';
import { AndTooltip } from './and/and-tooltip';
import { TuningBadge } from './glyphs';
import { InstrumentBadge } from './instrument-badge';

const GUITAR_STORAGE_KEY = 'chord-diagram-guitar';

// Both dropdowns sit in the dock's glass capsule. On a small screen they
// shrink to their icons; the menus themselves say what is chosen.
const pill =
  'flex h-10 min-w-0 cursor-pointer items-center gap-2 rounded-full pr-3 pl-3.5 text-sm font-medium text-stage-foreground transition-colors outline-none hover:bg-(--glass-hover) focus-visible:ring-2 focus-visible:ring-stage-foreground compact:w-10 compact:justify-center compact:px-0 sm:pointer-coarse:h-11';

// The open panel and its rows, shared by both dropdowns. It grows to whatever
// room the screen has on its side of the trigger, and scrolls only past that.
const menuPanel = `${glassPanel} max-h-(--available-height) max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto overscroll-contain rounded-3xl p-2`;
const menuItem =
  'flex h-9 w-full cursor-pointer items-center gap-2 rounded-xl px-3 text-left text-sm outline-none hover:bg-foreground/8 focus:bg-foreground/8 focus-visible:bg-foreground/8 data-highlighted:bg-foreground/8 data-highlighted:text-foreground data-selected:font-semibold pointer-coarse:h-11';

const stepper =
  'flex size-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-foreground/8 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent pointer-coarse:size-11';

interface SoundSelectProps {
  /** Told which guitar is chosen, on load and on every change */
  onGuitarChange?: (type: GuitarType) => void;
  className?: string;
}

/** Which guitar the chords are played on. */
export function SoundSelect({ onGuitarChange, className }: SoundSelectProps) {
  const [guitarType, setGuitarTypeState] = useState<GuitarType>(
    'acoustic_guitar_nylon'
  );

  // Restore the saved sound after hydration to avoid an SSR mismatch
  // biome-ignore lint/correctness/useExhaustiveDependencies: read once on mount
  useEffect(() => {
    const saved = localStorage.getItem(GUITAR_STORAGE_KEY);
    if (saved && saved in GUITAR_TYPES) {
      setGuitarTypeState(saved as GuitarType);
      setGuitarType(saved as GuitarType);
      onGuitarChange?.(saved as GuitarType);
    }
  }, []);

  const handleChange = (type: GuitarType) => {
    setGuitarTypeState(type);
    setGuitarType(type);
    localStorage.setItem(GUITAR_STORAGE_KEY, type);
    onGuitarChange?.(type);
  };

  // I opens the list from anywhere, and shuts it again
  const [isOpen, setIsOpen] = useState(false);
  useHotkey('i', () => setIsOpen((open) => !open), isOpen);

  return (
    <Select
      onOpenChange={(open) => setIsOpen(open)}
      onValueChange={(value) => handleChange(value as GuitarType)}
      open={isOpen}
      value={guitarType}
    >
      <AndTooltip
        asChild
        shortcut="I"
        trigger={
          <SelectTrigger
            aria-keyshortcuts="I"
            aria-label="Guitar sound"
            className={cn(
              pill,
              'h-10! w-auto border-0 bg-transparent pl-1.5 shadow-none dark:bg-transparent dark:hover:bg-(--glass-hover) sm:pointer-coarse:h-11! compact:w-10! compact:justify-center compact:px-0! [&_svg]:text-stage-muted! compact:[&>svg:last-child]:hidden',
              className
            )}
          >
            <InstrumentBadge type={guitarType} />
            <span className="compact:hidden">
              <SelectValue>{GUITAR_TYPES[guitarType]}</SelectValue>
            </span>
          </SelectTrigger>
        }
      >
        Instrument
      </AndTooltip>
      {/* Opens below like the tuning menu, with the same rounded panel */}
      <SelectContent
        align="start"
        alignItemWithTrigger={false}
        className={cn(menuPanel, 'min-w-60')}
        sideOffset={8}
      >
        {(Object.entries(GUITAR_TYPES) as [GuitarType, string][]).map(
          ([key, label]) => (
            <Fragment key={key}>
              {/* The twelve-string and the basses stand apart from the six */}
              {(key === 'acoustic_guitar_12' ||
                key === 'electric_bass_finger') && (
                <SelectSeparator className="mx-3 my-1.5 bg-foreground/10" />
              )}
              <SelectItem
                className={cn(menuItem, 'h-10 gap-3 pr-9 *:last:right-3')}
                value={key}
              >
                <InstrumentBadge className="-ml-1 size-6" type={key} />
                {label}
              </SelectItem>
            </Fragment>
          )
        )}
      </SelectContent>
    </Select>
  );
}

interface TuningMenuProps {
  /** Whose tunings these are: a guitar's or a bass's */
  instrument: Instrument;
  /** Open-string notes, low string first */
  tuning: TuningNotes;
  onTuningChange: (tuning: TuningNotes) => void;
  /** The guitar is shown mirrored, with the nut on the right */
  isLeftHanded: boolean;
  onLeftHandedChange: (isLeftHanded: boolean) => void;
  className?: string;
}

/** Preset tunings, a stepper for each string, and a way back to standard. */
export function TuningMenu({
  instrument,
  tuning,
  onTuningChange,
  isLeftHanded,
  onLeftHandedChange,
  className,
}: TuningMenuProps) {
  const preset = findTuningPreset(tuning, instrument.presets);
  const flats = preset?.flats ?? false;
  const isStandard = isStandardTuning(tuning, instrument.standard);
  // Phones get the short form: "Standard", "Drop D", "Custom"
  const shortLabel = preset ? preset.name : 'Custom';
  const label = preset && !isStandard ? preset.name : `${shortLabel} tuning`;

  const retuneString = (index: number, semitones: number) => {
    const next = [...tuning];
    next[index] += semitones;
    onTuningChange(next);
  };

  // T opens the menu from anywhere, and shuts it again
  const [isOpen, setIsOpen] = useState(false);
  useHotkey('t', () => setIsOpen((open) => !open), isOpen);

  return (
    <div className={cn('relative flex min-w-0 items-center', className)}>
      {/* The trigger and the reset button that sits on its chevron */}
      <div className="relative flex min-w-0 flex-1 items-center">
        <Popover onOpenChange={(open) => setIsOpen(open)} open={isOpen}>
          <AndTooltip
            asChild
            shortcut="T"
            trigger={
              <PopoverTrigger
                render={
                  <button
                    aria-keyshortcuts="T"
                    aria-label={`Tuning: ${label}`}
                    className={cn(pill, 'flex-1 pl-1.5')}
                    type="button"
                  />
                }
              >
                {/* The tuning itself, string by string: on a phone it is
                    all there is to say which one is chosen */}
                <TuningBadge standard={instrument.standard} tuning={tuning} />
                <span className="flex-1 truncate text-left compact:hidden">
                  {label}
                </span>
                {/* A fixed slot the reset button sits on, so nothing moves */}
                <span className="-mr-1.5 flex size-7 shrink-0 items-center justify-center compact:hidden">
                  <ChevronDownIcon
                    className={cn(
                      'size-4 text-stage-muted',
                      !isStandard && 'invisible'
                    )}
                  />
                </span>
              </PopoverTrigger>
            }
          >
            Tuning
          </AndTooltip>

          <PopoverContent
            align="start"
            className={cn(menuPanel, 'w-80')}
            sideOffset={8}
          >
            {/* Turns the guitar round, nut on the right */}
            {/* biome-ignore lint/a11y/noLabelWithoutControl: the Switch inside renders its own input, which this label wraps */}
            <label className="mb-2 flex cursor-pointer items-center justify-between gap-3 border-b border-foreground/10 px-3 pt-3.5 pb-4.5 text-sm font-medium">
              Left-handed
              <Switch
                checked={isLeftHanded}
                onCheckedChange={(checked) => onLeftHandedChange(checked)}
              />
            </label>

            <ul aria-label="Preset tunings">
              {instrument.presets.map((option) => {
                const isActive = option.id === preset?.id;
                return (
                  <li key={option.id}>
                    <button
                      aria-pressed={isActive}
                      className={cn(
                        menuItem,
                        'h-10 gap-3',
                        isActive && 'font-semibold'
                      )}
                      onClick={() => onTuningChange(option.notes)}
                      type="button"
                    >
                      <TuningBadge
                        className="-ml-1 size-6"
                        standard={instrument.standard}
                        tuning={option.notes}
                      />
                      <span className="flex-1">{option.name}</span>
                      <span className="text-xs font-normal text-muted-foreground">
                        {option.notes
                          .map((note) => noteName(note, option.flats))
                          .join(' ')}
                      </span>
                      <CheckIcon
                        className={cn('size-4', !isActive && 'invisible')}
                        strokeWidth={2.5}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="mt-2 border-t border-foreground/10 px-3 pt-3 pb-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  Tune each string
                </span>
                {!isStandard && (
                  <button
                    className="cursor-pointer rounded-full text-xs font-medium text-retuned underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => onTuningChange(instrument.standard)}
                    type="button"
                  >
                    Back to standard
                  </button>
                )}
              </div>

              {/* One stepper per string, low string on the left */}
              <ul
                className="mt-1 grid gap-1"
                style={{
                  gridTemplateColumns: `repeat(${tuning.length}, minmax(0, 1fr))`,
                }}
              >
                {tuning.map((note, index) => {
                  const offset = note - instrument.standard[index];
                  const stringNumber = tuning.length - index;
                  const name = noteName(note, flats);
                  return (
                    <li
                      className="flex flex-col items-center"
                      key={stringNumber}
                    >
                      <button
                        aria-label={`Tune string ${stringNumber} up, now ${name}`}
                        className={stepper}
                        disabled={offset >= TUNING_RANGE.up}
                        onClick={() => retuneString(index, 1)}
                        type="button"
                      >
                        <ChevronUpIcon className="size-4" />
                      </button>
                      <span
                        className={cn(
                          'font-display text-lg font-bold',
                          offset !== 0 && 'text-retuned'
                        )}
                      >
                        {name}
                      </span>
                      <button
                        aria-label={`Tune string ${stringNumber} down, now ${name}`}
                        className={stepper}
                        disabled={offset <= TUNING_RANGE.down}
                        onClick={() => retuneString(index, -1)}
                        type="button"
                      >
                        <ChevronDownIcon className="size-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </PopoverContent>
        </Popover>

        {!isStandard && (
          <AndTooltip
            asChild
            trigger={
              <button
                aria-label="Back to standard tuning"
                className="absolute top-1/2 right-1.5 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-stage-raised/70 text-stage-foreground outline-none hover:bg-stage-raised focus-visible:ring-2 focus-visible:ring-stage-foreground compact:hidden"
                onClick={() => onTuningChange(instrument.standard)}
                type="button"
              >
                <RotateCcwIcon className="size-4" />
              </button>
            }
          >
            Back to standard tuning
          </AndTooltip>
        )}
      </div>

      {/* Lit while the guitar is turned for the left hand, and the quick way
          back: the switch itself is in the menu. A phone's dock has no room
          for one more button, so there it rides on the tuning button's
          corner. */}
      {isLeftHanded && (
        <AndTooltip
          asChild
          trigger={
            <button
              aria-label="Left-handed. Switch back to right-handed"
              className="relative mr-1 ml-0.5 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-stage-foreground/14 text-stage-foreground transition-colors outline-none after:absolute after:-inset-1 hover:bg-stage-foreground/24 focus-visible:ring-2 focus-visible:ring-stage-foreground compact:absolute compact:-top-2 compact:-right-1 compact:z-10 compact:m-0 compact:size-5 compact:bg-stage-foreground compact:text-stage compact:after:-inset-2 compact:hover:bg-stage-foreground"
              onClick={() => onLeftHandedChange(false)}
              type="button"
            >
              <HandIcon className="size-4 compact:size-3" />
            </button>
          }
        >
          Left-handed. Click to switch back
        </AndTooltip>
      )}
    </div>
  );
}
