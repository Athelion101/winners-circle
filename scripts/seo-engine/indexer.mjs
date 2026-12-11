import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const LINKS_PATH = path.join(ROOT, 'data', 'internal-links.json');
const MANIFEST_PATH = path.join(ROOT, 'blog', 'posts.json');

const BASE_LINKS = [
  { anchor: 'NexusZone Breakout', url: '/' },
  { anchor: 'Winners Circle', url: '/' },
  { anchor: 'XAU/USD automated strategy', url: '/' },
  { anchor: 'AlgoBars cloud execution', url: '/' },
  { anchor: 'Gold Trading Research & Blog', url: '/blog/' }
];

function run() {
  fs.mkdirSync(path.dirname(LINKS_PATH), { recursive: true });
  const existing = fs.existsSync(LINKS_PATH)
    ? JSON.parse(fs.readFileSync(LINKS_PATH, 'utf8'))
    : [];

  const posts = fs.existsSync(MANIFEST_PATH)
    ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
    : [];

  const map = new Map();
  for (const item of [...BASE_LINKS, ...(Array.isArray(existing) ? existing : [])]) {
    if (item?.anchor && item?.url) {
      map.set(item.url + '::' + item.anchor.toLowerCase(), item);
    }
  }

  for (const post of Array.isArray(posts) ? posts : []) {
    if (post?.slug && post?.title) {
      const url = `/blog/${post.slug}/`;
      map.set(url + '::' + post.title.toLowerCase(), {
        anchor: post.title,
        url
      });
    }
  }

  const merged = Array.from(map.values());
  fs.writeFileSync(LINKS_PATH, JSON.stringify(merged, null, 2) + '\n', 'utf8');
  console.log(`Indexed ${merged.length} internal links.`);
}

run();