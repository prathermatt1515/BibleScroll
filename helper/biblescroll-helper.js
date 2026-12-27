// BibleScroll helper (Cloudflare Worker)
//
// Holds the ESV and API.Bible keys so they never appear in the app's public
// code. The app asks this helper for a passage; the helper adds the key, asks
// the publisher's service, and hands back only the words.
//
// There are NO keys in this file, so it is safe to share. The keys are added
// in Cloudflare under Settings > Variables and Secrets, as two Secrets:
//   ESV_KEY     from api.esv.org
//   BIBLE_KEY   from scripture.api.bible
//
// Addresses it answers:
//   /check               shows whether both keys work (no Bible text)
//   /esv?q=John 3:16     one ESV passage, never more than about a chapter
//   /niv/JHN.3.16        one NIV verse
//   /nlt/JHN.3.16        one NLT verse
const APP = 'https://prathermatt1515.github.io';
const BOOKS = ['Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy', 'Joshua', 'Judges', 'Ruth',
  '1 Samuel', '2 Samuel', '1 Kings', '2 Kings', '1 Chronicles', '2 Chronicles', 'Ezra', 'Nehemiah', 'Esther',
  'Job', 'Psalm', 'Psalms', 'Proverbs', 'Ecclesiastes', 'Song of Solomon', 'Isaiah', 'Jeremiah', 'Lamentations',
  'Ezekiel', 'Daniel', 'Hosea', 'Joel', 'Amos', 'Obadiah', 'Jonah', 'Micah', 'Nahum', 'Habakkuk', 'Zephaniah',
  'Haggai', 'Zechariah', 'Malachi', 'Matthew', 'Mark', 'Luke', 'John', 'Acts', 'Romans', '1 Corinthians',
  '2 Corinthians', 'Galatians', 'Ephesians', 'Philippians', 'Colossians', '1 Thessalonians', '2 Thessalonians',
  '1 Timothy', '2 Timothy', 'Titus', 'Philemon', 'Hebrews', 'James', '1 Peter', '2 Peter', '1 John', '2 John',
  '3 John', 'Jude', 'Revelation'];
const ESV_OPTIONS = {
  'include-passage-references': 'false', 'include-verse-numbers': 'true',
  'include-first-verse-numbers': 'true', 'include-footnotes': 'false',
  'include-footnote-body': 'false', 'include-headings': 'false',
  'include-short-copyright': 'false', 'include-copyright': 'false',
  'include-selahs': 'true', 'indent-paragraphs': '0', 'indent-poetry': 'false',
};
function goodPassage(q) {
  if (!q || q.length > 80) return false;
  return q.split(';').every((part, i) => {
    part = part.trim();
    const book = BOOKS.filter(b => part.startsWith(b + ' ')).sort((a, b) => b.length - a.length)[0];
    if (!book && i === 0) return false;
    const m = (book ? part.slice(book.length) : part).trim()
      .match(/^(\d{1,3})(?::(\d{1,3})(?:-(?:(\d{1,3}):)?(\d{1,3}))?)?$/);
    if (!m) return false;
    return !m[3] || (+m[3] >= +m[1] && +m[3] - +m[1] <= 1);
  });
}
async function esv(q, env) {
  if (!env.ESV_KEY) return { status: 500, body: { error: 'ESV_KEY is missing' } };
  const res = await fetch('https://api.esv.org/v3/passage/text/?' + new URLSearchParams({ q, ...ESV_OPTIONS }),
    { headers: { Authorization: 'Token ' + env.ESV_KEY.trim() } });
  if (!res.ok) return { status: res.status, body: { error: 'esv ' + res.status } };
  const json = await res.json();
  return { status: 200, body: { passages: json.passages || [] } };
}
let bibleIds = null;
async function findBibles(env) {
  if (bibleIds) return bibleIds;
  const res = await fetch('https://api.scripture.api.bible/v1/bibles', { headers: { 'api-key': env.BIBLE_KEY.trim() } });
  if (!res.ok) throw Object.assign(new Error('bibles'), { status: res.status });
  const ids = {};
  ((await res.json()).data || []).forEach(b => {
    const name = (b.abbreviationLocal || b.abbreviation || '').toUpperCase();
    if (name.includes('NIV') && !ids.niv) ids.niv = b.id;
    if (name.includes('NLT') && !ids.nlt) ids.nlt = b.id;
  });
  if (ids.niv || ids.nlt) bibleIds = ids;
  return ids;
}
async function verse(which, ref, env) {
  if (!env.BIBLE_KEY) return { status: 500, body: { error: 'BIBLE_KEY is missing' } };
  const id = (await findBibles(env))[which];
  if (!id) return { status: 404, body: { error: which + ' is not on this key' } };
  const res = await fetch(`https://api.scripture.api.bible/v1/bibles/${id}/verses/${ref}?content-type=text`
    + '&include-notes=false&include-titles=false&include-chapter-numbers=false&include-verse-numbers=false&include-verse-spans=false',
    { headers: { 'api-key': env.BIBLE_KEY.trim() } });
  if (!res.ok) return { status: res.status, body: { error: which + ' ' + res.status } };
  const json = await res.json();
  return { status: 200, body: { text: ((json.data && json.data.content) || '').trim() } };
}
async function check(env) {
  const say = async (name, key, run) => {
    if (!env[key]) return name + ': not set up yet. Add a Secret named ' + key + '.';
    try {
      const status = await run();
      if (status === 200) return name + ': working';
      if (status === 401 || status === 403) return name + ': the key was refused. Check it was pasted in full.';
      return name + ': not answering right now (' + status + ')';
    } catch (e) { return name + ': not answering right now'; }
  };
  const lines = [
    await say('ESV', 'ESV_KEY', async () => (await esv('John 11:35', env)).status),
    await say('NIV', 'BIBLE_KEY', async () => (await verse('niv', 'JHN.11.35', env)).status),
    await say('NLT', 'BIBLE_KEY', async () => (await verse('nlt', 'JHN.11.35', env)).status),
  ];
  return new Response('BibleScroll helper\n\n' + lines.join('\n') + '\n',
    { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/check')) return check(env);
    const headers = { 'Access-Control-Allow-Origin': APP, 'Vary': 'Origin',
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers });
    if (request.headers.get('Origin') !== APP) return reply(403, { error: 'not allowed' });
    if (request.method !== 'GET') return reply(405, { error: 'not allowed' });
    try {
      if (url.pathname === '/esv') {
        const q = (url.searchParams.get('q') || '').trim();
        if (!goodPassage(q)) return reply(400, { error: 'passage not recognized' });
        const r = await esv(q, env);
        return reply(r.status, r.body);
      }
      const m = url.pathname.match(/^\/(niv|nlt)\/([1-3A-Z][A-Z]{2}\.\d{1,3}\.\d{1,3})$/);
      if (m) {
        const r = await verse(m[1], m[2], env);
        return reply(r.status, r.body);
      }
      return reply(404, { error: 'not found' });
    } catch (e) {
      return reply(e.status || 502, { error: 'the Bible service did not answer' });
    }
  },
};
