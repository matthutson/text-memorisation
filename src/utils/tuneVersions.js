// A tune's versions are the scores kept on the song. What is known about each
// one is kept beside them, by the score's id:
//   { [scoreId]: { name, key, learnedFrom, votes: { [voter]: true } } }
//
// Everyone has one vote per tune. The version with the most is the definitive
// one, and is what opens unless a session has picked another.

/** Something with no words, and no backing track to sing to, is a tune */
export const isTuneOnly = (song) => !song?.content?.trim() && !(song?.stems || []).length;

export const versionsOf = (scores = [], notes = {}, voter = null) => {
  const versions = scores.map(score => {
    const note = notes?.[score.id] || {};
    return {
      ...score,
      name: note.name || score.name,
      key: note.key || '',
      learnedFrom: note.learnedFrom || '',
      votes: Object.keys(note.votes || {}).length,
      isMine: !!note.votes?.[voter]
    };
  });
  const most = Math.max(0, ...versions.map(version => version.votes));
  // A tie stays with whichever was there first
  const definitive = most > 0 ? versions.find(version => version.votes === most) : null;
  return versions.map(version => ({ ...version, isDefinitive: version === definitive }));
};

/** The version to open: the session's pick, then the most voted, then the first */
export const versionToOpen = (versions, picked) =>
  versions.find(version => version.id === picked) ||
  versions.find(version => version.isDefinitive) ||
  versions[0] || null;

/** Move someone's vote to a version, or take it back if it was already there */
export const withVote = (notes, scoreId, voter) => {
  const had = !!notes?.[scoreId]?.votes?.[voter];
  const next = {};
  for (const [id, note] of Object.entries(notes || {})) {
    const votes = { ...note.votes };
    delete votes[voter];
    next[id] = { ...note, votes };
  }
  if (!had) next[scoreId] = { ...next[scoreId], votes: { ...next[scoreId]?.votes, [voter]: true } };
  return next;
};
