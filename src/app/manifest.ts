import type { MetadataRoute } from 'next';
import {
  APP_DESCRIPTION,
  APP_ICON_192,
  APP_ICON_512,
  APP_NAME,
  APP_THEME_COLOR,
} from '@/config/variables.config';

/**
 * What a phone or a desktop browser needs to install the site as an app:
 * its name, its icons, and that it opens in a window of its own.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: APP_DESCRIPTION,
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: APP_THEME_COLOR,
    theme_color: APP_THEME_COLOR,
    icons: [
      { src: APP_ICON_192, sizes: '192x192', type: 'image/png' },
      { src: APP_ICON_512, sizes: '512x512', type: 'image/png' },
      // The pick sits well inside the middle of the square, so the same
      // image can be cut to whatever shape a launcher uses
      {
        src: APP_ICON_512,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
