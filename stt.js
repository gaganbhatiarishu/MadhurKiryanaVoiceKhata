/* Speech-to-text through any OpenAI-compatible /audio/transcriptions API (default: Groq Whisper).
   The API key stays on the server. */
const MAX_BYTES = 4 * 1024 * 1024;
const PROMPT = 'Shop bill in Hindi, Hinglish or English. Write numbers as digits. ' +
  'chawal, aata, chini, tel, dal, nariyal, chai, samosa, biscuit, kilo, gram, litre, rupaye, rupees.';
const EXT = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/mpeg': 'mp3' };

const key = () => process.env.STT_API_KEY || process.env.GROQ_API_KEY || '';

async function callApi(audio, type, language) {
  const base = process.env.STT_BASE_URL || 'https://api.groq.com/openai/v1';
  const mime = String(type || 'audio/webm').split(';')[0];
  const form = new FormData();
  form.append('file', new Blob([audio], { type: mime }), 'speech.' + (EXT[mime] || 'webm'));
  form.append('model', process.env.STT_MODEL || 'whisper-large-v3');
  form.append('response_format', 'verbose_json');
  form.append('temperature', '0');
  form.append('prompt', PROMPT);
  if (language) form.append('language', language);
  const r = await fetch(base + '/audio/transcriptions', {
    method: 'POST', headers: { Authorization: 'Bearer ' + key() }, body: form,
    signal: AbortSignal.timeout(45000)
  });
  if (!r.ok) {
    console.error('STT error', r.status, (await r.text()).slice(0, 300));
    const e = new Error(r.status === 429 ? 'Speech service limit reached. Try again in a minute.'
      : r.status === 401 ? 'Speech API key is wrong. Check the server settings.'
      : 'Speech service error. Please try again.');
    e.status = 502; throw e;
  }
  return r.json();
}

async function transcribe(audio, type, language) {
  let data = await callApi(audio, type, language);
  // Whisper sometimes writes spoken Hindi in Urdu script: ask again for Hindi.
  if (!language && /[\u0600-\u06FF]/.test(data.text || '')) data = await callApi(audio, type, 'hi');
  const seg = data.segments || [];
  const silent = seg.length > 0 && seg.every(s => s.no_speech_prob > 0.6 && s.avg_logprob < -0.7);
  return {
    text: silent ? '' : (data.text || '').trim(),
    lowConfidence: seg.some(s => s.avg_logprob < -0.7 || s.no_speech_prob > 0.6)
  };
}

function readBody(req) {
  if (Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
  return new Promise((resolve, reject) => {
    const parts = []; let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size <= MAX_BYTES) parts.push(c);
    });
    req.on('end', () => size > MAX_BYTES
      ? reject(Object.assign(new Error('Recording is too long.'), { status: 413 }))
      : resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}

async function handler(req, res) {
  const send = (status, body) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  };
  try {
    if (req.method === 'GET') return send(200, { configured: !!key(), pinRequired: !!process.env.APP_PIN });
    if (req.method !== 'POST') return send(405, { error: 'Method not allowed' });
    if (!key()) return send(503, { error: 'Speech API key is not set on the server.' });
    if (process.env.APP_PIN && req.headers['x-app-pin'] !== process.env.APP_PIN) return send(401, { error: 'Wrong app PIN.' });
    const audio = await readBody(req);
    if (audio.length > MAX_BYTES) return send(413, { error: 'Recording is too long.' });
    if (audio.length < 1000) return send(400, { error: 'No sound recorded. Please try again.' });
    const lang = ['hi', 'en'].includes(req.headers['x-language']) ? req.headers['x-language'] : '';
    send(200, await transcribe(audio, req.headers['x-audio-type'], lang));
  } catch (e) {
    console.error(e.message);
    send(e.status || 500, { error: e.status ? e.message : 'Could not convert speech. Check the connection and try again.' });
  }
}

module.exports = { handler, transcribe };
