import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const QUEUE_FILE = path.join(ROOT, 'data', 'topic-queue.json');
const LINKS_FILE = path.join(ROOT, 'data', 'internal-links.json');
const BLOG_DIR = path.join(ROOT, 'blog');
const IMG_DIR = path.join(ROOT, 'images', 'blog');
const SITEMAP_FILE = path.join(ROOT, 'sitemap.xml');

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 75);
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function generateArticleJSON(topic, internalLinks) {
  const systemPrompt = `You are a Principal Financial Content Architect writing for Winners Circle (https://winnerscircle.gold), developed by Aethelion Group Inc.

STRICT ENTITY & COMPLIANCE RULES:
- Winners Circle (winnerscircle.gold) is developed by Aethelion Group Inc. and supports ONLY questions related to the NexusZone Breakout (NZB) strategy and Winners Circle / Aethelion Group Inc. products (hello@winnerscircle.gold).
- AlgoBars (https://algobars.com) is the cloud trading platform (contact: https://algobars.com/contact; AlgoBars Mississauga Office: 1325 Eglinton Ave E, Unit 209, Mississauga, ON, open 7 days 11am-5pm).
- TradeXN (https://tradexn.com) is the executing broker.
- Product facts: NexusZone Breakout (NZB) v5.6 runs 24/5 in the AlgoBars cloud on XAU/USD (15m) with no MT4/MT5 or VPS required. Minimum capital is $2,000 USD (0.01 lot per $2,000 up to 1.00 lot at $200,000). Built-in 2% daily loss cap ($40 per $2,000) and 20% user-entered Max Drawdown ($400 per $2,000). Available at $0/mo strategy fee via https://algobars.com/i/winnerscircle with referral code KEEPITSIMPLE ($2,000+ min deposit) OR $29/mo Founders Discount fee.
- NEVER guarantee profits or use hype. Include calm, authoritative, institutional analysis.
- ANTI-FLUFF RULE: Never use banned AI clichés ("delve", "tapestry", "in conclusion", "ever-evolving landscape", "testament", "game-changer", "realm"). Keep paragraphs concise (2-4 sentences).
- INTERNAL LINKS: Naturally weave 3 to 5 links from the provided Internal Link Index into the HTML body using descriptive anchor text.

Return strictly valid JSON with keys:
{
  "title": "SEO title under 60 chars including primary keyword",
  "slug": "kebab-case-url-slug",
  "metaDescription": "150-160 character compelling meta description",
  "primaryKeyword": "string",
  "secondaryKeywords": ["kw1", "kw2", "kw3", "kw4"],
  "imageAlt": "Descriptive SEO alt text for the featured image",
  "imagePrompt": "Detailed visual prompt for a flat modern dark matte obsidian (#09090B) and brushed bullion gold (#D4AF37) editorial fintech illustration representing this topic with ZERO text or letters inside the image.",
  "contentHtml": "1500-2200 words of rich semantic HTML using <h2>, <h3>, <p>, <ul>, <li>, <table>, <thead>, <tbody>, <tr>, <th>, <td>, and <blockquote> tags. Include a Key Takeaways box at top, a comparison or metrics table, 3-5 internal links, and a detailed FAQ section at the bottom.",
  "faqs": [
    { "question": "string", "answer": "string" }
  ]
}`;

  const userPrompt = `Write a comprehensive, authoritative SEO article targeting:
Primary Keyword: "${topic.keyword}"
Working Title: "${topic.title}"

Available Internal Link Index (inject 3-5 relevant links naturally):
${JSON.stringify(internalLinks, null, 2)}`;

  if (process.env.ANTHROPIC_API_KEY) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 4500,
        temperature: 0.4,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }]
      })
    });
    if (!res.ok) throw new Error(`Anthropic writer error: ${res.status} ${await res.text()}`);
    const data = await res.json();
    const raw = data.content[0].text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    return JSON.parse(raw);
  }

  if (process.env.OPENAI_API_KEY) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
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
    if (!res.ok) throw new Error(`OpenAI writer error: ${res.status} ${await res.text()}`);
    const data = await res.json();
    return JSON.parse(data.choices[0].message.content);
  }

  throw new Error('Missing OPENAI_API_KEY or ANTHROPIC_API_KEY.');
}

async function generateFeaturedImage(imagePrompt, slug) {
  fs.mkdirSync(IMG_DIR, { recursive: true });
  const fileName = `${slug}.png`;
  const filePath = path.join(IMG_DIR, fileName);

  if (!process.env.OPENAI_API_KEY) {
    console.log('No OPENAI_API_KEY found for image generation; falling back to default brand visual.');
    return '/Nexus%20Zone%20Breakout%201.jpeg';
  }

  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify({
      model: 'gpt-image-1',
      prompt: `${imagePrompt} Strict rule: do not render any words, text, numbers, or letters anywhere in the image.`,
      size: '1536x1024',
      quality: 'medium'
    })
  });

  if (!res.ok) {
    console.warn(`Image API warning (${res.status}): using fallback visual.`);
    return '/Nexus%20Zone%20Breakout%201.jpeg';
  }

  const data = await res.json();
  const item = data.data?.[0];
  if (item?.b64_json) {
    fs.writeFileSync(filePath, Buffer.from(item.b64_json, 'base64'));
    return `/images/blog/${fileName}`;
  }
  if (item?.url) {
    const imgRes = await fetch(item.url);
    const buf = Buffer.from(await imgRes.arrayBuffer());
    fs.writeFileSync(filePath, buf);
    return `/images/blog/${fileName}`;
  }

  return '/Nexus%20Zone%20Breakout%201.jpeg';
}

function buildPostHtml(article, imageUrl, publishDate) {
  const canonicalUrl = `https://winnerscircle.gold/blog/${article.slug}/`;
  const fullImageUrl = `https://winnerscircle.gold${imageUrl}`;

  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.metaDescription,
    image: [fullImageUrl],
    datePublished: publishDate,
    dateModified: publishDate,
    author: {
      '@type': 'Organization',
      name: 'Winners Circle — Aethelion Group Inc.',
      url: 'https://winnerscircle.gold'
    },
    publisher: {
      '@type': 'Organization',
      name: 'Aethelion Group Inc.',
      url: 'https://winnerscircle.gold'
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': canonicalUrl
    }
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: (article.faqs || []).map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.answer
      }
    }))
  };

  return `<!DOCTYPE html>
<html lang="en" class="scroll-smooth">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(article.title)} | Winners Circle</title>
  <meta name="description" content="${escapeHtml(article.metaDescription)}" />
  <meta name="keywords" content="${escapeHtml([article.primaryKeyword, ...(article.secondaryKeywords || [])].join(', '))}" />
  <link rel="canonical" href="${canonicalUrl}" />

  <meta property="og:type" content="article" />
  <meta property="og:title" content="${escapeHtml(article.title)}" />
  <meta property="og:description" content="${escapeHtml(article.metaDescription)}" />
  <meta property="og:url" content="${canonicalUrl}" />
  <meta property="og:image" content="${fullImageUrl}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(article.title)}" />
  <meta name="twitter:description" content="${escapeHtml(article.metaDescription)}" />
  <meta name="twitter:image" content="${fullImageUrl}" />

  <script type="application/ld+json">${JSON.stringify(articleSchema)}</script>
  <script type="application/ld+json">${JSON.stringify(faqSchema)}</script>

  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet" />
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      theme: {
        extend: {
          colors: {
            obsidian: '#09090B',
            surface: '#111115',
            elevated: '#18181E',
            bullion: '#D4AF37',
            bullionLight: '#F3E5AB',
            hairline: 'rgba(255, 255, 255, 0.08)',
            goldLine: 'rgba(212, 175, 55, 0.24)'
          },
          fontFamily: {
            display: ['Space Grotesk', 'system-ui', 'sans-serif'],
            sans: ['Plus Jakarta Sans', 'system-ui', 'sans-serif'],
            mono: ['JetBrains Mono', 'monospace']
          }
        }
      }
    };
  </script>
  <style>
    html { font-size: 16.5px; background-color: #09090B; color: #F4F4F5; }
    .article-prose h2 { font-family: 'Space Grotesk', sans-serif; font-size: 1.65rem; font-weight: 700; color: #FFFFFF; margin-top: 2.25rem; margin-bottom: 0.85rem; letter-spacing: -0.02em; }
    .article-prose h3 { font-family: 'Space Grotesk', sans-serif; font-size: 1.25rem; font-weight: 700; color: #F3E5AB; margin-top: 1.65rem; margin-bottom: 0.65rem; }
    .article-prose p { color: #D4D4D8; line-height: 1.75; margin-bottom: 1.15rem; }
    .article-prose ul, .article-prose ol { margin-bottom: 1.25rem; padding-left: 1.35rem; color: #D4D4D8; space-y: 0.5rem; }
    .article-prose ul { list-style-type: disc; }
    .article-prose ol { list-style-type: decimal; }
    .article-prose li { margin-bottom: 0.45rem; line-height: 1.7; }
    .article-prose a { color: #D4AF37; text-decoration: underline; font-weight: 600; }
    .article-prose a:hover { color: #F3E5AB; }
    .article-prose blockquote { background: #111115; border-left: 4px solid #D4AF37; padding: 1.1rem 1.35rem; border-radius: 0 0.75rem 0.75rem 0; margin: 1.5rem 0; color: #F4F4F5; }
    .article-prose table { width: 100%; border-collapse: collapse; margin: 1.5rem 0; background: #111115; border: 1px solid rgba(255,255,255,0.08); border-radius: 0.75rem; overflow: hidden; font-size: 0.95rem; }
    .article-prose th { background: #18181E; color: #F3E5AB; text-align: left; padding: 0.85rem 1rem; border-bottom: 1px solid rgba(212,175,55,0.24); }
    .article-prose td { padding: 0.85rem 1rem; border-bottom: 1px solid rgba(255,255,255,0.06); color: #E4E4E7; }
  </style>
</head>
<body class="bg-obsidian text-zinc-100 font-sans antialiased">

  <header class="border-b border-hairline bg-obsidian/95 backdrop-blur-md sticky top-0 z-40">
    <div class="max-w-5xl mx-auto px-6 py-4 flex flex-wrap justify-between items-center gap-4">
      <a href="/" class="flex items-center gap-2.5">
        <span class="w-2.5 h-2.5 rotate-45 bg-bullion inline-block"></span>
        <span class="font-display text-lg font-bold tracking-tight text-white">WINNERS<span class="text-bullion">CIRCLE</span></span>
      </a>
      <nav class="flex items-center gap-5 text-sm text-zinc-300">
        <a href="/" class="hover:text-bullion transition">Home</a>
        <a href="/blog/" class="text-bullion font-semibold">Research Blog</a>
        <a href="/#scaling" class="hover:text-bullion transition">Scaling</a>
        <a href="https://algobars.com/i/winnerscircle" target="_blank" rel="noopener noreferrer"
           class="bg-bullion hover:bg-bullionLight text-obsidian font-bold px-4 py-2 rounded-lg transition">
          Deploy NZB &rarr;
        </a>
      </nav>
    </div>
  </header>

  <main class="max-w-4xl mx-auto px-6 py-12">
    <div class="mb-6 flex flex-wrap items-center gap-3 text-xs font-mono text-zinc-400">
      <a href="/blog/" class="text-bullion hover:underline">&larr; All Research Articles</a>
      <span>&bull;</span>
      <span>PUBLISHED: ${publishDate.slice(0, 10)}</span>
      <span>&bull;</span>
      <span>BY AETHELION GROUP INC.</span>
    </div>

    <h1 class="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.12] mb-5">
      ${escapeHtml(article.title)}
    </h1>

    <p class="text-lg text-zinc-300 leading-relaxed mb-8">
      ${escapeHtml(article.metaDescription)}
    </p>

    <figure class="mb-10 rounded-2xl overflow-hidden border border-goldLine bg-surface">
      <img src="${imageUrl}" alt="${escapeHtml(article.imageAlt || article.title)}" class="w-full h-auto object-cover" />
    </figure>

    <article class="article-prose">
      ${article.contentHtml}
    </article>

    <!-- Conversion Callout -->
    <div class="mt-12 bg-surface border border-goldLine rounded-2xl p-7 flex flex-col md:flex-row md:items-center justify-between gap-6">
      <div>
        <span class="font-mono text-xs uppercase tracking-widest text-bullion">NexusZone Breakout (NZB) Cloud</span>
        <h2 class="font-display text-2xl font-bold text-white mt-1">Deploy Automated XAU/USD Execution</h2>
        <p class="text-sm sm:text-base text-zinc-300 mt-1.5">
          Unlock NZB at <strong>$0/month</strong> via our partner link with code <strong class="text-bullion">KEEPITSIMPLE</strong> ($2,000+ USD min deposit) or subscribe at <strong>$29/mo</strong> Founders rate.
        </p>
      </div>
      <a href="https://algobars.com/i/winnerscircle" target="_blank" rel="noopener noreferrer"
         class="shrink-0 bg-bullion hover:bg-bullionLight text-obsidian font-bold px-6 py-3.5 rounded-xl text-center transition">
        Start With Code KEEPITSIMPLE &rarr;
      </a>
    </div>
  </main>

  <footer class="border-t border-hairline bg-surface mt-14">
    <div class="max-w-5xl mx-auto px-6 py-10 space-y-4 text-xs sm:text-sm text-zinc-400 leading-relaxed">
      <p>
        <strong class="text-zinc-200">Corporate &amp; Support Notice:</strong> Winners Circle (winnerscircle.gold) is developed by <strong>Aethelion Group Inc.</strong> and provides support solely for the NexusZone Breakout strategy and its own services (<a href="mailto:hello@winnerscircle.gold" class="underline text-bullion">hello@winnerscircle.gold</a>). <strong>AlgoBars</strong> (<a href="https://algobars.com/contact" target="_blank" rel="noopener noreferrer" class="underline">algobars.com/contact</a>) is the trading platform and <strong>TradeXN</strong> is the broker.
      </p>
      <p>
        <strong class="text-zinc-200">Risk Disclaimer:</strong> Trading leveraged Gold (XAU/USD) CFDs involves high risk and can result in the loss of all invested capital. Content is for educational purposes only and is not financial advice.
      </p>
    </div>
  </footer>

</body>
</html>`;
}

function rebuildBlogIndexAndSitemap() {
  fs.mkdirSync(BLOG_DIR, { recursive: true });
  const posts = [];

  for (const entry of fs.readdirSync(BLOG_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const postFile = path.join(BLOG_DIR, entry.name, 'index.html');
    if (!fs.existsSync(postFile)) continue;

    const html = fs.readFileSync(postFile, 'utf8');
    const titleMatch = html.match(/<title>(.*?)\s*\|\s*Winners Circle<\/title>/i);
    const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
    const dateMatch = html.match(/PUBLISHED:\s*(\d{4}-\d{2}-\d{2})/);
    const imgMatch = html.match(/<meta\s+property="og:image"\s+content="https:\/\/winnerscircle\.gold([^"]*)"/i);

    posts.push({
      slug: entry.name,
      title: titleMatch ? titleMatch[1] : entry.name,
      description: descMatch ? descMatch[1] : '',
      date: dateMatch ? dateMatch[1] : new Date().toISOString().slice(0, 10),
      image: imgMatch ? imgMatch[1] : '/Nexus%20Zone%20Breakout%201.jpeg'
    });
  }

  posts.sort((a, b) => b.date.localeCompare(a.date));

  const cardsHtml = posts
    .map(
      (p) => `
      <article class="bg-surface border border-hairline hover:border-goldLine rounded-2xl overflow-hidden flex flex-col justify-between transition">
        <div>
          <img src="${p.image}" alt="${p.title}" class="w-full h-48 object-cover border-b border-hairline" loading="lazy" />
          <div class="p-6">
            <div class="font-mono text-xs text-bullion mb-2">${p.date}</div>
            <h2 class="font-display text-xl font-bold text-white mb-2.5 leading-snug">${p.title}</h2>
            <p class="text-sm text-zinc-400 leading-relaxed">${p.description}</p>
          </div>
        </div>
        <div class="px-6 pb-6">
          <a href="/blog/${p.slug}/" class="inline-block w-full text-center bg-elevated hover:bg-bullion hover:text-obsidian text-bullionLight font-bold py-3 px-4 rounded-xl border border-hairline text-sm transition">
            Read Full Guide &rarr;
          </a>
        </div>
      </article>`
    )
    .join('\n');

  const indexHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Gold Automation &amp; Risk Research Blog | Winners Circle</title>
  <meta name="description" content="Quantitative research, XAU/USD risk management guides, and cloud algorithmic trading insights by Winners Circle and Aethelion Group Inc." />
  <link rel="canonical" href="https://winnerscircle.gold/blog/" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;600;700&family=Space+Grotesk:wght@700&display=swap" rel="stylesheet" />
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      theme: {
        extend: {
          colors: { obsidian: '#09090B', surface: '#111115', elevated: '#18181E', bullion: '#D4AF37', bullionLight: '#F3E5AB', hairline: 'rgba(255,255,255,0.08)', goldLine: 'rgba(212,175,55,0.24)' },
          fontFamily: { display: ['Space Grotesk', 'sans-serif'], sans: ['Plus Jakarta Sans', 'sans-serif'], mono: ['JetBrains Mono', 'monospace'] }
        }
      }
    };
  </script>
</head>
<body class="bg-obsidian text-zinc-100 font-sans antialiased">
  <header class="border-b border-hairline bg-obsidian/95 sticky top-0 z-40">
    <div class="max-w-7xl mx-auto px-6 py-4 flex justify-between items-center">
      <a href="/" class="flex items-center gap-2.5">
        <span class="w-2.5 h-2.5 rotate-45 bg-bullion inline-block"></span>
        <span class="font-display text-xl font-bold text-white">WINNERS<span class="text-bullion">CIRCLE</span></span>
      </a>
      <a href="https://algobars.com/i/winnerscircle" target="_blank" rel="noopener noreferrer" class="bg-bullion hover:bg-bullionLight text-obsidian font-bold text-sm px-4 py-2.5 rounded-lg">
        Deploy NZB &rarr;
      </a>
    </div>
  </header>
  <main class="max-w-7xl mx-auto px-6 py-14">
    <div class="max-w-3xl mb-12">
      <span class="font-mono text-xs uppercase tracking-widest te
