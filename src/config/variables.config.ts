// app --------------------

// the name of the app
export const APP_NAME: string = 'Fretmaker';
export const APP_DESCRIPTION: string =
  'Design chords for guitar and bass and download them as diagrams.';

// the favicon of the app
export const APP_FAVICON_LIGHT: string = '/images/app/fretmaker-logo.svg';
export const APP_FAVICON_DARK: string = '/images/app/fretmaker-logo.svg';

// the Home Screen icons: the logo on the stage's green, with no transparency,
// drawn from fretmaker-icon.svg. A phone rounds the corners itself.
export const APP_ICON_APPLE: string = '/images/app/fretmaker-icon-180.png';
export const APP_ICON_192: string = '/images/app/fretmaker-icon-192.png';
export const APP_ICON_512: string = '/images/app/fretmaker-icon-512.png';

// the stage's green in the light theme: what a phone shows round the app
// before the page has loaded
export const APP_THEME_COLOR: string = '#c3e5d7';

// the social media preview image
export const APP_SOCIAL_IMAGE: string = '/images/app/fretmaker-social.jpg';
export const APP_URL: string = 'https://fretmaker.vercel.app';

// the source code, with bug and feature issue forms
export const APP_REPO_URL: string = 'https://github.com/aPinix/chord-generator';

// feedback arrives by email
export const APP_FEEDBACK_EMAIL: string = 'a.pinix@gmail.com';

// Every feedback email starts with this tag, so a mail filter on
// subject:"[Fretmaker]" catches them all
export const APP_FEEDBACK_SUBJECT: string = '[Fretmaker] Feedback';

/**
 * The email draft: a bug half and a feature half, each with examples so
 * people know what to write. `deviceAndBrowser` fills in that line when the
 * page knows it (see `describeDevice`).
 */
export function buildFeedbackBody(deviceAndBrowser = ''): string {
  return [
    'Hi,',
    '',
    'BUG',
    'What happened: (e.g. "Strum plays no sound after I pick a chord")',
    'What I expected: (e.g. "To hear the chord with the nylon guitar")',
    `Device and browser: ${deviceAndBrowser || '(e.g. "iPhone, Safari 26")'}`,
    '',
    'FEATURE REQUEST',
    'What I\'d like: (e.g. "Download all my saved chords as one image")',
    'Why it would help: (e.g. "To print one chord sheet per song")',
    '',
  ].join('\n');
}

/** Opens the visitor's email app with a draft already filled in. */
export function buildFeedbackUrl(deviceAndBrowser = ''): string {
  return `mailto:${APP_FEEDBACK_EMAIL}?subject=${encodeURIComponent(
    APP_FEEDBACK_SUBJECT
  )}&body=${encodeURIComponent(buildFeedbackBody(deviceAndBrowser))}`;
}
