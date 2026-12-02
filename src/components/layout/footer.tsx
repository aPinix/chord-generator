import { GlobeIcon, MessageCircleIcon } from 'lucide-react';
import Link from 'next/link';
import { APP_NAME, APP_REPO_URL } from '@/config/variables.config';
import { GitHubLogo, LinkedInLogo, XLogo } from '../brand-icons';
import { FeedbackLink } from './feedback-link';

// Brand marks are the real solid logos; the website keeps a plain globe
const socialLinks = [
  {
    name: 'Website',
    href: 'https://apinix.com/',
    icon: <GlobeIcon className="size-4" />,
  },
  {
    name: 'X',
    href: 'https://x.com/aPinix',
    icon: <XLogo className="size-3.5" />,
  },
  {
    name: `${APP_NAME} on GitHub`,
    href: APP_REPO_URL,
    icon: <GitHubLogo className="size-4" />,
  },
  {
    name: 'LinkedIn',
    href: 'https://linkedin.com/in/pinix',
    icon: <LinkedInLogo className="size-3.5" />,
  },
];

/** Who made it and where to reach them. Sits at the foot of the help panel. */
export function Credits() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p className="text-xs text-muted-foreground">
        © {currentYear} {APP_NAME} · Built by{' '}
        <Link
          className="font-medium text-foreground underline-offset-4 transition-colors hover:underline"
          href="https://github.com/aPinix"
          rel="noopener noreferrer"
          target="_blank"
        >
          aPinix
        </Link>
      </p>

      <div className="flex items-center gap-2">
        {/* A button of its own, so it does not read as part of the credit */}
        <FeedbackLink className="flex h-7 items-center gap-1.5 rounded-full bg-foreground/8 pr-3 pl-2.5 text-xs font-medium text-foreground transition-colors outline-none hover:bg-foreground/14 focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-9">
          <MessageCircleIcon className="size-3.5" />
          Send feedback
        </FeedbackLink>
        <div className="-mr-1.5 flex items-center">
          {socialLinks.map((link) => (
            <Link
              aria-label={link.name}
              className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/8 hover:text-foreground pointer-coarse:size-10"
              href={link.href}
              key={link.name}
              rel="noopener noreferrer"
              target="_blank"
            >
              {link.icon}
            </Link>
          ))}
        </div>
      </div>
    </footer>
  );
}
