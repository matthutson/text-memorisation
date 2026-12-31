// Printing a song as an A5 card.
//
// A card is something to keep on a music stand or in a gig bag, so it aims to
// hold the whole song on one side of A5. The words and chords are set in a
// monospaced face, because a chord sits over the syllable it is played on and
// only fixed-width letters keep it there. The type then shrinks, or the song
// splits into two columns, until everything fits; a song too long for one card
// is laid out over as many cards as it needs, each a whole A5 card.
//
// The card opens as a page of its own with a Print button, so the same page
// serves for printing on card and for saving a PDF.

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

// The first three words of every verse, as { name: 'V1', words }. Verses are
// the stanzas labelled as such; a song with none labelled counts every
// unlabelled stanza as a verse. Hidden letters are read in full.
const verseOpeners = (stanzas) => {
  const labelled = stanzas.some(stanza => /verse/i.test(stanza.label || ''));
  const verses = stanzas.filter(stanza => labelled ? /verse/i.test(stanza.label || '') : !stanza.label);
  return verses.map((stanza, index) => {
    const line = stanza.lines.find(l => l.kind === 'words');
    const words = String(line?.full ?? line?.text ?? '').trim().split(/\s+/).slice(0, 3).join(' ')
      .replace(/[,.;:!?]+$/, '');
    const number = (stanza.label || '').match(/\d+/)?.[0] || String(index + 1);
    return { name: `V${number}`, words };
  }).filter(opener => opener.words);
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

  const body = units.map(unit => `<div class="unit">${unit
    .map(line => `<div class="ln ${line.kind}"><span${line.full != null ? ` data-full="${escape(line.full)}" data-hidden="${escape(line.text)}"` : ''}>${escape(line.text)}</span></div>`)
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
  .facts .verses { flex-basis: 100%; white-space: normal; display: flex; flex-wrap: wrap; gap: 0.8mm 4mm; color: var(--ink); }
  .facts .opener { white-space: nowrap; }
  .facts .opener b { font-weight: 700; margin-right: 0.8mm; }
  .facts .opener b::after { content: ":"; }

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

  .stanza { margin: 0 0 0.85em; break-inside: avoid; }
  .stanza:last-child { margin-bottom: 0; }
  .stanza h2 {
    display: flex; align-items: center; gap: 2mm;
    margin: 0 0 0.3em;
    font-family: var(--sans);
    font-size: 0.72em; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase;
    color: var(--soft);
    break-after: avoid;
  }
  .stanza h2::after { content: ""; flex: 1; height: 0; border-top: 0.4pt dotted var(--rule); }
  .unit { break-inside: avoid; }
  .ln { white-space: pre; }
  .ln span { display: inline-block; }
  .ln.chords { color: var(--ink); font-weight: 700; line-height: 1.05; padding-top: 0.15em; }
  .ln.words { font-weight: 450; }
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

  .empty { color: var(--soft); font-family: var(--sans); font-style: italic; }

  /* With room, Print stays at the far end */
  .bar button.primary { order: 1; }
  .touch { display: none; }
  @media (pointer: coarse) { .touch { display: inline; } }

  /* On a phone the card is shown whole, however small, and the controls wrap */
  @media screen {
    body { overflow-x: hidden; }
    .stage.is-shrunk { width: calc(100% / var(--shrink)); transform: scale(var(--shrink)); transform-origin: 0 0; }
  }
  @media screen and (max-width: 760px) {
    .bar { flex-wrap: wrap; gap: 8px 16px; font-size: 16px; }
    .bar .what { order: 1; flex: 1 0 100%; font-size: 13px; }
    .bar label { order: 2; min-height: 44px; }
    .bar select { height: 44px; font-size: 16px; }
    .bar button { min-height: 44px; padding: 0 18px; }
    .bar button.primary { order: 0; flex: 1; }
    .tip { font-size: 13px; line-height: 20px; }
  }

  @media print {
    body { background: none; }
    .bar, .tip { display: none; }
    .stage { display: block; padding: 0; margin: 0 !important; }
    /* A hair under A5, so rounding never pushes a blank page out */
    .card { box-shadow: none; height: 209.5mm; page-break-after: always; break-after: page; }
    body[data-orientation="landscape"] .card { height: 147.5mm; }
    .card:last-child { page-break-after: auto; break-after: auto; }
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

  function newCard(columns, size) {
    var card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = '<header class="more"><span class="name"></span><span class="of"></span></header>' +
      '<main class="body"></main>' + first.querySelector('footer').outerHTML;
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

    var cards = stage.querySelectorAll('.card');
    for (var i = 0; i < cards.length; i++) {
      var count = cards[i].querySelector('footer .count');
      if (count) count.textContent = cards.length > 1 ? 'Card ' + (i + 1) + ' of ' + cards.length : '';
      var of = cards[i].querySelector('header.more .of');
      if (of) of.textContent = (i + 1) + ' / ' + cards.length;
    }
    return cards.length;
  }

  // One card again, holding the words without the notation
  function wordsOnly() {
    reset();
    Array.prototype.slice.call(bodyOf(first).querySelectorAll(':scope > .score'))
      .forEach(function (score) { score.remove(); });
  }

  // Shrunk for the screen only, after the card is laid out at its real size
  function showWhole() {
    var room = document.documentElement.clientWidth;
    var shrink = Math.min(1, room / (first.offsetWidth + 32));
    stage.style.setProperty('--shrink', shrink);
    stage.classList.toggle('is-shrunk', shrink < 1);
    stage.style.marginBottom = shrink < 1 ? -stage.offsetHeight * (1 - shrink) + 'px' : '';
  }
  window.addEventListener('resize', showWhole);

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
    if (scores.length) {
      scores.forEach(function (score) { bodyOf(first).appendChild(score); });
      cards = 0;
    }
    if (!cards) cards = paginate(columns, size);
    else {
      var count = first.querySelector('footer .count');
      if (count) count.textContent = '';
    }

    var note = document.getElementById('fit-note');
    if (note) {
      note.textContent = (cards > 1 ? cards + ' cards, ' : '') +
        (columns === 2 ? 'two columns, ' : 'one column, ') + size + ' pt' +
        (narrowed ? ' (the lines are too long for two)' : '');
    }
    showWhole();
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
  document.getElementById('back').addEventListener('click', function () { if (history.length > 1) history.back(); else window.close(); });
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

  const facts = [];
  if (hasChords) facts.push(`<div class="chordline"><dt>Chords</dt><dd class="chordset">${chords.map(escape).join('  ')}</dd></div>`);
  // How each verse starts, as a prompt however much of the words is hidden
  const openers = verseOpeners(stanzas);
  if (openers.length) {
    facts.push(`<div class="verses">${openers.map(({ name, words }) =>
      `<span class="opener"><b>${escape(name)}</b> ${escape(words)}</span>`).join('')}</div>`);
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
<body data-columns="auto" data-orientation="portrait">
  ${drawings}
  <div class="bar">
    <button id="back">Back</button>
    <button class="primary" id="print">Print or save PDF</button>
    <div class="what"><b>${escape(title)}</b> · A5 card · <span id="fit-note"></span></div>
    ${hasChords ? '<label><input type="checkbox" id="chords-toggle" checked> Chords</label>' : '<input type="checkbox" id="chords-toggle" checked hidden>'}
    ${isHiding ? `<label><input type="checkbox" id="hiding-toggle" checked> Hide text (${shown}%)</label>` : ''}
    ${scores.length ? '<label><input type="checkbox" id="notation-toggle" checked> Notation</label>' : ''}
    ${anyTab ? '<label><input type="checkbox" id="tab-toggle" checked> Tab</label>' : ''}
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
  </div>
  <p class="tip">In the print dialog choose paper size A5 and scale 100% (or “Actual size”), with headers and footers off.<span class="touch"> If the button opens nothing, press Share in your browser and choose Print.</span></p>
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
      </header>
      <main class="body">${body}</main>
      <footer><span>${escape(title)}${song?.artist ? ` · ${escape(song.artist)}` : ''}</span><span class="count"></span></footer>
    </article>
  </div>
<script>${FIT_SCRIPT}</script>
</body>
</html>`;
}

const KEPT = 'card'; // what is to be printed, for the card's page to find

/**
 * Open the song's A5 card, ready to print or save as a PDF. It has a page of
 * its own, at /card. On a phone that is in this same tab: phones block new tabs,
 * and pause the one left behind while it is still drawing the notation.
 */
export function exportCard(song, options = {}) {
  const { title, artist, content, strummingPattern, scores } = song || {};
  localStorage.setItem(KEPT, JSON.stringify({ song: { title, artist, content, strummingPattern, scores }, options }));
  const isPhone = window.matchMedia('(pointer: coarse)').matches;
  if (isPhone || !window.open('/card', '_blank')) window.location.assign('/card');
}

const say = (text) => {
  document.title = text;
  document.body.innerHTML = '<p style="margin:0;padding:40vh 24px 0;text-align:center;font:16px/24px -apple-system,BlinkMacSystemFont,sans-serif;color:#52525b"></p>';
  document.body.firstChild.textContent = text;
};

/** What /card does: draws the card that was asked for, in place of this page */
export async function showCard() {
  say('Preparing the card…');
  try {
    const { song, options } = JSON.parse(localStorage.getItem(KEPT));
    const scores = song.scores?.length ? await scoresToSvg(song.scores, { transpose: options.scoreTranspose || 0 }) : [];
    const html = cardHtml(song, { ...options, scores });
    document.open();
    document.write(html);
    document.close();
  } catch (error) {
    console.error('[printCard] Could not make the card:', error);
    say('The card couldn’t be made. Go back, and try it again from the song.');
  }
}
