// When each song was last opened on this device, for sorting the home page by
// what you have been playing lately
const KEY = 'songOpenedAt';

export const loadOpened = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
};

export const markOpened = (songId) => {
  if (!songId) return;
  const opened = loadOpened();
  opened[songId] = Date.now();
  localStorage.setItem(KEY, JSON.stringify(opened));
};
