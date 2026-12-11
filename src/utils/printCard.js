// Printing a song as an A5 card.
//
// A card is something to keep on a music stand or in a gig bag, so it aims to
// hold the whole song on one side of A5. The words and chords are set in a
// monospaced face, because a chord sits over the syllable it is played on and
// only fixed-width letters keep it there. The type then shrinks, or the song
// splits into two columns, until everything fits; a song too long for one card
// is laid out over as many cards as it needs, each a whole A5 card.
//
// The card opens in its own tab as a preview with a Print button, so the same
// page serves for printing on card and for saving a PDF.

import { isChord, prefersFlats, transposeChordText, formatSteps } from './chords';
import { scoresToSvg } from './scoreSvg';

const SECTION = /^\s*\[(.+)\]\s*$/;

// The practice view's own test for a chord line. Hiding follows it, so the
// card hides exactly the letters the screen hides.
const SCREEN_CHORD = /^[A-G](#|b)?(m|maj|min|dim|aug|sus|add)?\d*(\/[A-G](#|b)?)?$/;
const screenCountsAsChords = (line) => {
  const tokens = line.trim().split(/\s+/);
  return tokens.filter(token => SCREEN_CHORD.test(token)).length / tokens.length > 0.6;
};

// Which of `total` letters stay visible: `percentage` of them, evenly spread
const visibleSet = (total, percentage) => {
  const visible = new Set();
  const count = Math.ceil(total * (percentage / 100));
  if (total <= 0 || count <= 0) return visible;
  const step = total / count;
  for (let i = 0; i < count; i++) visible.add(Math.floor(i * step));
  return visible;
};

// Reports whether a letter falls in the first `wordCount` words of its line
const anchorTracker = (wordCount) => {
  let wordsSeen = 0;
  let inWord = false;
  return (char) => {
    if (/\s/.test(char)) {
      inWord = false;
      return wordsSeen < wordCount;
    }
    if (!inWord) {
      inWord = true;
      wordsSeen += 1;
    }
    return wordsSeen <= wordCount;
  };
};

/**
 * Hide letters the way the practice view does: `visibility` percent of the
 * hideable letters stay, spread evenly through the song, the rest become "·".
 * The first `anchorWords` words of every line, and all spacing, always stay.
 */
const hideWords = (stanzas, visibility, anchorWords) => {
  const lines = stanzas.flatMap(stanza => stanza.lines).filter(line => line.hideable);
  const marks = lines.map(line => {
    const isAnchor = anchorTracker(anchorWords);
    return Array.from(line.text, char => {
      const anchored = isAnchor(char);
      return !/\s/.test(char) && !anchored;
    });
  });
  const total = marks.reduce((sum, list) => sum + list.filter(Boolean).length, 0);
  const visible = visibleSet(total, visibility);

  let index = 0;
  lines.forEach((line, at) => {
    line.full = line.text;
    line.text = Array.from(line.text, (char, i) => {
      if (!marks[at][i]) return char;
      return visible.has(index++) ? char : '·';
    }).join('');
  });
};

// A line is chords when most of what is on it reads as chords
const isChordLine = (line) => {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return false;
  const chords = tokens.filter(isChord).length;
  return chords / tokens.length > 0.6;
};

// The song's words as plain lines, whether it was typed in the editor or pasted
const linesOf = (content) => {
  const source = String(content || '');
  const isHtml = /^\s*<[^>]+>/.test(source) || /<\/(p|div|pre)>/.test(source);
  if (!isHtml) return source.replace(/\r\n?/g, '\n').split('\n');

  const doc = new DOMParser().parseFromString(source, 'text/html');
  const blockSelector = 'p, div, li, pre, h1, h2, h3, h4, h5, h6';
  const blocks = Array.from(doc.body.querySelectorAll(blockSelector))
    .filter(block => !block.querySelector(blockSelector));
  if (!blocks.length) return doc.body.textContent.split('\n');

  // A <pre> keeps its own line breaks; every other block is one line
  return blocks.flatMap(block => {
    block.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
    const text = block.textContent;
    return block.tagName === 'PRE' ? text.split('\n') : [text.replace(/\n+$/, '')];
  });
};

/**
 * The song as stanzas: runs of lines between blank lines and section labels.
 * Each line is { kind: 'chords' | 'words', text }.
 */
export function songToStanzas(content, transpose = 0, { visibility = 100, anchorWords = 0 } = {}) {
  const useFlats = prefersFlats(content, transpose);
  const stanzas = [];
  let current = null;

  const close = () => {
    if (current && (current.lines.length || current.label)) stanzas.push(current);
    current = null;
  };

  for (const raw of linesOf(content)) {
    const line = raw.replace(/\u00a0/g, ' ').replace(/\t/g, '    ').replace(/\s+$/, '');

    const section = line.match(SECTION);
    if (section) {
      close();
      current = { label: section[1].trim(), lines: [] };
      continue;
    }
    if (!line.trim()) {
      // A blank line straight after a label belongs to that label
      if (current?.lines.length) close();
      continue;
    }

    if (!current) current = { label: null, lines: [] };
    const hideable = !screenCountsAsChords(line);
    if (isChordLine(line)) {
      current.lines.push({ kind: 'chords', text: transposeChordText(line, transpose, useFlats), hideable: false });
    } else {
      current.lines.push({ kind: 'words', text: line, hideable });
    }
  }
  close();
  if (visibility < 100) hideWords(stanzas, visibility, anchorWords);
  return stanzas;
}

// Every chord the song uses, once each, in the order they first appear
const chordsUsed = (stanzas) => {
  const seen = new Set();
  for (const stanza of stanzas) {
    for (const line of stanza.lines) {
      if (line.kind !== 'chords') continue;
      for (const token of line.text.trim().split(/\s+/)) {
        const bare = token.replace(/^[([|{]+|[)\]|}.,;:]+$/g, '');
        if (bare && isChord(bare)) seen.add(bare);
      }
    }
  }
  return [...seen];
};

// The chords on one chord line, stripped of brackets and bar marks
const chordsOnLine = (text) => text.trim().split(/\s+/)
  .map(token => token.replace(/^[([|{]+|[)\]|}.,;:]+$/g, ''))
  .filter(bare => bare && isChord(bare));

// What kind of section a label names, or null for anything else
const KINDS = [
  ['Verse', /verse/i],
  ['Pre-chorus', /pre[\s-]*chorus/i],
  ['Chorus', /chorus|refrain/i],
  ['Bridge', /bridge/i],
];
const kindOf = (label) => {
  if (!label) return null;
  const found = KINDS.find(([, pattern]) => pattern.test(label));
  return found ? found[0] : null;
};

/**
 * The chords of each kind of section, taken from the first one of that kind
 * with chords. Lines are separated by bars; a pattern the section repeats is
 * written once with a count.
 */
const chordChart = (stanzas) => {
  const rows = [];
  for (const [kind] of KINDS) {
    const stanza = stanzas.find(s => kindOf(s.label) === kind && s.lines.some(l => l.kind === 'chords'));
    if (!stanza) continue;
    const lines = stanza.lines
      .filter(line => line.kind === 'chords')
      .map(line => chordsOnLine(line.text).join(' '))
      .filter(Boolean);
    if (!lines.length) continue;
    let period = lines.length;
    for (let p = 1; p < lines.length; p++) {
      if (lines.length % p === 0 && lines.every((line, i) => line === lines[i % p])) { period = p; break; }
    }
    const times = lines.length / period;
    rows.push({ kind, chords: lines.slice(0, period).join(' | ') + (times > 1 ? ` ×${times}` : '') });
  }
  return rows;
};

// The first two words of each verse, as written (never the hidden letters).
// A song with no section labels counts every stanza as a verse.
const verseStarts = (stanzas) => {
  const words = stanzas.filter(s => s.lines.some(l => l.kind === 'words'));
  const anyLabels = words.some(s => kindOf(s.label));
  const verses = anyLabels ? words.filter(s => kindOf(s.label) === 'Verse') : words;
  return verses.map(stanza => {
    const line = stanza.lines.find(l => l.kind === 'words');
    return (line.full ?? line.text).trim().split(/\s+/).slice(0, 2).join(' ');
  });
};

const escape = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const renderStanza = ({ label, lines }) => {
  // A chord line and the words under it are one unit and never part
  const units = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const next = lines[i + 1];
    if (line.kind === 'chords' && next?.kind === 'words') {
      units.push([line, next]);
      i++;
    } else {
      units.push([line]);
    }
  }

  const firstWords = lines.find(line => line.kind === 'words');
  const body = units.map(unit => `<div class="unit">${unit
    .map(line => `<div class="ln ${line.kind}${line === firstWords ? ' first' : ''}"><span${line.full != null ? ` data-full="${escape(line.full)}" data-hidden="${escape(line.text)}"` : ''}>${escape(line.text)}</span></div>`)
    .join('')}</div>`).join('');

  return `<section class="stanza">${label ? `<h2>${escape(label)}</h2>` : ''}${body}</section>`;
};

const STYLES = `
  :root {
    /* Everything on the card is pure black on white: a printer mixes any
       grey from its colour inks, and as they run low the grey turns red */
    --ink: #000;
    --soft: #000;
    --rule: #000;
    --paper: #fff;
    --mono: ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, "Liberation Mono", monospace;
    --serif: "Iowan Old Style", "Palatino Linotype", Palatino, Charter, Georgia, serif;
    --sans: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    background: #e7e5e0;
    color: var(--ink);
    font-family: var(--sans);
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  /* The preview's own controls, never printed */
  .bar {
    position: sticky; top: 0; z-index: 2;
    display: flex; align-items: center; gap: 12px;
    padding: 10px 16px;
    background: rgba(255,255,255,0.92);
    backdrop-filter: blur(8px);
    border-bottom: 1px solid #d6d3cc;
    font-size: 13px;
  }
  .bar .what { flex: 1; color: #52525b; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bar .what b { color: #18181b; font-weight: 600; }
  .bar button {
    font: inherit; font-weight: 600;
    padding: 7px 14px; border-radius: 8px; cursor: pointer;
    border: 1px solid #d4d4d8; background: #fff; color: #18181b;
  }
  .bar button.primary { background: #18181b; border-color: #18181b; color: #fff; }
  .bar label { display: flex; align-items: center; gap: 6px; color: #3f3f46; cursor: pointer; white-space: nowrap; }
  .tip { padding: 10px 16px 0; text-align: center; font-size: 12px; color: #71717a; }

  .stage { display: flex; flex-direction: column; align-items: center; gap: 20px; padding: 24px 16px 48px; }

  /* One A5 card */
  .card {
    width: 148mm; height: 210mm;
    padding: 11mm 11mm 9mm;
    background: var(--paper);
    box-shadow: 0 1px 2px rgba(0,0,0,0.08), 0 8px 28px rgba(0,0,0,0.12);
    display: flex; flex-direction: column;
    overflow: hidden;
    position: relative;
  }

  header { flex: none; padding-bottom: 3.2mm; margin-bottom: 4mm; border-bottom: 0.6pt solid var(--ink); }
  .top { display: flex; align-items: flex-start; gap: 4mm; }
  .titles { flex: 1; min-width: 0; }
  h1 {
    margin: 0;
    font-family: var(--serif);
    font-size: 20pt; line-height: 1.08; font-weight: 600; letter-spacing: -0.01em;
  }
  .artist {
    margin-top: 1.2mm;
    font-family: var(--serif); font-style: italic;
    font-size: 10.5pt; color: var(--soft);
  }
  .key {
    flex: none;
    margin-top: 1mm;
    padding: 1.2mm 2.4mm;
    border: 0.6pt solid var(--ink); border-radius: 1.6mm;
    color: var(--ink);
    font-size: 7.5pt; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;
    white-space: nowrap;
  }
  .facts { display: flex; flex-wrap: wrap; gap: 1.2mm 5mm; margin-top: 2.6mm; font-size: 7.5pt; color: var(--soft); }
  .facts dt { display: inline; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; margin-right: 1.6mm; }
  .facts dd { display: inline; margin: 0; font-family: var(--mono); color: var(--ink); }
  .facts dd.chordset { color: var(--ink); font-weight: 600; }
  .facts div { white-space: nowrap; }

  /* The crib: each section's chords, and how each verse starts */
  .crib { display: flex; gap: 6mm; margin-top: 2.6mm; font-size: 7.5pt; line-height: 1.35; }
  .crib > div { min-width: 0; }
  .crib .chart { flex: 1.4; }
  .crib .starts { flex: 1; }
  .crib h3 { margin: 0 0 0.6mm; font-size: 6.5pt; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; }
  .crib table { border-collapse: collapse; }
  .crib th { text-align: left; font-weight: 400; padding: 0 3mm 0 0; vertical-align: top; white-space: nowrap; }
  .crib td { font-family: var(--mono); font-weight: 700; padding: 0; }
  .crib ol { margin: 0; padding-left: 4.5mm; }
  .no-chords .crib .chart { display: none; }

  .body {
    flex: 1; min-height: 0;
    font-family: var(--mono);
    font-size: var(--size, 10pt);
    line-height: 1.22;
    column-gap: 7mm;
    column-fill: auto;
    overflow: hidden;
  }
  .card.cols-2 .body { column-count: 2; column-rule: 0.4pt dotted var(--rule); }

  .stanza { margin: 0 0 0.6em; break-inside: avoid; }
  .stanza:last-child { margin-bottom: 0; }
  /* A short rule between one verse or chorus and the next */
  .stanza:not(.score) + .stanza:not(.score)::before {
    content: ""; display: block; width: 14mm;
    margin: 0 0 0.6em; border-top: 0.5pt solid var(--ink);
  }
  .stanza h2 {
    display: flex; align-items: center; gap: 2mm;
    margin: 0 0 0.3em;
    font-family: var(--sans);
    font-size: 0.72em; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase;
    color: var(--soft);
    break-after: avoid;
  }
  .unit { break-inside: avoid; }
  .ln { white-space: pre; }
  .ln span { display: inline-block; }
  .ln.chords { color: var(--ink); font-weight: 700; line-height: 1.05; padding-top: 0.15em; }
  .ln.words { font-weight: 400; }
  .ln.words.first { font-weight: 700; }
  .facts dd.hiding { font-family: var(--sans); }
  .no-chords .ln.chords { display: none; }

  /* Notation: after the words, across the whole card even when the words
     run in two columns */
  .score { column-span: all; }
  .stanza + .score { margin-top: 1.1em; }
  .score .system { display: block; width: 100%; height: auto; }
  .drawings { position: absolute; width: 0; height: 0; overflow: hidden; }
  .no-notation .score { display: none; }
  body[data-orientation="landscape"] .card { width: 210mm; height: 148mm; }
  .no-chords .facts .chordline { display: none; }
  body:not(.all-shown) .when-hiding + .when-shown, .all-shown .when-hiding { display: none; }

  footer {
    flex: none;
    display: flex; justify-content: space-between; gap: 4mm;
    margin-top: 3mm; padding-top: 1.6mm;
    border-top: 0.4pt solid var(--rule);
    font-size: 6.5pt; color: var(--ink); letter-spacing: 0.04em;
  }
  /* The cards after the first carry the title small, not the whole header */
  header.more { display: flex; justify-content: space-between; align-items: baseline; gap: 4mm; padding-bottom: 2mm; margin-bottom: 3.5mm; border-bottom-width: 0.4pt; }
  header.more .name { font-family: var(--serif); font-size: 11pt; font-weight: 600; }
  header.more .of { font-size: 7pt; color: var(--soft); letter-spacing: 0.08em; text-transform: uppercase; }

  /* The tune on a card of its own. A back card may lie the other way to the
     page: on screen it shows its own shape; in print it fills the page and
     its contents turn a quarter, top to the left */
  .card.has-turn { padding: 0; }
  .card .turn { width: 100%; height: 100%; padding: 11mm 11mm 9mm; display: flex; flex-direction: column; }
  body .card.back.shape-portrait { width: 148mm; height: 210mm; }
  body .card.back.shape-landscape { width: 210mm; height: 148mm; }
  body .card.back.shape-landscape .turn { padding: 9mm 11mm 7mm; }

  .empty { color: var(--soft); font-family: var(--sans); font-style: italic; }

  @media print {
    body { background: none; }
    .bar, .tip { display: none; }
    .stage { display: block; padding: 0; }
    /* A hair under A5, so rounding never pushes a blank page out */
    .card { box-shadow: none; height: 209.5mm; page-break-after: always; break-after: page; }
    body[data-orientation="landscape"] .card { height: 147.5mm; }
    .card:last-child { page-break-after: auto; break-after: auto; }
    body[data-orientation="portrait"] .card.back.turned { width: 148mm; height: 209.5mm; }
    body[data-orientation="portrait"] .card.back.turned .turn {
      position: absolute; top: 0; left: 0; width: 209.5mm; height: 148mm;
      transform-origin: top left; transform: translateY(209.5mm) rotate(-90deg);
    }
    body[data-orientation="landscape"] .card.back.turned { width: 210mm; height: 147.5mm; }
    body[data-orientation="landscape"] .card.back.turned .turn {
      position: absolute; top: 0; left: 0; width: 147.5mm; height: 210mm;
      transform-origin: top left; transform: translateY(147.5mm) rotate(-90deg);
    }
  }
`;

// Runs inside the card's own page: finds the largest type that fits, and
// deals a song too long for one card out over several
const FIT_SCRIPT = `
(function () {
  var stage = document.querySelector('.stage');
  var first = stage.querySelector('.card');
  var title = first.querySelector('h1').textContent;
  // The song as written, kept aside: every layout starts again from these
  var originals = Array.prototype.slice.call(first.querySelector('.body').children)
    .map(function (node) { return node.cloneNode(true); });

  function bodyOf(card) { return card.querySelector('.body'); }

  function columnWidth(card) {
    var body = bodyOf(card);
    return card.classList.contains('cols-2')
      ? (body.clientWidth - parseFloat(getComputedStyle(body).columnGap)) / 2
      : body.clientWidth;
  }

  // Every line fits across its column
  function linesFit(card) {
    var column = columnWidth(card);
    var spans = bodyOf(card).querySelectorAll('.ln span');
    for (var i = 0; i < spans.length; i++) {
      if (spans[i].offsetParent && spans[i].offsetWidth > column + 0.5) return false;
    }
    return true;
  }

  // Nothing runs off the bottom (or, in columns, off the side)
  function heightFits(card) {
    var body = bodyOf(card);
    return body.scrollHeight <= body.clientHeight + 1 && body.scrollWidth <= body.clientWidth + 1;
  }

  function setLayout(card, columns, size) {
    card.classList.toggle('cols-2', columns === 2);
    bodyOf(card).style.setProperty('--size', size + 'pt');
  }

  // Back to one card holding the whole song
  function reset() {
    var cards = stage.querySelectorAll('.card');
    for (var i = 1; i < cards.length; i++) cards[i].remove();
    var body = bodyOf(first);
    body.innerHTML = '';
    originals.forEach(function (node) { body.appendChild(node.cloneNode(true)); });
  }

  function largestOnOne(columns, from, to) {
    for (var size = from; size >= to - 0.001; size -= 0.25) {
      setLayout(first, columns, size);
      if (heightFits(first) && linesFit(first)) return size;
    }
    return 0;
  }

  // The largest type, from a comfortable size down to the smallest worth
  // reading, at which every line still fits across. 0 when none does.
  function largestAcross(columns, smallest) {
    for (var size = 10; size >= smallest - 0.001; size -= 0.25) {
      setLayout(first, columns, size);
      if (linesFit(first)) return size;
    }
    return 0;
  }

  function newCard(columns, size, side) {
    var card = document.createElement('article');
    card.className = 'card' + (side ? ' ' + side + ' has-turn' : '');
    var inside = '<header class="more"><span class="name"></span><span class="of"></span></header>' +
      '<main class="body"></main>' + first.querySelector('footer').outerHTML;
    card.innerHTML = side ? '<div class="turn">' + inside + '</div>' : inside;
    card.querySelector('.name').textContent = title;
    stage.appendChild(card);
    setLayout(card, columns, size);
    return card;
  }

  // Deal the stanzas out over as many cards as they need. A stanza stays
  // whole where it can; one taller than a card breaks between its lines.
  function paginate(columns, size) {
    var stanzas = Array.prototype.slice.call(bodyOf(first).children);
    bodyOf(first).innerHTML = '';
    setLayout(first, columns, size);
    var card = first;

    function place(node) {
      bodyOf(card).appendChild(node);
      if (heightFits(card)) return true;
      bodyOf(card).removeChild(node);
      return false;
    }

    stanzas.forEach(function (stanza) {
      if (place(stanza)) return;
      if (bodyOf(card).children.length) {
        card = newCard(columns, size);
        if (place(stanza)) return;
      }
      var label = stanza.querySelector('h2');
      var shell = function () {
        var part = document.createElement('section');
        part.className = stanza.className;
        if (label) part.appendChild(label.cloneNode(true));
        bodyOf(card).appendChild(part);
        return part;
      };
      var part = shell();
      Array.prototype.slice.call(stanza.querySelectorAll('.unit')).forEach(function (unit) {
        part.appendChild(unit);
        if (!heightFits(card) && part.querySelectorAll('.unit').length > 1) {
          part.removeChild(unit);
          card = newCard(columns, size);
          part = shell();
          part.appendChild(unit);
        }
      });
    });

    return number();
  }

  function number() {
    var cards = stage.querySelectorAll('.card');
    for (var i = 0; i < cards.length; i++) {
      var count = cards[i].querySelector('footer .count');
      if (count) count.textContent = cards.length > 1 ? 'Card ' + (i + 1) + ' of ' + cards.length : '';
      var of = cards[i].querySelector('header.more .of');
      if (of) of.textContent = (cards[i].classList.contains('back') ? 'Tune · ' : '') + (i + 1) + ' / ' + cards.length;
    }
    return cards.length;
  }

  // The tune on cards of its own after the words, so printed on both sides
  // it lands on the back, breaking between systems where it must
  function dealTune(scores, side) {
    var card = newCard(1, 10, side);
    scores.forEach(function (score) {
      var copy = score.cloneNode(true);
      var label = copy.querySelector('h2');
      var shell = function () {
        var part = document.createElement('section');
        part.className = copy.className;
        if (label) part.appendChild(label.cloneNode(true));
        bodyOf(card).appendChild(part);
        return part;
      };
      var part = shell();
      Array.prototype.slice.call(copy.querySelectorAll('.unit')).forEach(function (unit) {
        part.appendChild(unit);
        if (!heightFits(card) && part.querySelectorAll('.unit').length > 1) {
          part.removeChild(unit);
          card = newCard(1, 10, side);
          part = shell();
          part.appendChild(unit);
        }
      });
    });
  }

  // shape is 'portrait' or 'landscape'. A landscape back takes the tune at
  // the largest size drawn that fits one card, so it fills the card.
  function addBack(shape, orientation, tab) {
    var side = 'back shape-' + shape + (shape !== orientation ? ' turned' : '');
    var drawn = function (variant) {
      return originals.filter(function (node) { return isScore(node) && node.getAttribute('data-variant') === variant; });
    };
    if (shape === 'portrait') { dealTune(drawn('portrait' + tab), side); return; }
    // Every size the tune was drawn at across a card on its side, largest first
    var sizes = {};
    originals.forEach(function (node) {
      var variant = isScore(node) && node.getAttribute('data-variant');
      if (!variant) return;
      var zoom = variant === 'landscape' + tab ? 0.52
        : (variant.indexOf('wide-') === 0 && variant.slice(-tab.length) === tab ? parseFloat(variant.slice(5)) : 0);
      if (zoom) sizes[zoom] = true;
    });
    var zooms = Object.keys(sizes).map(Number).sort(function (a, b) { return b - a; });
    var nameOf = function (zoom) { return zoom === 0.52 ? 'landscape' + tab : 'wide-' + zoom + tab; };
    for (var i = 0; i < zooms.length; i++) {
      var card = newCard(1, 10, side);
      drawn(nameOf(zooms[i])).forEach(function (node) { bodyOf(card).appendChild(node.cloneNode(true)); });
      if (heightFits(card)) return;
      card.remove();
    }
    dealTune(drawn(nameOf(zooms[zooms.length - 1] || 0.52)), side);
  }

  function isScore(node) { return node.classList && node.classList.contains('score'); }

  // One card again, holding the words without the notation
  function wordsOnly() {
    reset();
    Array.prototype.slice.call(bodyOf(first).querySelectorAll(':scope > .score'))
      .forEach(function (score) { score.remove(); });
  }

  function fit() {
    reset();
    // The words alone decide the type and the columns; the notation follows
    // them across the full width of the card, on the cards it needs
    var orientation = document.body.getAttribute('data-orientation') || 'portrait';
    var tabToggle = document.getElementById('tab-toggle');
    var variant = orientation + (tabToggle && !tabToggle.checked ? '-notab' : '-tab');
    document.getElementById('page-size').textContent = '@page { size: A5 ' + orientation + '; margin: 0; }';
    var scores = Array.prototype.slice.call(bodyOf(first).querySelectorAll(':scope > .score'));
    scores.forEach(function (score) { score.remove(); });
    scores = scores.filter(function (score) { return score.getAttribute('data-variant') === variant; });
    var mode = document.body.getAttribute('data-columns') || 'auto';
    var one = mode === '2' ? 0 : largestOnOne(1, 12, 7.5);
    var two = mode === '1' ? 0 : largestOnOne(2, 10, 6.5);
    var columns, size, cards = 1, narrowed = false;

    // Two columns only when they buy noticeably larger type
    if (one && (mode === '1' || one >= two - 0.75)) {
      columns = 1; size = one;
      setLayout(first, 1, one);
    } else if (two) {
      columns = 2; size = two;
      setLayout(first, 2, two);
    } else {
      // Not one card's worth: more cards, at type every line fits across
      // A card on its side is wide enough that two columns read best
      columns = mode === '2' || (mode === 'auto' && orientation === 'landscape') ? 2 : 1;
      size = largestAcross(columns, 7);
      if (!size && columns === 2) {
        // Lines this long would be cut by two columns: use one instead
        columns = 1;
        narrowed = true;
        size = largestAcross(1, 7);
      }
      if (!size) size = largestAcross(1, 5) || 5;
      // On its side a card holds few lines, so the words take as few cards
      // as type of 7 pt allows, at the largest size that keeps to that many
      if (orientation === 'landscape' && size > 7) {
        var fewest = paginate(columns, 7);
        for (var tried = size; tried > 7; tried -= 0.25) {
          wordsOnly();
          if (paginate(columns, tried) <= fewest) break;
        }
        size = Math.max(7, tried);
        wordsOnly();
      }
      cards = 0;
    }
    // The tune after the words, or on cards of its own for the back
    var tune = document.body.getAttribute('data-tune') || 'after';
    var hasWords = originals.some(function (node) { return !isScore(node); });
    var onBack = tune !== 'after' && scores.length && hasWords &&
      !document.body.classList.contains('no-notation');
    if (scores.length && !onBack) {
      scores.forEach(function (score) { bodyOf(first).appendChild(score); });
      cards = 0;
    }
    if (!cards) paginate(columns, size);
    if (onBack) addBack(tune === 'back-landscape' ? 'landscape' : 'portrait', orientation, variant.slice(orientation.length));
    cards = number();

    var note = document.getElementById('fit-note');
    if (note) {
      note.textContent = (cards > 1 ? cards + ' cards, ' : '') +
        (columns === 2 ? 'two columns, ' : 'one column, ') + size + ' pt' +
        (narrowed ? ' (the lines are too long for two)' : '');
    }
  }

  window.fitCard = fit;

  document.getElementById('chords-toggle').addEventListener('change', function (event) {
    document.body.classList.toggle('no-chords', !event.target.checked);
    fit();
  });
  document.getElementById('columns').addEventListener('change', function (event) {
    document.body.setAttribute('data-columns', event.target.value);
    fit();
  });
  var tunePlace = document.getElementById('tune-place');
  if (tunePlace) tunePlace.addEventListener('change', function (event) {
    document.body.setAttribute('data-tune', event.target.value);
    fit();
  });
  document.getElementById('orientation').addEventListener('change', function (event) {
    document.body.setAttribute('data-orientation', event.target.value);
    fit();
  });
  var tabToggle = document.getElementById('tab-toggle');
  if (tabToggle) tabToggle.addEventListener('change', fit);
  var notationToggle = document.getElementById('notation-toggle');
  if (notationToggle) notationToggle.addEventListener('change', function (event) {
    document.body.classList.toggle('no-notation', !event.target.checked);
    fit();
  });
  var hiding = document.getElementById('hiding-toggle');
  if (hiding) hiding.addEventListener('change', function (event) {
    var hide = event.target.checked;
    originals.forEach(function (node) {
      var spans = node.querySelectorAll('[data-full]');
      for (var i = 0; i < spans.length; i++) {
        spans[i].textContent = spans[i].getAttribute(hide ? 'data-hidden' : 'data-full');
      }
    });
    document.body.classList.toggle('all-shown', !hide);
    fit();
  });
  document.getElementById('print').addEventListener('click', function () { window.print(); });

  var start = function () { fit(); if (location.hash === '#print') setTimeout(function () { window.print(); }, 150); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(start); else window.addEventListener('load', start);
})();
`;

/** The whole card as a standalone HTML page */
export function cardHtml(song, { transpose = 0, visibility = 100, anchorWords = 0, scores = [] } = {}) {
  const shown = Math.max(0, Math.min(100, Math.round(Number(visibility) || 0)));
  const keep = Math.max(0, Math.round(Number(anchorWords) || 0));
  const stanzas = songToStanzas(song?.content, transpose, { visibility: shown, anchorWords: keep });
  const isHiding = shown < 100 && stanzas.some(stanza => stanza.lines.some(line => line.full != null && line.full !== line.text));
  const chords = chordsUsed(stanzas);
  const title = song?.title || 'Untitled';
  const hasChords = chords.length > 0;

  const chart = chordChart(stanzas);
  const starts = verseStarts(stanzas);
  const crib = (chart.length || starts.length) ? `<div class="crib">${
    chart.length ? `<div class="chart"><h3>Chords</h3><table>${chart.map(row => `<tr><th>${escape(row.kind)}</th><td>${escape(row.chords)}</td></tr>`).join('')}</table></div>` : ''
  }${
    starts.length ? `<div class="starts"><h3>Verses start</h3><ol>${starts.map(words => `<li>${escape(words)}…</li>`).join('')}</ol></div>` : ''
  }</div>` : '';

  const facts = [];
  // The chart names the chords already; the plain list is for songs without sections
  if (hasChords && !chart.length) facts.push(`<div class="chordline"><dt>Chords</dt><dd class="chordset">${chords.map(escape).join('  ')}</dd></div>`);
  // How much of the words shows, always: all of them when none are hidden,
  // or when the preview's Hide text is off
  if (stanzas.length) {
    const kept = keep ? ` · first ${keep} word${keep === 1 ? '' : 's'} kept` : '';
    const hidden = isHiding ? `<span class="when-hiding">${shown}% of letters</span>` : '';
    facts.push(`<div class="hidingline"><dt>Shown</dt><dd class="hiding">${hidden}<span class="when-shown">All letters</span>${kept}</dd></div>`);
  }
  if (song?.strummingPattern) facts.push(`<div><dt>Strum</dt><dd>${escape(song.strummingPattern)}</dd></div>`);

  const keyBadge = transpose
    ? `<div class="key" title="Shifted from the written key">${escape(formatSteps(transpose))} semitone${Math.abs(transpose) === 1 ? '' : 's'}</div>`
    : '';

  // Each score follows the words, labelled when
  // there is more than one or the song has words to tell it from
  const labelScores = scores.length > 1 || stanzas.length > 0;
  // Each system is a window onto the score's one drawing, so the card can
  // break a long score between systems as it breaks words between lines
  // A score named after the song says nothing its heading should repeat
  const label = (score) => {
    const plain = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    return plain(score.name) === plain(song?.title) || score.name === 'Score' ? 'Notation' : score.name;
  };
  // Each score comes drawn for both ways up, with and without its tab; the
  // card shows the one its controls ask for
  const notation = scores.map(score => Object.entries(score.variants).map(([variant, drawing]) =>
    `<section class="stanza score" data-variant="${variant}">${labelScores ? `<h2>${escape(label(score))}</h2>` : ''}${
      drawing.bands.map(band => `<div class="unit"><svg class="system" viewBox="0 ${band.top.toFixed(1)} ${drawing.width.toFixed(1)} ${band.height.toFixed(1)}" preserveAspectRatio="xMidYMin meet"><use href="#${drawing.id}"/></svg></div>`).join('')
    }</section>`).join('')).join('');
  const defs = new Map();
  scores.forEach(score => Object.values(score.variants).forEach(drawing => defs.set(drawing.id, drawing.defs)));
  const drawings = scores.length
    ? `<svg class="drawings" aria-hidden="true"><defs>${[...defs.values()].join('')}</defs></svg>`
    : '';
  const anyTab = scores.some(score => score.hasTab);

  const body = (stanzas.length
    ? stanzas.map(renderStanza).join('')
    : (scores.length ? '' : '<p class="empty">This song has no words yet.</p>')) + notation;


  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}${song?.artist ? ` — ${escape(song.artist)}` : ''} · A5 card</title>
<style>${STYLES}</style>
<style id="page-size">@page { size: A5 portrait; margin: 0; }</style>
</head>
<body data-columns="auto" data-orientation="portrait" data-tune="after">
  ${drawings}
  <div class="bar">
    <div class="what"><b>${escape(title)}</b> · A5 card · <span id="fit-note"></span></div>
    ${hasChords ? '<label><input type="checkbox" id="chords-toggle" checked> Chords</label>' : '<input type="checkbox" id="chords-toggle" checked hidden>'}
    ${isHiding ? `<label><input type="checkbox" id="hiding-toggle" checked> Hide text (${shown}%)</label>` : ''}
    ${scores.length ? '<label><input type="checkbox" id="notation-toggle" checked> Notation</label>' : ''}
    ${anyTab ? '<label><input type="checkbox" id="tab-toggle" checked> Tab</label>' : ''}
    ${scores.length && stanzas.length ? `<label>Tune
      <select id="tune-place">
        <option value="after">After the words</option>
        <option value="back-portrait">On the back, portrait</option>
        <option value="back-landscape">On the back, landscape</option>
      </select>
    </label>` : ''}
    <label>Card
      <select id="orientation">
        <option value="portrait">Portrait</option>
        <option value="landscape">Landscape</option>
      </select>
    </label>
    <label>Layout
      <select id="columns">
        <option value="auto">Best fit</option>
        <option value="1">One column</option>
        <option value="2">Two columns</option>
      </select>
    </label>
    <button class="primary" id="print">Print or save PDF</button>
  </div>
  <p class="tip">In the print dialog choose paper size A5 and scale 100% (or “Actual size”), with headers and footers off.${scores.length && stanzas.length ? ' With the tune on the back, print on both sides, flipping on the long edge.' : ''}</p>
  <div class="stage">
    <article class="card">
      <header>
        <div class="top">
          <div class="titles">
            <h1>${escape(title)}</h1>
            ${song?.artist ? `<div class="artist">${escape(song.artist)}</div>` : ''}
          </div>
          ${keyBadge}
        </div>
        ${facts.length ? `<dl class="facts">${facts.join('')}</dl>` : ''}
        ${crib}
      </header>
      <main class="body">${body}</main>
      <footer><span>${escape(title)}${song?.artist ? ` · ${escape(song.artist)}` : ''}</span><span class="count"></span></footer>
    </article>
  </div>
<script>${FIT_SCRIPT}</script>
</body>
</html>`;
}

const fileSafe = (value) => String(value || 'song').replace(/[\\/:*?"<>|]+/g, '').trim() || 'song';

const WAITING = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Preparing the card…</title></head>
<body style="font:15px -apple-system,BlinkMacSystemFont,sans-serif;color:#52525b;display:grid;place-items:center;height:90vh;margin:0;background:#e7e5e0">
Preparing the card…</body></html>`;

/**
 * Open the song's A5 card in a new tab, ready to print or save as a PDF.
 * Must be called from a click, or the browser may block the new tab, so the
 * tab opens at once and the card follows once its notation is drawn. If the
 * tab is blocked the card is downloaded as an HTML file instead.
 */
export async function exportCard(song, options = {}) {
  const tab = window.open('', '_blank');
  if (tab) {
    tab.document.write(WAITING);
    tab.document.close();
  }

  const scores = song?.scores?.length ? await scoresToSvg(song.scores, { transpose: options.scoreTranspose || 0 }) : [];
  const html = cardHtml(song, { ...options, scores });
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));

  if (tab && !tab.closed) {
    tab.location.replace(url);
  } else {
    const link = document.createElement('a');
    link.href = url;
    link.download = `${fileSafe(song?.title)} (A5 card).html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
  // The tab has its own copy once it has loaded
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
