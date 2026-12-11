// Drawing a song's MusicXML scores as SVG, ready to sit on a printed card.
//
// OpenSheetMusicDisplay lays the score out in a hidden box in proportion to
// the card's text width, so the systems break where they will on paper. The
// drawing is then shown a system at a time, scaled to the card's column.

// A5 less the card's margins, in CSS pixels: 126mm
const CARD_TEXT_WIDTH = 476;

// OSMD measures its layout in units of 10 pixels at zoom 1
const UNIT_PX = 10;

import { scoreXml, transposeMusicXml } from './transposeXml';

let drawingCount = 0;

/**
 * Where each system (one line of music) lies down the drawing, as bands that
 * meet edge to edge, so cutting along them never slices through a staff.
 */
const systemBands = (osmd, height) => {
  const systems = osmd.GraphicSheet.MusicPages.flatMap(page => page.MusicSystems);
  const spans = systems.map(system => {
    const box = system.PositionAndShape;
    const y = box.AbsolutePosition.y;
    return { top: (y + box.BorderMarginTop) * UNIT_PX, bottom: (y + box.BorderMarginBottom) * UNIT_PX };
  }).filter(span => span.bottom > span.top);
  if (!spans.length) return [{ top: 0, height }];

  const cuts = [0];
  for (let i = 1; i < spans.length; i++) cuts.push(Math.max(cuts[i - 1], (spans[i - 1].bottom + spans[i].top) / 2));
  cuts.push(height);
  return spans.map((_, i) => ({ top: cuts[i], height: Math.max(1, cuts[i + 1] - cuts[i]) }));
};

/**
 * One score drawn once, plus the bands its systems occupy, or null if it
 * cannot be read: { id, width, defs, bands: [{ top, height }] }. The card shows
 * each band as its own window onto the one drawing, so a long score can run
 * over several cards, breaking only between systems.
 */
export async function scoreToSvg(score, { width = CARD_TEXT_WIDTH, zoom = 0.52, transpose = 0 } = {}) {
  const { OpenSheetMusicDisplay } = await import('opensheetmusicdisplay');

  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${Math.round(width / zoom)}px;visibility:hidden;`;
  document.body.appendChild(host);

  let objectUrl = null;
  try {
    const osmd = new OpenSheetMusicDisplay(host, {
      autoResize: false,
      backend: 'svg',
      drawTitle: false,
      drawSubtitle: false,
      drawComposer: false,
      drawLyricist: false,
      drawCredits: false,
      drawPartNames: false,
      drawPartAbbreviations: false,
      drawMeasureNumbers: false,
      drawingParameters: 'compacttight',
      pageFormat: 'Endless'
    });
    if (score.url && !transpose) {
      await osmd.load(score.url);
    } else {
      const xml = transposeMusicXml(await scoreXml(score), transpose);
      objectUrl = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
      await osmd.load(objectUrl);
    }
    osmd.zoom = 1;
    osmd.render();

    const svg = host.querySelector('svg');
    if (!svg) return null;
    const drawnWidth = parseFloat(svg.getAttribute('width')) || host.clientWidth;
    const drawnHeight = parseFloat(svg.getAttribute('height')) || svg.getBBox().height;
    const id = `score-${++drawingCount}`;
    return {
      id,
      width: drawnWidth,
      defs: `<g id="${id}">${svg.innerHTML}</g>`,
      bands: systemBands(osmd, drawnHeight)
    };
  } catch (error) {
    console.warn(`[scoreSvg] Could not draw "${score.name}":`, error);
    return null;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    host.remove();
  }
}

/** Every score that can be drawn, as { name, id, width, defs, bands } */
export async function scoresToSvg(scores = [], { transpose = 0 } = {}) {
  const drawn = [];
  for (const score of scores) {
    const drawing = await scoreToSvg(score, { transpose });
    if (drawing) drawn.push({ name: score.name, ...drawing });
  }
  return drawn;
}
