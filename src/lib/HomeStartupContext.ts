import { createContext } from 'react';

/** Lets app startup work wait until Home has committed data or an error. */
export const HomeStartupContext = createContext({
  homeReady: false,
  markHomeReady: () => {},
});
