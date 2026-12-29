// A MusicXML score read as a lead sheet: one line of tune with its chords
// above it, and the guitar tab underneath only when it is wanted.

const child = (el, name) => el && Array.from(el.children).find(c => c.localName === name);
const childrenNamed = (el, name) => Array.from(el.children).filter(c => c.localName === name);
const number = (el, name) => Number(child(el, name)?.textContent) || 0;
const measuresOf = (part) => childrenNamed(part, 'measure');
const isTabClef = (clef) => child(clef, 'sign')?.textContent.trim().toUpperCase() === 'TAB';

/** Every element of a part with the moment in its bar it falls on, in quarter notes */
const timeline = (part) => {
  let divisions = 1;
  return measuresOf(part).map(measure => {
    let now = 0;
    return Array.from(measure.children).map(el => {
      if (el.localName === 'attributes') divisions = number(el, 'divisions') || divisions;
      const at = now + (el.localName === 'harmony' ? number(el, 'offset') / divisions : 0);
      const length = number(el, 'duration') / divisions;
      if (el.localName === 'backup') now -= length;
      else if (el.localName === 'forward' || (el.localName === 'note' && !child(el, 'chord'))) now += length;
      return { el, at };
    });
  });
};

/** Chords written over the tab belong over the tune, where they will be read */
const moveChords = (from, to) => {
  const target = timeline(to);
  timeline(from).forEach((items, index) => {
    items.filter(item => item.el.localName === 'harmony').forEach(({ el, at }) => {
      const measure = target[index];
      if (!measure) return;
      const next = measure.find(item => item.el.localName === 'note' && item.at >= at - 1e-6);
      const chord = to.ownerDocument.importNode(el, true);
      child(chord, 'offset')?.remove();
      child(chord, 'staff')?.remove();
      const parent = measuresOf(to)[index];
      parent.insertBefore(chord, next?.el || null);
    });
  });
};

/** Take the tab staff out of a part that holds both the notes and the tab */
const removeTabStaff = (part) => {
  const clefs = Array.from(part.querySelectorAll('clef'));
  const staff = clefs.find(isTabClef)?.getAttribute('number');
  if (!staff) return;
  measuresOf(part).forEach(measure => {
    Array.from(measure.children).forEach(el => {
      if (el.localName === 'attributes') {
        Array.from(el.children).forEach(item => {
          if (['clef', 'staff-details', 'key', 'time', 'transpose'].includes(item.localName) && item.getAttribute('number') === staff) item.remove();
          if (item.localName === 'staves') item.textContent = String(Math.max(1, Number(item.textContent) - 1));
        });
      } else if (child(el, 'staff')?.textContent.trim() === staff) {
        el.remove();
      }
    });
    // Without the tab there is nothing to go back and write
    while (['backup', 'forward'].includes(measure.lastElementChild?.localName)) measure.lastElementChild.remove();
  });
};

/**
 * The score as a lead sheet: { xml, hasTab }. hasTab says whether there is tab
 * that can be shown or hidden, which there is not when tab is all there is.
 */
export function leadSheetXml(xml, { isTabShown = false } = {}) {
  if (!/<sign>\s*TAB\s*<\/sign>/i.test(xml)) return { xml, hasTab: false };
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) return { xml, hasTab: false };

  const parts = Array.from(doc.querySelectorAll('part'));
  const isAllTab = (part) => {
    const clefs = Array.from(part.querySelectorAll('clef'));
    return clefs.length > 0 && clefs.every(isTabClef);
  };
  const tabs = parts.filter(isAllTab);
  const tunes = parts.filter(part => !tabs.includes(part));
  if (!tunes.length) return { xml, hasTab: false };

  const chordsOver = (list) => list.some(part => part.querySelector('harmony'));
  const chordedTab = tabs.find(part => part.querySelector('harmony'));
  if (chordedTab && !chordsOver(tunes)) moveChords(chordedTab, tunes[0]);
  tabs.forEach(part => part.querySelectorAll('harmony').forEach(el => el.remove()));

  if (!isTabShown) {
    tabs.forEach(part => {
      doc.querySelector(`score-part[id="${part.getAttribute('id')}"]`)?.remove();
      part.remove();
    });
    tunes.forEach(removeTabStaff);
  }
  return { xml: new XMLSerializer().serializeToString(doc), hasTab: true };
}
