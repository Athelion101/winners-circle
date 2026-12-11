import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const QUEUE_FILE = path.join(ROOT, 'data', 'topic-queue.json');
const LINKS_FILE = path.join(ROOT, 'data', 'internal-links.json');

const SEED_NICHES = [
  'cloud automated gold XAUUSD trading without VPS or MT4/MT5',
  'gold trading risk management, 2% daily loss limits, and 20% drawdown control',
  'why single-position breakout strategies outperform grid and martingale bots',
  'automated trading psychology, letting winners run, and avoiding early manual exits',
  'multi-timeframe trend filtering and ATR stop-loss placement on XAUUSD 15m',
  'safe cryptocurrency funding and test transfers for trading accounts'
];

async function callLLM(prompt) {
  if (process.env.OPENAI_API_KEY) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        response_format: { type: 'json_object' },
        temperature: 0.5,
        messages: [
          {
            role: 'system',
            content:
              'You are a Technical SEO Strategist for Winners Circle (winnerscircle.gold), developed by Aethelion Group Inc. Return valid JSON only.'
          },
          { role: 'user', content: prompt }
        ]
      })
    });
    if (!res.ok) throw new Error(`OpenAI research error: ${res.status} ${await res.text()}`);
    const data = await res.json();
    return JSON.parse(data.choices[0].message.content);
  }

  if (process.env.ANTHROPIC_API_KEY) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 1500,
        temperature: 0.5,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    if (!res.ok) throw new Error(`Anthropic research error: ${res.status} ${await res.text()}`);
    const data = await res.json();
    const text = data.content[0].text.replace(/```json|```/g, '').trim();
    return JSON.parse(text);
  }

  throw new Error('Missing OPENAI_API_KEY or ANTHROPIC_API_KEY in environment.');
}

async function run() {
  const queue = fs.existsSync(QUEUE_FILE)
    ? JSON.parse(fs.readFileSync(QUEUE_FILE, 'utf8'))
    : [];
  const existingLinks = fs.existsSync(LINKS_FILE)
    ? JSON.parse(fs.readFileSync(LINKS_FILE, 'utf8'))
    : [];

  const pendingCount = queue.filter((t) => t.status === 'pending').length;
  if (pendingCount >= 5) {
    console.log(`Queue healthy (${pendingCount} pending topics). Skipping keyword expansion.`);
    return;
  }

  const existingTitles = [
    ...queue.map((t) => t.title.toLowerCase()),
    ...existingLinks.map((l) => l.title.toLowerCase())
  ];
  const existingKeywords = queue.map((t) => t.keyword.toLowerCase());

  const prompt = `Generate 8 new, low-competition, high-intent long-tail SEO blog topics for Winners Circle (winnerscircle.gold), an educational portal and cloud automated Gold (XAU/USD) strategy brand developed by Aethelion Group Inc. (strategy: NexusZone Breakout on AlgoBars platform with TradeXN broker; $2,000 min capital, 0.01 lot per $2,000, 2% daily loss cap, 20% max drawdown, $0 sponsored via code KEEPITSIMPLE or $29/mo Founders plan).

Seed niches:
${SEED_NICHES.map((s) => `- ${s}`).join('\n')}

Avoid duplicating any of these existing titles or keywords:
${existingTitles.slice(-30).join(' | ')}

Return JSON in exact format:
{
  "topics": [
    {
      "keyword": "lowercase long tail keyword phrase",
      "title": "Compelling SEO Title Under 60 Chars",
      "intent": "informational"
    }
  ]
}`;

  const result = await callLLM(prompt);
  const candidates = Array.isArray(result.topics) ? result.topics : [];

  let added = 0;
  for (const item of candidates) {
    if (!item.keyword || !item.title) continue;
    const kwLower = item.keyword.toLowerCase().trim();
    const titleLower = item.title.toLowerCase().trim();
    if (existingKeywords.includes(kwLower) || existingTitles.includes(titleLower)) continue;

    queue.push({
      id: `topic-${Date.now()}-${added + 1}`,
      keyword: kwLower,
      title: item.title.trim(),
      intent: item.intent || 'informational',
      status: 'pending',
      createdAt: new Date().toISOString()
    });
    existingKeywords.push(kwLower);
    existingTitles.push(titleLower);
    added++;
  }

  fs.writeFileSync(QUEUE_FILE, JSON.stringify(queue, null, 2));
  console.log(`Added ${added} new deduplicated topics to queue.`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
