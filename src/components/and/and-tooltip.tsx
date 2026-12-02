import { Kbd } from '../ui/kbd';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';

interface AndTooltipProps {
  side?: 'top' | 'right' | 'bottom' | 'left';
  trigger: React.ReactNode;
  asChild?: boolean;
  /** The key that does the same thing, shown after the label */
  shortcut?: string;
  children: React.ReactNode;
}

export const AndTooltip = ({
  side = 'top',
  trigger,
  asChild,
  shortcut,
  children,
}: AndTooltipProps) => {
  return (
    <Tooltip>
      <TooltipTrigger
        render={asChild ? (trigger as React.ReactElement) : undefined}
      >
        {trigger}
      </TooltipTrigger>
      <TooltipContent
        className={shortcut ? 'flex items-center gap-2 pr-1.5' : undefined}
        side={side}
      >
        {children}
        {/* Keys are no use on a touch screen, where tooltips do not open */}
        {shortcut && <Kbd>{shortcut}</Kbd>}
      </TooltipContent>
    </Tooltip>
  );
};
