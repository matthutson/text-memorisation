import { useSyncExternalStore } from 'react';

// Light, dark, or whatever the phone or computer is set to, which is where
// everybody starts. Following the device means changing along with it, at
// sunset say, without a reload.
const KEY = 'appearance';
export const APPEARANCES = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'device', label: 'Device' }
];

const device = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set();
const read = () => {
  const saved = localStorage.getItem(KEY);
  return APPEARANCES.some(item => item.id === saved) ? saved : 'device';
};
let choice = read();
const isDark = () => (choice === 'device' ? device.matches : choice === 'dark');

const apply = () => {
  document.documentElement.classList.toggle('dark', isDark());
  // So menus, scrollbars and the page behind it all match
  document.documentElement.style.colorScheme = isDark() ? 'dark' : 'light';
  listeners.forEach(listener => listener());
};
apply();
device.addEventListener('change', apply);
// Chosen in another tab
window.addEventListener('storage', (event) => { if (event.key === KEY) { choice = read(); apply(); } });

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const chooseAppearance = (id) => {
  choice = id;
  localStorage.setItem(KEY, id);
  apply();
};

export function useAppearance() {
  return {
    appearance: useSyncExternalStore(subscribe, () => choice),
    isDarkMode: useSyncExternalStore(subscribe, isDark)
  };
}
