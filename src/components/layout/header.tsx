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
          src="/images/app/chord-generator-logo.svg"
        />
        <div className="flex items-baseline gap-3">
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            {APP_NAME}
          </span>
          <h1 className="hidden text-sm text-stage-muted xl:block">
            Guitar chord diagram maker
          </h1>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </header>
  );
};
