import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SITE_URL = 'https://winnerscircle.gold';
const BRAND_NAME = 'Winners Circle';
const COMPANY_NAME = 'Aethelion Group Inc.';
const CONTACT_EMAIL = 'hello@winnerscircle.gold';
const PARTNER_URL = 'https://algobars.com/i/winnerscircle';
const REFERRAL_CODE = 'KEEPITSIMPLE';

const QUEUE_PATH = path.join(ROOT, 'data', 'topic-queue.json');
const LINKS_PATH = path.join(ROOT, 'data', 'internal-links.json');
const BLOG_DIR = path.join(ROOT, 'blog');
const SITEMAP_PATH = path.join(ROOT, 'sitemap.xml');

const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || '';

if (!OPENAI_API_KEY && !ANTHROPIC_API_KEY) {
  console.error('Missing API key: set OPENAI_API_KEY (and optionally ANTHROPIC_API_KEY) in GitHub Secrets.');
  process.exit(1);
}

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function injectInternalLinks(html, links, currentSlug) {
  let updated = html;
  let count = 0;
  for (const item of links) {
    if (count >= 4) break;
    if (!item.anchor || !item.url) continue;
    if (item.url.includes(currentSlug)) continue;
    const escaped = item.anchor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?<!<[^>]*)\\b(${escaped})\\b(?![^<]*<\\/a>)`, 'i');
    if (regex.test(updated)) {
      updated = updated.replace(
        regex,
        `<a href="${escapeHtml(item.url)}" class="text-amber-400 underline decoration-amber-500/50 hover:text-amber-300">$1</a>`
      );
      count++;
    }
  }
  return updated;
}

async function generateArticleJSON(topic) {
  const systemPrompt = `You are a senior quantitative gold-trading researcher writing for ${BRAND_NAME} (${SITE_URL}), developed by ${COMPANY_NAME}.
Write authoritative, educational, risk-disciplined SEO articles about XAU/USD (Gold) algorithmic trading, breakout structure, supply/demand zones, drawdown control, and cloud execution.

STRICT FACTUAL & COMPLIANCE RULES:
- Strategy name: NexusZone Breakout (NZB) v5.6 on Gold (XAU/USD, 15m timeframe), using 4h and 1h trend filters with confirmed 15m supply/demand breakouts.
- Execution infrastructure: 100% cloud-hosted on AlgoBars with TradeXN as the executing broker (no MT4/MT5 desktop terminals, no VPS servers, no 24/7 PC uptime required).
- Risk parameters: Locked 0.01 lot per $2,000 USD base deposit, max 1 open position at a time (no grid, no martingale), 2% daily loss cap, and 20% user-set Max Drawdown ($400 per $2,000).
- Verified v5.6 historical backtest metrics ($2,000 base, 0.01 lot, spread included): +102.5% annualized (+$2,050.72 net), 2.20 Profit Factor, 72% win rate across 173 trades (124W/49L), 4.13 Sharpe, 6.27 Sortino, -10.0% (-$371.28) max drawdown. Always note clearly that historical backtest results do not guarantee future performance and leveraged CFD trading involves high risk.
- Access & pricing: $0/month sponsored access via ${PARTNER_URL} using referral code ${REFERRAL_CODE} with a $2,000+ USD minimum deposit (or $29/month Founders subscription). Support email: ${CONTACT_EMAIL}.
- Never fabricate statistics, never promise guaranteed profits, and never confuse AlgoBars or TradeXN corporate addresses with ${COMPANY_NAME}.

Return ONLY valid JSON matching this exact schema:
{
  "title": "SEO-optimized H1 title (55-68 chars)",
  "metaDescription": "Compelling meta description (145-158 chars)",
  "excerpt": "2-sentence summary for the blog index card",
  "category": "Gold Automation | Risk Engineering | Market Structure | Cloud Execution",
  "readTime": "6 min read",
  "imagePrompt": "Editorial dark-gold institutional financial data visualization prompt (no text overlays, no watermarks)",
  "bodyHtml": "Clean semantic HTML using <h2>, <h3>, <p>, <ul>, <li>, <table>, <thead>, <tbody>, <tr>, <th>, <td>, <strong>, <blockquote>. Target 1,100-1,400 words. Do NOT include <h1> or <html>/<body> wrappers.",
  "faqs": [
    { "question": "Clear question", "answer": "Direct, factual answer" },
    { "question": "Clear question", "answer": "Direct, factual answer" },
    { "question": "Clear question", "answer": "Direct, factual answer" }
  ]
}`;

  const userPrompt = `Write a comprehensive, deeply practical SEO article targeting the keyword: "${topic.keyword}"
Suggested angle: ${topic.angle || topic.title || topic.keyword}
Target search intent: ${topic.intent || 'Informational / Commercial Investigation'}`;

  if (ANTHROPIC_API_KEY) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 4096,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }]
      })
    });
    if (!res.ok) {
      throw new Error(`Anthropic API error ${res.status}: ${await res.text()}`);
    }
    const data = await res.json();
    const text = data.content?.[0]?.text || '';
    const cleaned = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    return JSON.parse(cleaned);
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${OPENAI_API_KEY}`
    },
    body: JSON.stringify({
      model: 'gpt-4o',
      response_format: { type: 'json_object' },
      temperature: 0.4,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    })
  });

  if (!res.ok) {
    throw new Error(`OpenAI Chat API error ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  const content = data.choices?.[0]?.message?.content || '{}';
  return JSON.parse(content);
}

async function generateFeaturedImage(prompt, outPath) {
  if (!OPENAI_API_KEY) {
    console.log('Skipping featured image generation (OPENAI_API_KEY not set).');
    return false;
  }

  const fullPrompt = `${prompt}. Ultra-clean institutional financial art direction, matte obsidian black #0A0B0E background, refined brushed champagne gold #D4AF37 accents, subtle geometric candlestick and liquidity zone depth, studio lighting, 16:9 aspect ratio, strictly no words, no letters, no numbers, no logos.`;

  try {
    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: 'gpt-image-2.5-sunburst',
        prompt: fullPrompt,
        n: 1,
        size: '1536x1024',
        quality: 'medium'
      })
    });

    if (!res.ok) {
      console.warn(`Image API warning ${res.status}: ${await res.text()}`);
      return false;
    }

    const data = await res.json();
    const b64 = data.data?.[0]?.b64_json;
    if (b64) {
      fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
      return true;
    }

    const imgUrl = data.data?.[0]?.url;
    if (imgUrl) {
      const imgRes = await fetch(imgUrl);
      const arr = await imgRes.arrayBuffer();
      fs.writeFileSync(outPath, Buffer.from(arr));
      return true;
    }
  } catch (err) {
    console.warn('Featured image generation failed gracefully:', err.message);
  }
  return false;
}

function buildArticleHtml(article, slug, dateIso, hasImage, linkedBodyHtml) {
  const canonicalUrl = `${SITE_URL}/blog/${slug}/`;
  const imageUrl = hasImage ? `${SITE_URL}/blog/${slug}/featured.png` : `${SITE_URL}/og-image.png`;
  const humanDate = new Date(dateIso + 'T12:00:00Z').toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const faqSchema = (article.faqs || []).map((f) => ({
    '@type': 'Question',
    name: f.question,
    acceptedAnswer: {
      '@type': 'Answer',
      text: f.answer
    }
  }));

  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: article.title,
      description: article.metaDescription,
      image: imageUrl,
      datePublished: dateIso,
      dateModified: dateIso,
      author: {
        '@type': 'Organization',
        name: BRAND_NAME,
        url: SITE_URL
      },
      publisher: {
        '@type': 'Organization',
        name: COMPANY_NAME,
        url: SITE_URL
      },
      mainEntityOfPage: canonicalUrl
    },
    ...(faqSchema.length
      ? [
          {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: faqSchema
          }
        ]
      : [])
  ];

  const faqHtml = (article.faqs || [])
    .map(
      (f) => `
      <div class="rounded-xl border border-amber-500/20 bg-zinc-900/70 p-6">
        <h3 class="text-lg font-semibold text-amber-300 mb-2">${escapeHtml(f.question)}</h3>
        <p class="text-zinc-300 leading-relaxed">${escapeHtml(f.answer)}</p>
      </div>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(article.title)} | ${BRAND_NAME}</title>
  <meta name="description" content="${escapeHtml(article.metaDescription)}" />
  <link rel="canonical" href="${canonicalUrl}" />
  <meta property="og:type" content="article" />
  <meta property="og:title" content="${escapeHtml(article.title)}" />
  <meta property="og:description" content="${escapeHtml(article.metaDescription)}" />
  <meta property="og:url" content="${canonicalUrl}" />
  <meta property="og:image" content="${imageUrl}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(article.title)}" />
  <meta name="twitter:description" content="${escapeHtml(article.metaDescription)}" />
  <meta name="twitter:image" content="${imageUrl}" />
  <script src="https://cdn.tailwindcss.com"></script>
  <script type="application/ld+json">${JSON.stringify(structuredData)}</script>
  <style>
    body { background-color: #09090b; color: #e4e4e7; font-family: system-ui, -apple-system, sans-serif; }
    .prose h2 { color: #fcd34d; font-size: 1.55rem; font-weight: 700; margin-top: 2.25rem; margin-bottom: 0.85rem; }
    .prose h3 { color: #fde68a; font-size: 1.2rem; font-weight: 600; margin-top: 1.6rem; margin-bottom: 0.6rem; }
    .prose p { color: #d4d4d8; line-height: 1.78; margin-bottom: 1.15rem; }
    .prose ul { list-style: disc; padding-left: 1.5rem; margin-bottom: 1.25rem; color: #d4d4d8; }
    .prose li { margin-bottom: 0.5rem; line-height: 1.7; }
    .prose strong { color: #fafafa; font-weight: 600; }
    .prose blockquote { border-left: 3px solid #f59e0b; padding-left: 1rem; color: #fef3c7; background: rgba(245,158,11,0.06); padding: 0.9rem 1.1rem; border-radius: 0.5rem; margin: 1.5rem 0; }
    .prose table { width: 100%; border-collapse: collapse; margin: 1.5rem 0; font-size: 0.92rem; }
    .prose th { background: rgba(245,158,11,0.14); color: #fcd34d; text-align: left; padding: 0.75rem; border: 1px solid rgba(245,158,11,0.25); }
    .prose td { padding: 0.75rem; border: 1px solid #27272a; color: #e4e4e7; }
  </style>
</head>
<body class="min-h-screen flex flex-col">
  <header class="border-b border-zinc-800/90 bg-zinc-950/90 sticky top-0 z-30 backdrop-blur">
    <div class="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
      <a href="/" class="flex items-center gap-2.5 text-amber-400 font-bold tracking-wide text-lg">
        <span>WINNERS CIRCLE</span>
      </a>
      <nav class="flex items-center gap-6 text-sm text-zinc-300">
        <a href="/" class="hover:text-amber-400 transition">Home</a>
        <a href="/blog/" class="text-amber-400 font-medium">Research &amp; Blog</a>
        <a href="${PARTNER_URL}" target="_blank" rel="noopener" class="px-3.5 py-1.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold hover:bg-amber-400 transition">Join Free</a>
      </nav>
    </div>
  </header>

  <main class="flex-1 max-w-3xl mx-auto px-4 py-12 w-full">
    <div class="mb-6 flex flex-wrap items-center gap-3 text-xs uppercase tracking-wider text-amber-400/90">
      <span class="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30">${escapeHtml(article.category || 'Gold Automation')}</span>
      <span class="text-zinc-400">${humanDate}</span>
      <span class="text-zinc-500">&bull;</span>
      <span class="text-zinc-400">${escapeHtml(article.readTime || '6 min read')}</span>
    </div>

    <h1 class="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight mb-6">
      ${escapeHtml(article.title)}
    </h1>

    ${
      hasImage
        ? `<figure class="mb-8 overflow-hidden rounded-2xl border border-amber-500/25 bg-zinc-900">
             <img src="./featured.png" alt="${escapeHtml(article.title)}" class="w-full h-auto object-cover" loading="eager" />
           </figure>`
        : ''
    }

    <article class="prose max-w-none">
      ${linkedBodyHtml}
    </article>

    ${
      faqHtml
        ? `<section class="mt-14 pt-10 border-t border-zinc-800">
             <h2 class="text-2xl font-bold text-white mb-6">Frequently Asked Questions</h2>
             <div class="space-y-4">${faqHtml}</div>
           </section>`
        : ''
    }

    <aside class="mt-14 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-zinc-900 via-zinc-900 to-amber-950/20 p-7">
      <p class="text-xs font-semibold uppercase tracking-wider text-amber-400 mb-2">Founding Sponsored Access</p>
      <h2 class="text-2xl font-bold text-white mb-3">Run NexusZone Breakout (NZB) 100% in the Cloud</h2>
      <p class="text-zinc-300 text-sm leading-relaxed mb-5">
        Unlock $0/month sponsored strategy access (normally $29/mo) with built-in 0.01 lot sizing per $2,000 USD, a 2% daily loss cap, and a 20% Max Drawdown guardrail on AlgoBars &amp; TradeXN.
      </p>
      <div class="flex flex-wrap items-center gap-4">
        <a href="${PARTNER_URL}" target="_blank" rel="noopener" class="px-5 py-2.5 rounded-xl bg-amber-500 text-zinc-950 font-bold text-sm hover:bg-amber-400 transition">
          Register with Code ${REFERRAL_CODE}
        </a>
        <a href="/" class="px-5 py-2.5 rounded-xl border border-zinc-700 text-zinc-200 text-sm hover:border-amber-400 hover:text-amber-300 transition">
          View v5.6 Telemetry Audit
        </a>
      </div>
    </aside>

    <div class="mt-10 rounded-xl border border-zinc-800 bg-zinc-950 p-5 text-xs text-zinc-400 leading-relaxed">
      <strong class="text-zinc-300">Risk Disclosure:</strong> Trading leveraged gold CFDs (XAU/USD) carries a high level of risk and may not be suitable for all investors. Historical v5.6 backtest metrics (+102.5% annualized on $2,000 base, 2.20 Profit Factor, -10.0% max drawdown) reflect simulated past performance with spread included and do not guarantee future results. Developed by ${COMPANY_NAME}. Questions: <a href="mailto:${CONTACT_EMAIL}" class="text-amber-400 underline">${CONTACT_EMAIL}</a>.
    </div>
  </main>

  <footer class="border-t border-zinc-800/80 py-8 text-center text-xs text-zinc-500">
    &copy; ${new Date().getFullYear()} ${BRAND_NAME} &bull; Developed by ${COMPANY_NAME} &bull; <a href="/blog/" class="hover:text-amber-400">Blog Index</a>
  </footer>
</body>
</html>`;
}

function buildBlogIndexHtml(posts) {
  const cards = posts
    .map(
      (p) => `
      <a href="/blog/${escapeHtml(p.slug)}/" class="group block rounded-2xl border border-zinc-800 bg-zinc-900/70 hover:border-amber-500/40 transition overflow-hidden">
        ${
          p.hasImage
            ? `<div class="aspect-video overflow-hidden bg-zinc-950 border-b border-zinc-800">
                 <img src="/blog/${escapeHtml(p.slug)}/featured.png" alt="${escapeHtml(p.title)}" class="w-full h-full object-cover group-hover:scale-[1.02] transition duration-300" loading="lazy" />
               </div>`
            : ''
        }
        <div class="p-6">
          <div class="flex items-center gap-2 text-xs text-amber-400 mb-2">
            <span>${escapeHtml(p.category || 'Gold Automation')}</span>
            <span class="text-zinc-600">&bull;</span>
            <span class="text-zinc-400">${escapeHtml(p.date)}</span>
          </div>
          <h2 class="text-xl font-bold text-white group-hover:text-amber-300 transition mb-2">${escapeHtml(p.title)}</h2>
          <p class="text-sm text-zinc-400 leading-relaxed">${escapeHtml(p.excerpt || p.metaDescription || '')}</p>
        </div>
      </a>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Gold Algorithmic Trading Research &amp; Insights | ${BRAND_NAME}</title>
  <meta name="description" content="Quantitative research, XAU/USD breakout engineering, drawdown mathematics, and cloud execution guides from ${BRAND_NAME}." />
  <link rel="canonical" href="${SITE_URL}/blog/" />
  <script src="https://cdn.tailwindcss.com"></script>
  <style>body { background-color: #09090b; color: #e4e4e7; font-family: system-ui, -apple-system, sans-serif; }</style>
</head>
<body class="min-h-screen flex flex-col">
  <header class="border-b border-zinc-800/90 bg-zinc-950/90 sticky top-0 z-30 backdrop-blur">
    <div class="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
      <a href="/" class="text-amber-400 font-bold tracking-wide text-lg">WINNERS CIRCLE</a>
      <nav class="flex items-center gap-6 text-sm text-zinc-300">
        <a href="/" class="hover:text-amber-400 transition">Home</a>
        <a href="/blog/" class="text-amber-400 font-medium">Research &amp; Blog</a>
        <a href="${PARTNER_URL}" target="_blank" rel="noopener" class="px-3.5 py-1.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold hover:bg-amber-400 transition">Join Free</a>
      </nav>
    </div>
  </header>

  <main class="flex-1 max-w-5xl mx-auto px-4 py-14 w-full">
    <div class="max-w-2xl mb-12">
      <p class="text-xs font-semibold uppercase tracking-widest text-amber-400 mb-2">Quantitative Gold Research</p>
      <h1 class="text-3xl sm:text-4xl font-extrabold text-white mb-4">Algorithmic XAU/USD Engineering &amp; Risk Notes</h1>
      <p class="text-zinc-400 leading-relaxed">Institutional-grade breakdowns of supply/demand breakout structure, position sizing discipline, and cloud automation on Gold.</p>
    </div>

    <div class="grid gap-8 md:grid-cols-2">
      ${cards || '<p class="text-zinc-400">Articles publishing shortly.</p>'}
    </div>
  </main>

  <footer class="border-t border-zinc-800/80 py-8 text-center text-xs text-zinc-500">
    &copy; ${new Date().getFullYear()} ${BRAND_NAME} &bull; Developed by ${COMPANY_NAME}
  </footer>
</body>
</html>`;
}

function updateSitemap(posts) {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${SITE_URL}/`, lastmod: today, priority: '1.0' },
    { loc: `${SITE_URL}/blog/`, lastmod: today, priority: '0.9' },
    ...posts.map((p) => ({
      loc: `${SITE_URL}/blog/${p.slug}/`,
      lastmod: p.date || today,
      priority: '0.8'
    }))
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;
  fs.writeFileSync(SITEMAP_PATH, xml, 'utf8');
}

async function main() {
  if (!fs.existsSync(QUEUE_PATH)) {
    throw new Error('data/topic-queue.json not found.');
  }

  const queue = JSON.parse(fs.readFileSync(QUEUE_PATH, 'utf8'));
  const nextIndex = queue.findIndex((t) => t.status === 'queued' || !t.status);

  if (nextIndex === -1) {
    console.log('No queued topics remaining.');
    return;
  }

  const topic = queue[nextIndex];
  console.log(`Generating SEO article for keyword: "${topic.keyword}"`);

  const article = await generateArticleJSON(topic);
  const slug = slugify(topic.slug || article.title || topic.keyword);
  const dateIso = new Date().toISOString().slice(0, 10);

  const postDir = path.join(BLOG_DIR, slug);
  fs.mkdirSync(postDir, { recursive: true });

  const imagePath = path.join(postDir, 'featured.png');
  const hasImage = await generateFeaturedImage(article.imagePrompt || article.title, imagePath);

  const links = fs.existsSync(LINKS_PATH) ? JSON.parse(fs.readFileSync(LINKS_PATH, 'utf8')) : [];
  const linkedBodyHtml = injectInternalLinks(article.bodyHtml || '', links, slug);

  const html = buildArticleHtml(article, slug, dateIso, hasImage, linkedBodyHtml);
  fs.writeFileSync(path.join(postDir, 'index.html'), html, 'utf8');

  queue[nextIndex] = {
    ...topic,
    status: 'published',
    slug,
    title: article.title,
    publishedAt: dateIso
  };
  fs.writeFileSync(QUEUE_PATH, JSON.stringify(queue, null, 2) + '\n', 'utf8');

  const manifestPath = path.join(BLOG_DIR, 'posts.json');
  const existingPosts = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : [];
  const updatedPosts = [
    {
      slug,
      title: article.title,
      metaDescription: article.metaDescription,
      excerpt: article.excerpt,
      category: article.category || 'Gold Automation',
      date: dateIso,
      hasImage
    },
    ...existingPosts.filter((p) => p.slug !== slug)
  ];
  fs.writeFileSync(manifestPath, JSON.stringify(updatedPosts, null, 2) + '\n', 'utf8');

  fs.writeFileSync(path.join(BLOG_DIR, 'index.html'), buildBlogIndexHtml(updatedPosts), 'utf8');
  updateSitemap(updatedPosts);

  if (topic.anchorText) {
    const updatedLinks = [
      ...links.filter((l) => l.url !== `/blog/${slug}/`),
      { anchor: topic.anchorText, url: `/blog/${slug}/` }
    ];
    fs.writeFileSync(LINKS_PATH, JSON.stringify(updatedLinks, null, 2) + '\n', 'utf8');
  }

  console.log(`Published /blog/${slug}/ (featured image: ${hasImage ? 'yes' : 'no'})`);
}

main().catch((err) => {
  console.error('Pipeline failed:', err);
  process.exit(1);
});