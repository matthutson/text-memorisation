// What search engines and link previews are told about the site.

// The one switch. While it's off, search engines are asked to leave the whole
// site alone and no tune pages are made. Turning it on publishes a page, open to
// anyone, for every tune in tunes.json. Songs added by hand are never among them.
export const IS_OPEN = false;

export const SITE = 'https://text-memorisation.vercel.app';
export const NAME = 'THE FOLK';
export const TITLE = 'THE FOLK: folk songs and tunes to learn, play and share';
export const DESCRIPTION = 'Irish, Scottish, English and old-time American tunes with sheet music you can hear, slow down and learn by ear, and where each one came from.';
const IMAGE = { url: `${SITE}/social.png`, width: '1200', height: '630', alt: 'THE FOLK' };

const meta = (name, content) => ({ tag: 'meta', attrs: { [name.startsWith('og:') ? 'property' : 'name']: name, content } });

/** Everything that goes in a page's head apart from its title */
export const headTags = ({ title = TITLE, description = DESCRIPTION, path = '/', type = 'website', isIndexed = IS_OPEN, data = [] } = {}) => [
  meta('description', description),
  meta('robots', isIndexed ? 'index, follow, max-image-preview:large' : 'noindex'),
  ...(isIndexed ? [{ tag: 'link', attrs: { rel: 'canonical', href: SITE + path } }] : []),
  meta('og:site_name', NAME),
  meta('og:type', type),
  meta('og:title', title),
  meta('og:description', description),
  meta('og:url', SITE + path),
  meta('og:image', IMAGE.url),
  meta('og:image:width', IMAGE.width),
  meta('og:image:height', IMAGE.height),
  meta('og:image:alt', IMAGE.alt),
  meta('twitter:card', 'summary_large_image'),
  ...data.map(item => ({ tag: 'script', attrs: { type: 'application/ld+json' }, children: JSON.stringify({ '@context': 'https://schema.org', ...item }).replace(/</g, '\\u003c') }))
];

export const HOME_DATA = [{ '@type': 'WebSite', name: NAME, url: `${SITE}/`, description: DESCRIPTION, inLanguage: 'en-GB' }];
