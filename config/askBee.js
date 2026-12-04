const model = 'gpt-6.1-terra';
const stop = new Set('como qual quais para pelo pela com uma dos das por que meu minha preciso posso pode esta fazer sobre quando onde'.split(' '));

function normalize(text) {
  return String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function words(text) {
  return normalize(text).split(' ').filter(word => word.length >= 3 && !stop.has(word));
}

function rank(question, articles, { uniqueBest = false, minScore = 2 } = {}) {
  const terms = new Set(words(question));
  const phraseText = ` ${normalize(question)} `;
  const ranked = articles.map(article => {
    const title = new Set(words(article.title));
    const body = new Set(words(article.content));
    const wordScore = [...terms].reduce((total, term) => total + (title.has(term) ? 3 : body.has(term) ? 1 : 0), 0);
    const phraseMatches = article.phrases?.some(phrase => phraseText.includes(` ${normalize(phrase)} `));
    const phraseScore = phraseMatches ? (article.phraseWeight ?? 4) : 0;
    const score = wordScore + phraseScore;
    return { article, score };
  }).filter(result => result.score >= minScore).sort((a, b) => b.score - a.score);
  if (uniqueBest && ranked[0]?.score === ranked[1]?.score) return [];
  return ranked.slice(0, 3).map(({ article }) => article);
}

async function reserve(db, web) {
  const column = web ? 'web_calls' : 'text_calls';
  const limit = web ? 100 : 300;
  const [result] = await db.query(`UPDATE askbee_fair_usage SET ${column} = ${column} + 1 WHERE id = 1 AND ${column} < ?`, [limit]);
  return result.affectedRows === 1;
}

async function generateOpenAI(input, web, key) {
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({ model, input, store: false, max_output_tokens: 450,
      ...(web ? { tools: [{ type: 'web_search', search_context_size: 'low' }], tool_choice: { type: 'web_search' }, max_tool_calls: 1 } : {}) })
  });
  if (!response.ok) throw new Error(`OpenAI HTTP ${response.status}`);
  const data = await response.json();
  const parts = (data.output || []).filter(item => item.type === 'message').flatMap(item => item.content || []).filter(part => part.type === 'output_text');
  const text = parts.map(part => part.text).join('\n').trim();
  const sources = new Map();
  for (const part of parts) {
    for (const citation of part.annotations || []) {
      if (citation.type === 'url_citation' && /^https?:\/\//i.test(citation.url)) sources.set(citation.url, citation.title || citation.url);
    }
  }
  return text ? { texto: text, fontes: [...sources].map(([url, titulo]) => ({ url, titulo })) } : null;
}

async function generateGemini(input, web, key) {
  const systemInstruction = input.filter(message => message.role === 'developer').map(message => ({ text: message.content }));
  const contents = input.filter(message => message.role === 'user').map(message => ({ role: 'user', parts: [{ text: message.content }] }));
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent', {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      systemInstruction: { parts: systemInstruction },
      contents,
      generationConfig: { maxOutputTokens: 450, thinkingConfig: { thinkingLevel: 'MINIMAL' } },
      ...(web ? { tools: [{ googleSearch: {} }] } : {})
    })
  });
  if (!response.ok) throw new Error(`Gemini HTTP ${response.status}`);
  const data = await response.json();
  const candidate = data.candidates?.[0];
  const texto = (candidate?.content?.parts || []).filter(part => !part.thought && typeof part.text === 'string').map(part => part.text).join('\n').trim();
  if (!texto) return null;
  const metadata = web ? candidate?.groundingMetadata : null;
  const sources = new Map();
  for (const { web: source } of metadata?.groundingChunks || []) {
    if (source?.uri && /^https?:\/\//i.test(source.uri)) sources.set(source.uri, source.title || source.uri);
  }
  return {
    texto,
    fontes: [...sources].map(([url, titulo]) => ({ url, titulo })),
    searchSuggestions: metadata?.searchEntryPoint?.renderedContent || null
  };
}

function webEnabled() {
  const provider = process.env.ASKBEE_PROVIDER || 'openai';
  if (provider === 'gemini') return Boolean(process.env.GEMINI_API_KEY) && process.env.ASKBEE_GEMINI_WEB === 'true';
  return provider === 'openai' && Boolean(process.env.OPENAI_API_KEY);
}

async function generate(db, input, web = false) {
  const provider = process.env.ASKBEE_PROVIDER || 'openai';
  if (provider === 'local' || (web && !webEnabled())) return null;
  if (provider !== 'gemini' && provider !== 'openai') throw new Error('Provedor AskBee inválido.');
  const key = provider === 'gemini' ? process.env.GEMINI_API_KEY : process.env.OPENAI_API_KEY;
  if (!key || !await reserve(db, web)) return null;
  return provider === 'gemini' ? generateGemini(input, web, key) : generateOpenAI(input, web, key);
}

module.exports = { rank, generate, webEnabled };
