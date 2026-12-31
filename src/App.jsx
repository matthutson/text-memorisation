import React, { useState, useEffect } from 'react';
import { Theme } from '@radix-ui/themes';
import HomePage from './components/HomePage';
import TextMemorisationApp from './components/TextMemorisationApp';
import SignIn from './components/SignIn';
import SessionsPage, { GuestBar } from './components/SessionsPage';
import SessionPage from './components/SessionPage';
import SetsPage from './components/SetsPage';
import SetPage from './components/SetPage';
import { getText, getCachedTags, getCachedTexts } from './utils/storage';
import { isSignedIn, onAuthChange } from './utils/db';
import { markOpened } from './utils/recentlyOpened';
import { chooseAppearance, useAppearance } from './hooks/useAppearance';
import { listAround, playsBy, wakeSound } from './utils/playlist';
import { WordsProvider } from './components/Words';
import './components/controls.css';
import './components/sessions.css';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ error, errorInfo });
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="ses-main">
          <h1 className="ses-name">That’s our mistake, not yours</h1>
          <p className="ses-text" style={{ margin: '12px 0 20px' }}>This page stopped working. Your songs are safe.</p>
          <a className="ctl-button is-on" style={{ textDecoration: 'none', padding: '0 20px' }} href="/">Back to the songs</a>
          <details style={{ whiteSpace: 'pre-wrap', marginTop: 32 }}>
            <summary>What the computer said</summary>
            {this.state.error && this.state.error.toString()}
            <br />
            {this.state.errorInfo && this.state.errorInfo.componentStack}
          </details>
        </div>
      );
    }

    return this.props.children;
  }
}

// URL structure:
//   /                -> home, all songs
//   /tag/<tagId>     -> home, filtered to one tag
//   /song/<songId>   -> practice view for that song
//   /sessions        -> every session
//   /session/<id>    -> one session
//   /sets            -> sets of tunes
//   /set/<id>        -> one set, wherever it is kept
// A song opened from a session carries ?version=<the version it plays>.
// /folder/<id> still resolves, so links made before tags keep working.
const parseRoute = (path) => {
  const { pathname, searchParams } = new URL(path, window.location.origin);
  const song = pathname.match(/^\/song\/([^/]+)\/?$/);
  if (song) return { view: 'practice', songId: decodeURIComponent(song[1]), versionId: searchParams.get('version') };

  if (/^\/sessions\/?$/.test(pathname)) return { view: 'sessions' };
  const session = pathname.match(/^\/session\/([^/]+)\/?$/);
  if (session) return { view: 'session', sessionId: decodeURIComponent(session[1]), isNew: searchParams.has('new') };

  if (/^\/sets\/?$/.test(pathname)) return { view: 'sets' };
  const set = pathname.match(/^\/set\/([^/]+)\/?$/);
  if (set) return { view: 'set', setId: decodeURIComponent(set[1]), isNew: searchParams.has('new') };

  const tag = pathname.match(/^\/(?:tag|folder)\/([^/]+)\/?$/);
  if (tag) return { view: 'home', tagId: decodeURIComponent(tag[1]) };

  return { view: 'home', tagId: 'all' };
};

function App() {
  const [signedIn, setSignedIn] = useState(isSignedIn);
  useEffect(() => onAuthChange(setSignedIn), []);

  const [route, setRoute] = useState(() => parseRoute(window.location.href));
  const [currentText, setCurrentText] = useState(null);
  const [notFoundSongId, setNotFoundSongId] = useState(null);
  const [isLoading, setIsLoading] = useState(() => {
    // Skip loading screen if we have cached data
    return !getCachedTags();
  });
  const { isDarkMode } = useAppearance();

  // Seeing the app as a guest would. This is a view, not a lock: there is one
  // account, and it is the admin's.
  const [isGuest, setIsGuest] = useState(() => sessionStorage.getItem('guestView') === 'on');
  const viewAsGuest = (isOn) => {
    setIsGuest(isOn);
    if (isOn) sessionStorage.setItem('guestView', 'on');
    else sessionStorage.removeItem('guestView');
  };

  const navigate = (path, { replace = false } = {}) => {
    if (replace) {
      window.history.replaceState({ appNav: true }, '', path);
    } else {
      window.history.pushState({ appNav: true }, '', path);
    }
    setRoute(parseRoute(path));
  };

  // Back/forward navigation
  useEffect(() => {
    const onPopState = () => setRoute(parseRoute(window.location.href));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Resolve the song for /song/<id> routes (deep links, refresh, back/forward)
  useEffect(() => {
    if (!signedIn) return;
    if (route.view !== 'practice') return;
    if (currentText?.id === route.songId) return;

    let cancelled = false;
    (async () => {
      const text = await getText(route.songId);
      if (cancelled) return;
      if (text) {
        setCurrentText(text);
      } else {
        setNotFoundSongId(route.songId);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [route, currentText, signedIn]);

  // Note when a song is opened, however it was reached, for the home page's
  // Recently opened sort
  useEffect(() => {
    if (route.view === 'practice' && currentText?.id === route.songId) markOpened(currentText.id);
  }, [route, currentText?.id]);

  // Keep the tab title in sync with the current view
  useEffect(() => {
    if (route.view === 'practice' && currentText?.id === route.songId && currentText.title) {
      document.title = `${currentText.title} — THE FOLK`;
    } else {
      const page = { sets: 'Sets', sessions: 'Sessions' }[route.view];
      document.title = page ? `${page} — THE FOLK` : 'THE FOLK';
    }
  }, [route, currentText]);

  useEffect(() => {
    if (!isLoading) return;
    // Brief loading screen only on first visit (no cached data)
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 800);
    return () => clearTimeout(timer);
  }, []);

  const toggleDarkMode = () => chooseAppearance(isDarkMode ? 'light' : 'dark');

  const handlePracticeText = (text) => {
    setCurrentText(text);
    navigate(`/song/${encodeURIComponent(text.id)}`);
  };

  // ---- Going through a list, one song after another ----

  const [list, setList] = useState(null); // { name, ids, songId, isDue, missed }
  const [turn, setTurn] = useState(0); // each song that comes round starts afresh
  const [rounds, setRounds] = useState(() => Number(localStorage.getItem('playlistRounds')) || 1);

  const playInList = (next, songId, { isDue = true, replace = true } = {}) => {
    const song = (getCachedTexts() || []).find(text => text.id === songId);
    if (!song) { setList(null); return; }
    setList({ ...next, songId, isDue });
    setTurn(turn + 1);
    setCurrentText(song);
    // One place in the history for the whole list, so Back leaves it
    navigate(`/song/${encodeURIComponent(songId)}`, { replace });
  };
  const playList = (name, songs) => {
    wakeSound();
    playInList({ name, ids: songs.map(song => song.id), missed: 0 }, songs[0].id, { replace: false });
  };
  // Leaving for home, or for another song, is the end of it
  const isAstray = Boolean(list) && (route.view !== 'practice' || route.songId !== list.songId);
  if (isAstray) setList(null);

  const playlistFor = (song) => {
    if (!song || isGuest) return null;
    const songs = getCachedTexts() || [];
    const { name, ids } = list || listAround(songs.find(item => item.id === song.id) || song, songs);
    const at = ids.indexOf(song.id);
    const from = (by) => ids[((at < 0 && by < 0 ? 0 : at) + by + ids.length) % ids.length];
    const step = (by, isDue, missed = 0) => playInList({ name, ids, missed }, from(by), { isDue });
    return {
      name, at, rounds, step,
      isOn: Boolean(list),
      isDue: Boolean(list?.isDue),
      count: ids.length,
      next: songs.find(item => item.id === from(1))?.title || '',
      canStart: Boolean(playsBy(song)) && ids.some(id => id !== song.id),
      start: () => {
        wakeSound();
        // One that isn't on the list yet is where it starts from
        setList({ name, ids: at < 0 ? [song.id, ...ids] : ids, songId: song.id, isDue: false, missed: 0 });
      },
      stop: () => setList(null),
      // When none of them will open there is nothing to go round
      miss: () => (list.missed + 1 >= ids.length ? setList(null) : step(1, true, list.missed + 1)),
      setRounds: (next) => { setRounds(next); localStorage.setItem('playlistRounds', String(next)); }
    };
  };

  const openSession = (id, { isNew = false } = {}) => navigate(`/session/${encodeURIComponent(id)}${isNew ? '?new' : ''}`);

  const openSet = (id, { isNew = false, replace = false } = {}) => navigate(`/set/${encodeURIComponent(id)}${isNew ? '?new' : ''}`, { replace });

  const openSessionSong = (song, versionId) => {
    setCurrentText(song);
    navigate(`/song/${encodeURIComponent(song.id)}${versionId ? `?version=${encodeURIComponent(versionId)}` : ''}`);
  };

  // Up one level, by going back when that is where we came from
  const leaveTo = (path) => () => {
    if (window.history.state?.appNav) window.history.back();
    else navigate(path, { replace: true });
  };

  const handleSelectTag = (tagId) => {
    navigate(tagId === 'all' ? '/' : `/tag/${encodeURIComponent(tagId)}`);
  };

  const handleExitPractice = () => {
    // If we navigated here within the app, going back returns to the exact
    // home view the user came from; on a deep link, fall back to the song's
    // first tag
    if (window.history.state?.appNav) {
      window.history.back();
    } else {
      const tagId = !isGuest && currentText?.tagIds?.[0];
      navigate(tagId ? `/tag/${encodeURIComponent(tagId)}` : '/', { replace: true });
    }
    // currentText stays cached so revisiting the same song skips the refetch
  };

  // Refresh current text data from database (useful after stems upload)
  const refreshCurrentText = async () => {
    if (currentText?.id) {
      console.log('[App] Refreshing text data from database for:', currentText.id);
      // Skip the cache: the change came from the fetcher, not from this tab
      const updatedText = await getText(currentText.id, { refresh: true });
      if (updatedText) {
        setCurrentText(updatedText);
      }
    }
  };

  if (!signedIn) {
    return (
      <Theme appearance={isDarkMode ? 'dark' : 'light'} accentColor="blue" radius="medium" scaling="100%">
        <SignIn onSignedIn={() => setSignedIn(isSignedIn())} />
      </Theme>
    );
  }

  const isPractice = route.view === 'practice';
  const practiceReady = isPractice && currentText?.id === route.songId;
  const songNotFound = isPractice && notFoundSongId === route.songId;

  if (isLoading || (isPractice && !practiceReady && !songNotFound)) {
    return (
      <div className={`min-h-screen flex items-center justify-center transition-colors ${isDarkMode ? 'bg-gray-900' : 'bg-gray-50'}`}>
        <div className="text-center">
          <h1 className={`text-4xl font-bold mb-4 transition-colors ${isDarkMode ? 'text-blue-400' : 'text-blue-600'}`}>
            THE FOLK
          </h1>
          <p className={`text-lg transition-colors ${isDarkMode ? 'text-gray-400' : 'text-gray-600'}`}>
            Getting the tunes out…
          </p>
        </div>
      </div>
    );
  }

  if (isPractice && songNotFound) {
    return (
      <div className={`min-h-screen flex items-center justify-center transition-colors ${isDarkMode ? 'bg-gray-900' : 'bg-gray-50'}`}>
        <div className="text-center">
          <h1 className={`text-2xl font-bold mb-4 transition-colors ${isDarkMode ? 'text-white' : 'text-black'}`}>
            That one isn’t here any more
          </h1>
          <button
            onClick={() => navigate('/', { replace: true })}
            className={`px-4 py-2 rounded-lg transition-colors ${isDarkMode
              ? 'bg-blue-600 text-white hover:bg-blue-500'
              : 'bg-blue-600 text-white hover:bg-blue-700'
              }`}
          >
            Back to the songs
          </button>
        </div>
      </div>
    );
  }

  return (
    <Theme appearance={isDarkMode ? 'dark' : 'light'} accentColor="blue" radius="medium" scaling="100%">
    <ErrorBoundary>
    <WordsProvider>
      {isGuest && <GuestBar onLeave={() => viewAsGuest(false)} />}
      {route.view === 'session' ? (
        <SessionPage
          key={route.sessionId}
          sessionId={route.sessionId}
          isNew={route.isNew}
          isGuest={isGuest}
          onBack={leaveTo('/sessions')}
          onOpenSong={openSessionSong}
          onPlaySet={openSet}
          onViewAsGuest={() => viewAsGuest(true)}
        />
      ) : route.view === 'set' ? (
        <SetPage
          key={route.setId}
          setId={route.setId}
          isNew={route.isNew}
          isGuest={isGuest}
          onBack={leaveTo(isGuest ? '/sessions' : '/sets')}
          onOpenSet={openSet}
          onOpenSong={openSessionSong}
        />
      ) : route.view === 'sets' && !isGuest ? (
        <SetsPage onOpen={openSet} onBack={leaveTo('/')} />
      ) : route.view === 'sessions' || (isGuest && !isPractice) ? (
        // A guest has the sessions and what is in them, and nothing else
        <SessionsPage
          isGuest={isGuest}
          onOpen={openSession}
          onBack={leaveTo('/')}
          onViewAsGuest={() => viewAsGuest(true)}
        />
      ) : !isPractice ? (
        <HomePage
          onOpenSessions={() => navigate('/sessions')}
          onOpenSets={() => navigate('/sets')}
          onPracticeText={handlePracticeText}
          selectedTagId={route.tagId}
          onSelectTag={handleSelectTag}
          onPlayList={playList}
          isDarkMode={isDarkMode}
          onToggleDarkMode={toggleDarkMode}
        />
      ) : (
        <TextMemorisationApp
          key={`${isGuest ? 'guest' : 'admin'} ${turn}`}
          playlist={playlistFor(currentText)}
          isGuest={isGuest}
          openVersionId={route.versionId}
          initialText={currentText?.content || ''}
          textData={currentText}
          onExit={handleExitPractice}
          onTextDataUpdate={refreshCurrentText}
          isDarkMode={isDarkMode}
          onToggleDarkMode={toggleDarkMode}
        />
      )}
    </WordsProvider>
    </ErrorBoundary>
    </Theme>
  );
}

export default App;
