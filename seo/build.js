// Runs after the app is built. Makes the copy of the app that private addresses
// are given, robots.txt, and, once the site is open, a page for every tune.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { collectionOf, placesOf } from '../src/data/places.js';
import { readKey } from '../src/data/facets.js';
import { wordFor } from '../src/data/words.js';
import { headTags, IS_OPEN, NAME, SITE } from './site.js';

// PREVIEW_TUNE_PAGES=1 makes the pages on this computer, to look at
const isOpen = IS_OPEN || (process.env.PREVIEW_TUNE_PAGES === '1' && !process.env.VERCEL);

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const save = (path, text) => {
  const full = DIST + path;
  mkdirSync(full.slice(0, full.lastIndexOf('/')), { recursive: true });
  writeFileSync(full, text);
};
const esc = (text) => String(text).replace(/[&<>"]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]);
const html = ({ tag, attrs, children }) => {
  const start = `<${tag}${Object.entries(attrs).map(([name, value]) => ` ${name}="${esc(value)}"`).join('')}>`;
  return tag === 'script' ? `${start}${children}</script>` : start;
};

const app = readFileSync(`${DIST}index.html`, 'utf8');
const robots = /<meta name="robots" content="[^"]*">/;
if (!robots.test(app)) throw new Error('The built page has no robots tag to change');

// Songs, sessions and sets are only for whoever is signed in
save('app.html', app.replace(robots, '<meta name="robots" content="noindex">').replace(/\s*<link rel="canonical"[^>]*>/, ''));
save('robots.txt', `User-agent: *\nAllow: /\n${isOpen ? `\nSitemap: ${SITE}/sitemap.xml\n` : ''}`);

if (isOpen) {
  const tunes = JSON.parse(readFileSync(new URL('./tunes.json', import.meta.url), 'utf8'));
  // Names as somebody would search for them, and the glossary's word for each
  const KINDS = {
    Reels: ['reel', 'reels', 'Reels'], 'Reels and breakdowns': ['reel', 'reels', 'Reels'], Jigs: ['jig', 'jigs', 'Jigs'], 'Double jigs': ['jig', 'jigs', 'Jigs'],
    'Slip jigs': ['slip jig', 'slip-jigs', 'Slip jigs'], Hornpipes: ['hornpipe', 'hornpipes', 'Hornpipes'], Clogs: ['clog', 'hornpipes', 'Hornpipes'],
    Strathspeys: ['strathspey', 'strathspeys', 'Strathspeys'], Flings: ['fling', 'strathspeys', 'Strathspeys'], Polkas: ['polka', 'polkas', 'Polkas'],
    Waltzes: ['waltz', 'waltzes', 'Waltzes'], Marches: ['march', 'marches', 'Marches'], 'Airs and songs': ['air', 'airs', 'Airs'],
    "O'Carolan": ['tune by Turlough O’Carolan', 'ocarolan', 'O’Carolan']
  };
  const HEADINGS = { ocarolan: 'O’Carolan’s tunes', 'other-tunes': 'Other tunes and dances' };
  const PEOPLE = { Ireland: 'Irish', Scotland: 'Scottish', England: 'English', America: 'American' };
  const kindOf = (tune) => KINDS[tune.kind] || ['tune', 'other-tunes', null];
  const headingOf = (slug) => HEADINGS[slug] || slug[0].toUpperCase() + slug.slice(1).replace('-', ' ');
  const pathOf = (tune) => `/song/${tune.id}`;
  const keyName = (tune) => {
    const key = readKey(tune.key);
    return key ? `${key.tonic} ${key.mode.toLowerCase()}` : '';
  };
  const a = (word) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

  const page = ({ path, title, description, data, body, type }) => {
    const full = `${title} | ${NAME}`;
    // The app's own page with this one's head, and something in it to read
    const text = app
      .replace(/<title>[^<]*<\/title>/, `<title>${esc(full)}</title>`)
      .replace(/\s*<meta (?:name|property)="(?:description|robots|og:[^"]*|twitter:[^"]*)"[^>]*>/g, '')
      .replace(/\s*<link rel="canonical"[^>]*>/g, '')
      .replace(/\s*<script type="application\/ld\+json">.*?<\/script>/gs, '')
      .replace('</head>', () => `${headTags({ title: full, description, path, type, isIndexed: true, data }).map(html).join('\n    ')}\n    <link rel="stylesheet" href="/public-page.css">\n  </head>`)
      .replace('<div id="root"></div>', () => `<div id="root"><div id="public-page">
      <header><a href="/tunes">${NAME}</a><button type="button" data-open-app>Sign in</button></header>
      <main>${body}</main>
    </div></div>`);
    if (!text.includes('id="public-page"')) throw new Error('The built page has changed shape');
    save(`${path.slice(1)}/index.html`, text);
  };
  const crumbs = (...steps) => ({ '@type': 'BreadcrumbList', itemListElement: steps.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + path })) });
  const links = (list, label) => `<ul>${list.map(tune => `<li><a href="${pathOf(tune)}">${esc(tune.title)}</a>${label ? ` <span>${esc(label(tune))}</span>` : ''}</li>`).join('')}</ul>`;

  const sortInto = (list, nameOf) => {
    const groups = new Map();
    list.forEach(item => groups.set(nameOf(item), [...(groups.get(nameOf(item)) || []), item]));
    return groups;
  };
  // The same name turns up in more than one collection
  const nameKey = (tune) => tune.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const namesakes = sortInto(tunes, nameKey);
  const shelves = sortInto(tunes, tune => kindOf(tune)[1]);
  const shortSource = (tune) => tune.by.split(' · ')[0].replace(/ \(\d{4}\)$/, '');

  tunes.forEach((tune) => {
    const [kind, slug, word] = kindOf(tune);
    const people = placesOf(tune).map(place => PEOPLE[place]).filter(Boolean).join(' and ');
    const key = keyName(tune);
    const from = collectionOf(tune);
    const others = namesakes.get(nameKey(tune)).filter(item => item !== tune);
    // A few collections use one name for several tunes: "A Minuet", say
    const twins = [tune, ...others].filter(item => shortSource(item) === shortSource(tune)).sort((x, y) => x.id.localeCompare(y.id));
    const nth = twins.length > 1 ? ` (${twins.indexOf(tune) + 1} of ${twins.length})` : '';
    const what = `${people ? `${people} ` : ''}${kind}${key ? ` in ${key}` : ''}`;
    const sorted = shelves.get(slug);
    const at = sorted.indexOf(tune);
    const near = [...new Set([-3, -2, -1, 1, 2, 3].map(by => sorted[(at + by + sorted.length) % sorted.length]))].filter(item => item !== tune);
    const facts = [
      ['Kind', `<a href="/tunes/${slug}">${esc(kind[0].toUpperCase() + kind.slice(1))}</a>`],
      key && ['Key', esc(key)],
      tune.time && ['Time', esc(tune.time)],
      ['Length', `${tune.bars} bars, before repeats`],
      ['It starts', esc(tune.starts)],
      ['From', esc(tune.by)]
    ].filter(Boolean);
    page({
      path: pathOf(tune),
      type: 'article',
      title: `${tune.title}: ${what}${others.length ? `, ${shortSource(tune)}${nth}` : ''}`,
      description: `${tune.title}, ${a(what)} ${what}. It starts ${tune.starts.split(' ').slice(0, 6).join(' ')}. ${from.printed}`,
      data: [
        {
          '@type': 'MusicComposition', name: tune.title, url: SITE + pathOf(tune), genre: [`${people} traditional music`.trim(), kind],
          ...(key && { musicalKey: key }),
          isBasedOn: { '@type': 'CreativeWork', name: from.source.title, url: from.source.url }
        },
        crumbs(['Tunes', '/tunes'], [headingOf(slug), `/tunes/${slug}`], [tune.title, pathOf(tune)])
      ],
      body: `
        <h1>${esc(tune.title)}</h1>
        <p class="lead">${esc(`${a(what)[0].toUpperCase()}${a(what).slice(1)} ${what}.`)}</p>
        <dl>${facts.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>
        <h2>Where it’s from</h2>
        <p>${esc(from.printed)} <a href="${esc(from.source.url)}">${esc(from.source.title)}</a></p>
        ${word && wordFor(word) ? `<h2>What ${a(kind)} ${esc(kind.startsWith('tune') ? 'O’Carolan tune' : kind)} is</h2><p>${esc(wordFor(word).says)} ${esc(wordFor(word).more || '')}</p>` : ''}
        ${others.length ? `<h2>Others with this name</h2>${links(others, shortSource)}` : ''}
        <h2>More ${esc(headingOf(slug).replace(/^[A-Z](?=[a-z])/, letter => letter.toLowerCase()))}</h2>${links(near)}`
    });
  });

  const list = [...shelves].sort((x, y) => y[1].length - x[1].length);
  list.forEach(([slug, group]) => {
    const heading = headingOf(slug);
    const sorted = [...group].sort((x, y) => x.title.localeCompare(y.title));
    page({
      path: `/tunes/${slug}`,
      title: `${heading}: ${group.length.toLocaleString('en-GB')} traditional tunes`,
      description: `${group.length.toLocaleString('en-GB')} traditional tunes from old Irish, Scottish, English and American collections: ${heading.toLowerCase()}, each with its key and where it was printed.`,
      data: [{ '@type': 'CollectionPage', name: heading, url: `${SITE}/tunes/${slug}` }, crumbs(['Tunes', '/tunes'], [heading, `/tunes/${slug}`])],
      body: `<h1>${esc(heading)}</h1>${links(sorted, tune => [keyName(tune), shortSource(tune)].filter(Boolean).join(', '))}`
    });
  });
  page({
    path: '/tunes',
    title: 'Traditional tunes by kind',
    description: `${tunes.length.toLocaleString('en-GB')} traditional reels, jigs, hornpipes, strathspeys and airs from old Irish, Scottish, English and American collections.`,
    data: [{ '@type': 'CollectionPage', name: 'Traditional tunes', url: `${SITE}/tunes` }],
    body: `<h1>Traditional tunes</h1><ul>${list.map(([slug, group]) => `<li><a href="/tunes/${slug}">${esc(headingOf(slug))}</a> <span>${group.length.toLocaleString('en-GB')}</span></li>`).join('')}</ul>`
  });

  const paths = ['/', '/tunes', ...list.map(([slug]) => `/tunes/${slug}`), ...tunes.map(pathOf)];
  save('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map(path => `<url><loc>${esc(SITE + path)}</loc></url>`).join('\n')}\n</urlset>\n`);
  console.log(`Made ${paths.length - 1} open pages and a sitemap`);
}
