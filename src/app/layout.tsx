import type { Metadata, Viewport } from 'next';
import { Flow_Block, Geist_Mono, Inter } from 'next/font/google';
import Script from 'next/script';
import { ThemeColorMeta } from '@/components/theme/theme-color-meta';
import { ThemeNameScript } from '@/components/theme/theme-name-script';
import { Toaster } from '@/components/ui/sonner';
import { Providers } from '@/config/providers.config';
import {
  APP_DESCRIPTION,
  APP_FAVICON_DARK,
  APP_FAVICON_LIGHT,
  APP_ICON_APPLE,
  APP_NAME,
  APP_SOCIAL_IMAGE,
  APP_THEME_COLOR,
  APP_URL,
} from '@/config/variables.config';
import { DEBUG_REACT_SCAN } from '@/config/variables-const.config';
import { BLEED_HOLD_SCRIPT, BLEED_SCRIPT } from '@/lib/bleed';
import { FROST_SCRIPT } from '@/lib/frost';
import '../styles/globals.css';

// One family for the interface and the headings. To give headings their own
// face, load it here with `variable: '--font-family-display'`.
const fontSans = Inter({
  variable: '--font-family-sans',
  subsets: ['latin'],
});

const fontMono = Geist_Mono({
  variable: '--font-family-mono',
  subsets: ['latin'],
});

const fontSkeleton = Flow_Block({
  variable: '--font-skeleton',
  subsets: ['latin'],
  weight: ['400'],
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_DESCRIPTION,
  metadataBase: new URL(APP_URL),
  openGraph: {
    title: APP_NAME,
    description: APP_DESCRIPTION,
    url: APP_URL,
    siteName: APP_NAME,
    images: [
      {
        url: APP_SOCIAL_IMAGE,
        width: 1200,
        height: 630,
        alt: APP_NAME,
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: APP_NAME,
    description: APP_DESCRIPTION,
    images: [APP_SOCIAL_IMAGE],
  },
  icons: {
    icon: [
      {
        media: '(prefers-color-scheme: light)',
        url: APP_FAVICON_LIGHT,
        href: APP_FAVICON_LIGHT,
      },
      {
        media: '(prefers-color-scheme: dark)',
        url: APP_FAVICON_DARK,
        href: APP_FAVICON_DARK,
      },
    ],
    // The Home Screen icon on an iPhone or iPad
    apple: [{ url: APP_ICON_APPLE, sizes: '180x180', type: 'image/png' }],
  },
  // Added to the Home Screen it opens as an app of its own, with the scene
  // running up under the status bar
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    statusBarStyle: 'black-translucent',
  },
};

// Matches the stage; ThemeColorMeta keeps it in step with the theme toggle
export const viewport: Viewport = {
  themeColor: APP_THEME_COLOR,
  // As an app the page runs to every edge of the screen; the interface keeps
  // clear of the status bar and the home indicator itself
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* use this script to inject the theme accent color */}
        <ThemeNameScript />
        {/* Before the first paint: which kind of glass this browser gets */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed string of our own
          dangerouslySetInnerHTML={{ __html: FROST_SCRIPT }}
          id="frost-script"
        />
        {/* Before the first paint: how far the scene runs under Safari's bars */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed string of our own
          dangerouslySetInnerHTML={{ __html: BLEED_SCRIPT }}
          id="bleed-script"
        />
        {DEBUG_REACT_SCAN && (
          <Script
            crossOrigin="anonymous"
            src="//unpkg.com/react-scan/dist/auto.global.js"
          />
        )}
      </head>
      <body
        className={`${fontSans.variable} ${fontMono.variable} ${fontSkeleton.variable} flex min-h-screen flex-col antialiased`}
        suppressHydrationWarning
      >
        <Providers>
          <ThemeColorMeta />
          <main className="flex flex-1 flex-col overflow-clip">{children}</main>
          {/* The page is there to scroll now: put it where it is held */}
          <script
            // biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed string of our own
            dangerouslySetInnerHTML={{ __html: BLEED_HOLD_SCRIPT }}
            id="bleed-hold-script"
          />
          <Toaster position="bottom-center" />
        </Providers>
      </body>
    </html>
  );
}
