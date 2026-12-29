import { createContext, useContext } from 'react';

export const Words = createContext(() => {});
/** Opens the sheet that says what a word means: explain('Dorian'), a list of words, or 'all' */
export const useWords = () => useContext(Words);
