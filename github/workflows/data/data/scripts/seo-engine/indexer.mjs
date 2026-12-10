import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const BLOG_DIR = path.join(ROOT, 'blog');
const LINKS_FILE = path.join(ROOT, 'data', 'internal-links.json');

function extractTag(html, regex) {
  const match = html.match(regex);
  return match ? match[1].replace(/\s+/g, ' ').trim() : '';
}

function run() {
  const existing = fs.existsSync(LINKS_FILE)
    ? JSON.parse(fs.readFileSync(LINKS_FILE, 'utf8'))
    : [];

  // Preserve core homepage section links
  const coreLinks = existing.filter(
    (item) =>
      item.url === 'https://winnerscircle.gold/' ||
      item.url.startsWith('https://winnerscircle.gold/#')
  );

  const blogLinks = [];
  if (fs.existsSync(BLOG_DIR)) {
    const entries = fs.readdirSync(BLOG_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const postPath = path.join(BLOG_DIR, entry.name, 'index.html');
      if (!fs.existsSync(postPath)) continue;

      const html = fs.readFileSync(postPath, 'utf8');
      const title =
        extractTag(html, /<title>(.*?)<\/title>/i).replace(/\s*\|\s*Winners Circle.*$/i, '') ||
        entry.name;
      const summary =
        extractTag(html, /<meta\s+name="description"\s+content="([^"]*)"/i) ||
        `Desk research guide on ${title}.`;
      const keywordsRaw = extractTag(html, /<meta\s+name="keywords"\s+content="([^"]*)"/i);
      const keywords = keywordsRaw
        ? keywordsRaw.split(',').map((k) => k.trim()).filter(Boolean)
        : [entry.name.replace(/-/g, ' ')];

      blogLinks.push({
        url: `https://winnerscircle.gold/blog/${entry.name}/`,
        title,
        keywords,
        summary
      });
    }
  }

  const combined = [...coreLinks, ...blogLinks];
  fs.mkdirSync(path.dirname(LINKS_FILE), { recursive: true });
  fs.writeFileSync(LINKS_FILE, JSON.stringify(combined, null, 2));
  console.log(`Indexed ${combined.length} internal links (${blogLinks.length} blog articles).`);
}

run();
