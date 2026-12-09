// Every song has its own address, so it can be linked to, bookmarked and
// opened in a tab of its own.

export const songPath = (song) => (song?.id ? `/song/${encodeURIComponent(song.id)}` : '/');

// A click that asks the browser for a new tab or window: ⌘/Ctrl-click,
// Shift-click or the middle button. Those are left to the browser.
export const wantsNewTab = (event) =>
  event.metaKey || event.ctrlKey || event.shiftKey || event.button === 1;
