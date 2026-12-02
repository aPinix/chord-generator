'use client';

import { useEffect, useEffectEvent } from 'react';

export const isTextField = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  target.closest('input, textarea, select, [contenteditable="true"]') !== null;

// Anything that has taken over the keyboard: a dialog, an open menu or list.
// A list that has been open once stays in the page, marked closed.
const OVERLAYS =
  ':is([role="dialog"], [role="listbox"], [role="menu"]):not([data-closed], [data-closed] *)';

/**
 * A single letter that does something anywhere on the page.
 *
 * It stays out of the way of typing, of browser shortcuts (no ⌘, Ctrl or
 * Alt) and of whatever is open: a dialog or a menu keeps the keyboard to
 * itself. The one exception is the menu the key opened. Pass `isOwnOpen`
 * while it is showing and the same key reaches `onPress` again to close it.
 */
export function useHotkey(
  key: string,
  onPress: () => void,
  isOwnOpen = false
) {
  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== key || event.repeat) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (isTextField(event.target)) return;
    if (!isOwnOpen && document.querySelector(OVERLAYS)) return;
    // A list, open or just focused, would take the letter as the start of
    // a name to jump to: the key goes no further
    event.preventDefault();
    event.stopPropagation();
    onPress();
  });

  useEffect(() => {
    // Caught on the way down, before a focused list can act on the letter
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, []);
}
