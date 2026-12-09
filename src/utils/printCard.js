// Printing a song as an A5 card.
//
// A card is something to keep on a music stand or in a gig bag, so it aims to
// hold the whole song on one side of A5. The words and chords are set in a
// monospaced face, because a chord sits over the syllable it is played on and
// only fixed-width letters keep it there. The type then shrinks, or the song
// splits into two columns, until everything fits; a song too long for one card
// flows on to a second.
//
// The card opens in its own tab as a preview with a Print button, so the same
// page serves for printing on card and for saving a PDF.

import { isChord, prefersFlats, transposeChordText, formatSteps } from './chords';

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
  const useFlats = prefersFlats(content);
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
  @page { size: A5 portrait; margin: 0; }
  :root {
    --ink: #17171a;
    --soft: #6b6b73;
    --rule: #d4d4d8;
    --accent: #1d4ed8;
    --paper: #fffdf8;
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
  /* Too long for one card: the song runs on, with the page margins doing the work */
  .card.flows { height: auto; min-height: 210mm; overflow: visible; }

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
    border: 0.6pt solid var(--accent); border-radius: 1.6mm;
    color: var(--accent);
    font-size: 7.5pt; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;
    white-space: nowrap;
  }
  .facts { display: flex; flex-wrap: wrap; gap: 1.2mm 5mm; margin-top: 2.6mm; font-size: 7.5pt; color: var(--soft); }
  .facts dt { display: inline; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; margin-right: 1.6mm; }
  .facts dd { display: inline; margin: 0; font-family: var(--mono); color: var(--ink); }
  .facts dd.chordset { color: var(--accent); font-weight: 600; }
  .facts div { white-space: nowrap; }

  .body {
    flex: 1; min-height: 0;
    font-family: var(--mono);
    font-size: var(--size, 10pt);
    line-height: 1.22;
    column-gap: 7mm;
    column-fill: auto;
    overflow: hidden;
  }
  .card.cols-2 .body { column-count: 2; column-rule: 0.4pt solid var(--rule); }
  .card.flows .body { overflow: visible; column-fill: balance; }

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
  .stanza h2::after { content: ""; flex: 1; height: 0; border-top: 0.4pt solid var(--rule); }
  .unit { break-inside: avoid; }
  .ln { white-space: pre; }
  .ln span { display: inline-block; }
  .ln.chords { color: var(--accent); font-weight: 700; line-height: 1.05; padding-top: 0.15em; }
  .ln.words { font-weight: 450; }
  .facts dd.hiding { font-family: var(--sans); }
  .no-chords .ln.chords { display: none; }
  .no-chords .facts .chordline { display: none; }
  .all-shown .facts .hidingline { display: none; }

  footer {
    flex: none;
    display: flex; justify-content: space-between; gap: 4mm;
    margin-top: 3mm; padding-top: 1.6mm;
    border-top: 0.4pt solid var(--rule);
    font-size: 6.5pt; color: #a1a1aa; letter-spacing: 0.04em;
  }
  .card.flows footer { display: none; }

  .empty { color: var(--soft); font-family: var(--sans); font-style: italic; }

  @media print {
    body { background: none; }
    .bar, .tip { display: none; }
    .stage { display: block; padding: 0; }
    .card { box-shadow: none; page-break-after: always; break-after: page; }
    .card:last-child { page-break-after: auto; break-after: auto; }
  }
`;

// Runs inside the card's own page: finds the largest type that fits
const FIT_SCRIPT = `
(function () {
  var card = document.querySelector('.card');
  var body = card.querySelector('.body');
  var flowRule = document.getElementById('flow-page');

  function fits() {
    if (body.scrollHeight > body.clientHeight + 1) return false;
    if (body.scrollWidth > body.clientWidth + 1) return false;
    var column = card.classList.contains('cols-2')
      ? (body.clientWidth - parseFloat(getComputedStyle(body).columnGap)) / 2
      : body.clientWidth;
    var spans = body.querySelectorAll('.ln span');
    for (var i = 0; i < spans.length; i++) {
      if (spans[i].offsetParent && spans[i].offsetWidth > column + 0.5) return false;
    }
    return true;
  }

  function largest(columns, from, to) {
    card.classList.toggle('cols-2', columns === 2);
    for (var size = from; size >= to - 0.001; size -= 0.25) {
      body.style.setProperty('--size', size + 'pt');
      if (fits()) return size;
    }
    return 0;
  }

  function fit() {
    card.classList.remove('flows');
    body.style.columnFill = '';
    flowRule.media = 'not all';
    var mode = document.body.getAttribute('data-columns') || 'auto';
    var one = mode === '2' ? 0 : largest(1, 12, 7.5);
    var two = mode === '1' ? 0 : largest(2, 10, 6.5);
    // Two columns only when they buy noticeably larger type
    if (one && (one >= two - 0.75 || mode === '1')) {
      largest(1, one, one);
    } else if (two) {
      largest(2, two, two);
      // Measured filling the first column; shown with the columns evened out
      body.style.columnFill = 'balance';
    } else {
      // Nothing fits one card: run on to more, at a size that reads easily
      card.classList.toggle('cols-2', mode === '2');
      body.style.setProperty('--size', '9.5pt');
      card.classList.add('flows');
      flowRule.media = 'print';
    }
    var note = document.getElementById('fit-note');
    if (note) {
      var size = parseFloat(body.style.getPropertyValue('--size'));
      note.textContent = card.classList.contains('flows')
        ? 'Runs over more than one card'
        : (card.classList.contains('cols-2') ? 'Two columns, ' : 'One column, ') + size + ' pt';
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
  var hiding = document.getElementById('hiding-toggle');
  if (hiding) hiding.addEventListener('change', function (event) {
    var hide = event.target.checked;
    var spans = document.querySelectorAll('[data-full]');
    for (var i = 0; i < spans.length; i++) {
      spans[i].textContent = spans[i].getAttribute(hide ? 'data-hidden' : 'data-full');
    }
    document.body.classList.toggle('all-shown', !hide);
    fit();
  });
  document.getElementById('print').addEventListener('click', function () { window.print(); });

  var start = function () { fit(); if (location.hash === '#print') setTimeout(function () { window.print(); }, 150); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(start); else window.addEventListener('load', start);
})();
`;

/** The whole card as a standalone HTML page */
export function cardHtml(song, { transpose = 0, visibility = 100, anchorWords = 0 } = {}) {
  const shown = Math.max(0, Math.min(100, Math.round(Number(visibility) || 0)));
  const keep = Math.max(0, Math.round(Number(anchorWords) || 0));
  const stanzas = songToStanzas(song?.content, transpose, { visibility: shown, anchorWords: keep });
  const isHiding = shown < 100 && stanzas.some(stanza => stanza.lines.some(line => line.full != null && line.full !== line.text));
  const chords = chordsUsed(stanzas);
  const title = song?.title || 'Untitled';
  const hasChords = chords.length > 0;

  const facts = [];
  if (hasChords) facts.push(`<div class="chordline"><dt>Chords</dt><dd class="chordset">${chords.map(escape).join('  ')}</dd></div>`);
  if (isHiding) {
    const kept = keep ? ` · first ${keep} word${keep === 1 ? '' : 's'} kept` : '';
    facts.push(`<div class="hidingline"><dt>Shown</dt><dd class="hiding">${shown}% of letters${kept}</dd></div>`);
  }
  if (song?.strummingPattern) facts.push(`<div><dt>Strum</dt><dd>${escape(song.strummingPattern)}</dd></div>`);

  const keyBadge = transpose
    ? `<div class="key" title="Shifted from the written key">${escape(formatSteps(transpose))} semitone${Math.abs(transpose) === 1 ? '' : 's'}</div>`
    : '';

  const body = stanzas.length
    ? stanzas.map(renderStanza).join('')
    : '<p class="empty">This song has no words yet.</p>';

  const printed = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}${song?.artist ? ` — ${escape(song.artist)}` : ''} · A5 card</title>
<style>${STYLES}</style>
<style id="flow-page" media="not all">@page { size: A5 portrait; margin: 11mm 11mm 10mm; } .card.flows { padding: 0; min-height: 0; }</style>
</head>
<body data-columns="auto">
  <div class="bar">
    <div class="what"><b>${escape(title)}</b> · A5 card · <span id="fit-note"></span></div>
    ${hasChords ? '<label><input type="checkbox" id="chords-toggle" checked> Chords</label>' : '<input type="checkbox" id="chords-toggle" checked hidden>'}
    ${isHiding ? `<label><input type="checkbox" id="hiding-toggle" checked> Hide text (${shown}%)</label>` : ''}
    <label>Layout
      <select id="columns">
        <option value="auto">Best fit</option>
        <option value="1">One column</option>
        <option value="2">Two columns</option>
      </select>
    </label>
    <button class="primary" id="print">Print or save PDF</button>
  </div>
  <p class="tip">In the print dialog choose paper size A5 and scale 100% (or “Actual size”), with headers and footers off.</p>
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
      <footer><span>${escape(title)}${song?.artist ? ` · ${escape(song.artist)}` : ''}</span><span>${escape(printed)}</span></footer>
    </article>
  </div>
<script>${FIT_SCRIPT}</script>
</body>
</html>`;
}

const fileSafe = (value) => String(value || 'song').replace(/[\\/:*?"<>|]+/g, '').trim() || 'song';

/**
 * Open the song's A5 card in a new tab, ready to print or save as a PDF.
 * Must be called from a click, or the browser may block the new tab; if it
 * does, the card is downloaded as an HTML file instead.
 */
export function exportCard(song, options = {}) {
  const html = cardHtml(song, options);
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);

  const opened = window.open(url, '_blank');
  if (!opened) {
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
