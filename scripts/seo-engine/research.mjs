import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const QUEUE_PATH = path.join(ROOT, 'data', 'topic-queue.json');
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || '';
const FORCE_REFILL = process.env.INPUT_MODE === 'research' || process.argv.includes('--force');

function slugify(str = '') {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

async function generateNewTopics(existingKeywords) {
  const systemPrompt = `You are an SEO keyword strategist for Winners Circle (https://winnerscircle.gold), an automated cloud Gold (XAU/USD, 15m) trading strategy (NexusZone Breakout v5.6) hosted on AlgoBars with TradeXN.
Generate 8 high-intent, non-duplicate long-tail SEO blog topics focused on XAU/USD algorithmic trading, breakout trading, drawdown control, position sizing, and cloud execution without MT4/MT5 or VPS servers.
Return ONLY valid JSON in this exact format:
{
  "topics": [
    {
      "keyword": "target search phrase",
      "slug": "url-friendly-slug",
      "angle": "Compelling editorial angle for gold traders",
      "anchorText": "natural internal link anchor phrase"
    }
  ]
}`;

  const userPrompt = `Avoid duplicating any of these existing topics:\n${existingKeywords.slice(-40).join('\n')}`;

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
        max_tokens: 2048,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }]
      })
    });
    if (!res.ok) throw new Error(`Anthropic research error ${res.status}: ${await res.text()}`);
    const data = await res.json();
    const text = (data.content?.[0]?.text || '').replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    return JSON.parse(text).topics || [];
  }

  if (!OPENAI_API_KEY) {
    console.log('No API key configured for keyword refill; skipping.');
    return [];
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${OPENAI_API_KEY}`
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      temperature: 0.6,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    })
  });

  if (!res.ok) throw new Error(`OpenAI research error ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const parsed = JSON.parse(data.choices?.[0]?.message?.content || '{}');
  return parsed.topics || [];
}

async function run() {
  fs.mkdirSync(path.dirname(QUEUE_PATH), { recursive: true });
  const raw = fs.existsSync(QUEUE_PATH) ? JSON.parse(fs.readFileSync(QUEUE_PATH, 'utf8')) : [];
  const queue = Array.isArray(raw) ? raw : [];

  const queuedCount = queue.filter((t) => (t.status || 'queued') === 'queued').length;
  console.log(`Current queued topics: ${queuedCount}`);

  if (!FORCE_REFILL && queuedCount >= 3) {
    console.log('Queue has sufficient topics (>= 3). Skipping refill.');
    return;
  }

  const existingKeywords = queue
    .map((t) => String(t?.keyword || t?.topic || t?.title || '').toLowerCase().trim())
    .filter(Boolean);

  const generated = await generateNewTopics(existingKeywords);
  const seen = new Set(existingKeywords);
  let added = 0;

  for (const item of generated) {
    const kw = String(item?.keyword || item?.topic || item?.title || '').trim();
    if (!kw || seen.has(kw.toLowerCase())) continue;
    seen.add(kw.toLowerCase());
    queue.push({
      keyword: kw,
      slug: slugify(item.slug || kw),
      angle: item.angle || kw,
      anchorText: item.anchorText || kw,
      status: 'queued'
    });
    added++;
  }

  fs.writeFileSync(QUEUE_PATH, JSON.stringify(queue, null, 2) + '\n', 'utf8');
  console.log(`Added ${added} new SEO topics to data/topic-queue.json.`);
}

run().catch((err) => {
  console.error('Research refill failed:', err);
  process.exit(1);
});