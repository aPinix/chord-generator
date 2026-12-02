/**
 * The frosted look for anything that opens over the scene: menus, the search
 * results, the help panel, the dialogs. A tint over the blurred scene, with
 * no outline, like the capsules in the dock.
 *
 * See `frost-panel` in globals.css for the surface, and lib/frost.ts for the
 * stand-in used where a live `backdrop-filter` misbehaves.
 */
export const glassPanel =
  'frost-panel shadow-[0_20px_44px_-18px_rgb(0_0_0/50%)] ring-0';
