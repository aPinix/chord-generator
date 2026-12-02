import { cn } from '@/lib/utils';
import type { TuningNotes } from '@/lib/tunings';
import type { StringState } from '@/types/chord';

/**
 * Small pictures drawn from what they stand for, where a stock icon would
 * say nothing about it: a tuning shown string by string, and the chord on
 * the fretboard as the diagram it will become.
 */

const BOX = 20;
const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

interface TuningGlyphProps {
  /** Open-string notes, low string first */
  tuning: TuningNotes;
  /** The same strings in standard tuning */
  standard: TuningNotes;
  className?: string;
}

/**
 * A tuning at a glance. Each string is a bar, low string on the left, all
 * centred on one line: at standard pitch they are the same length, a string
 * tuned down is shorter and one tuned up longer, a step for every semitone,
 * and each one moved wears the retuned colour. Standard is six even bars;
 * drop D has the first one short.
 *
 * The bars are rects so their length and colour can ease to the next
 * tuning's, one string after the other, when the tuning changes.
 */
export function TuningGlyph({ tuning, standard, className }: TuningGlyphProps) {
  const count = tuning.length;
  const middle = BOX / 2;
  const width = count >= 6 ? 1.9 : 2.3;
  return (
    <svg
      aria-hidden="true"
      className={cn('shrink-0', className)}
      viewBox={`0 0 ${BOX} ${BOX}`}
    >
      {tuning.map((note, index) => {
        const offset = note - (standard[index] ?? note);
        const x = 2.8 + (index * (BOX - 5.6)) / (count - 1);
        // Half the bar's length, before its round ends
        const half = clamp(4 + offset * 0.8, 0.4, 7.6);
        return (
          <rect
            className={cn(
              'fill-current transition-[y,height,color,opacity] duration-300 ease-out motion-reduce:transition-none',
              offset !== 0 ? 'text-retuned' : 'opacity-75'
            )}
            // biome-ignore lint/suspicious/noArrayIndexKey: strings never reorder
            key={index}
            rx={width / 2}
            // Length is set in CSS, where it can be eased; attributes cannot
            style={{
              y: `${middle - half - width / 2}px`,
              height: `${half * 2 + width}px`,
              transitionDelay: `${index * 25}ms`,
            }}
            width={width}
            x={x - width / 2}
          />
        );
      })}
    </svg>
  );
}

/** The tuning's glyph in a circle, to sit beside the instrument's */
export function TuningBadge({ className, ...glyph }: TuningGlyphProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-7 shrink-0 items-center justify-center rounded-full bg-current/10',
        className
      )}
    >
      <TuningGlyph className="size-4.5" {...glyph} />
    </span>
  );
}

interface DiagramGlyphProps {
  /** The chord on the fretboard, high string first */
  strings: StringState[];
  className?: string;
}

/**
 * The chord in hand as a tiny chord box, nut on top and low string on the
 * left: a plain dot wherever the fretboard has a finger, whichever finger it
 * is, and a cross over each muted string. It follows the fretboard as it
 * changes.
 */
export function DiagramGlyph({ strings, className }: DiagramGlyphProps) {
  const count = strings.length;
  const left = count >= 6 ? 3.5 : 4.5;
  const gap = (BOX - left * 2) / (count - 1);
  const top = 5.5;
  const height = 13;

  const frets = strings.map((string) =>
    typeof string.fret === 'number' ? string.fret : 0
  );
  const fretted = frets.filter((fret) => fret > 0);
  const highest = Math.max(0, ...fretted);
  // From the nut where the shape fits in four frets, else from its lowest
  // finger, with as many frets as the shape spans
  const first = highest <= 4 ? 1 : Math.min(...fretted);
  const rows = clamp(highest - first + 1, 4, 7);
  const row = height / rows;
  const hasNut = first === 1;
  const radius = Math.min(count >= 6 ? 1.3 : 1.5, row * 0.44);
  // The high string comes first; the diagram has it on the right
  const columnX = (index: number) => left + (count - 1 - index) * gap;

  return (
    <svg
      aria-hidden="true"
      className={cn('shrink-0', className)}
      viewBox={`0 0 ${BOX} ${BOX}`}
    >
      <g className="stroke-current opacity-50" strokeWidth={0.8}>
        {strings.map((_, index) => (
          <line
            // biome-ignore lint/suspicious/noArrayIndexKey: strings never reorder
            key={index}
            x1={left + index * gap}
            x2={left + index * gap}
            y1={top}
            y2={top + height}
          />
        ))}
        {Array.from({ length: rows }, (_, index) => (
          <line
            // biome-ignore lint/suspicious/noArrayIndexKey: rows never reorder
            key={index}
            x1={left}
            x2={BOX - left}
            y1={top + (index + 1) * row}
            y2={top + (index + 1) * row}
          />
        ))}
      </g>
      <line
        className={cn('stroke-current', !hasNut && 'opacity-50')}
        strokeLinecap="round"
        strokeWidth={hasNut ? 1.8 : 0.8}
        x1={left}
        x2={BOX - left}
        y1={hasNut ? top - 0.5 : top}
        y2={hasNut ? top - 0.5 : top}
      />
      {strings.map((string, index) => {
        const fret = frets[index];
        const x = columnX(index);
        if (string.fret === 'X') {
          return (
            <path
              className="stroke-current opacity-70"
              d={`M${x - 0.9} 1.3l1.8 1.8M${x + 0.9} 1.3l-1.8 1.8`}
              // biome-ignore lint/suspicious/noArrayIndexKey: strings never reorder
              key={index}
              strokeLinecap="round"
              strokeWidth={0.8}
            />
          );
        }
        if (fret < first || fret >= first + rows) return null;
        return (
          <circle
            className="fill-current"
            cx={x}
            cy={top + (fret - first + 0.5) * row}
            // biome-ignore lint/suspicious/noArrayIndexKey: strings never reorder
            key={index}
            r={radius}
          />
        );
      })}
    </svg>
  );
}
