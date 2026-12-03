import { APP_NAME } from '@/config/variables.config';
import { cn } from '@/lib/utils';
import { AndImage } from '../and/and-image';

interface HeaderProps {
  /** Actions shown on the right */
  children?: React.ReactNode;
  className?: string;
}

/** The top bar: the name on the left, a few actions on the right. */
export const Header = ({ children, className }: HeaderProps) => {
  return (
    <header
      className={cn(
        'flex items-center justify-between gap-3 px-4 pt-3 sm:px-6 sm:pt-4',
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <AndImage
          alt=""
          className="size-8 object-contain"
          src="/images/app/fretmaker-logo.svg"
        />
        <div className="flex items-baseline gap-3">
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            {APP_NAME}
          </span>
          {/* The tagline is drawn by HeaderTagline, straight on the picture.
              This holds its place in the row. */}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </header>
  );
};

/**
 * What the app is, beside its name. It lies straight on the scene rather
 * than in the header with the controls, because only there can it blend
 * with the picture behind it (see `.on-picture`). Its row copies the
 * header's, with the logo and the name as unseen spacers, so the words
 * land on the name's baseline.
 */
export const HeaderTagline = () => {
  return (
    <div className="hud-beside pointer-events-none absolute inset-x-0 top-0 px-4 pt-3 max-xl:hidden sm:px-6 sm:pt-4">
      {/* As tall as the header's row, which the search field sets */}
      <div className="flex h-11 items-center gap-2.5 pointer-coarse:h-12">
        <span aria-hidden="true" className="size-8 shrink-0" />
        <div className="flex items-baseline gap-3">
          <span
            aria-hidden="true"
            className="invisible font-display text-lg font-bold tracking-tight whitespace-nowrap"
          >
            {APP_NAME}
          </span>
          <h1 className="on-picture text-sm font-medium whitespace-nowrap">
            Chord diagram maker
          </h1>
        </div>
      </div>
    </div>
  );
};
