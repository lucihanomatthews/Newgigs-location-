import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '2mb' }));

function getSupabaseServerConfig() {
  const rawUrl = (process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const publishableKey = (
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  if (!rawUrl || !publishableKey || publishableKey.startsWith('sb_secret_')) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return { baseUrl: parsed.origin, host: parsed.host, publishableKey };
  } catch {
    return null;
  }
}

app.get('/api/supabase-config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const config = getSupabaseServerConfig();
  if (!config) {
    return res.status(503).json({ error: 'Supabase is not configured on the server.' });
  }
  return res.json({ url: config.baseUrl, publishableKey: config.publishableKey });
});

function injectRuntimeSupabaseConfig(html: string): string {
  const config = getSupabaseServerConfig();
  if (!config) return html;
  const serialized = JSON.stringify({
    url: config.baseUrl,
    publishableKey: config.publishableKey,
  }).replace(/</g, '\\u003c');
  const scriptTag = `<script>window.__NEWGIGS_SUPABASE_CONFIG__=${serialized};</script>`;
  return html.includes('</head>') ? html.replace('</head>', `${scriptTag}</head>`) : `${scriptTag}${html}`;
}

function getSafeRedirectTo(req: express.Request, candidate: unknown): string | undefined {
  if (typeof candidate !== 'string' || !candidate.trim()) return undefined;
  try {
    const parsed = new URL(candidate.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    const reqHost = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
    if (reqHost && parsed.host === reqHost) {
      return parsed.origin;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

app.post('/api/supabase-auth/signup', async (req, res) => {
  const config = getSupabaseServerConfig();
  if (!config) {
    return res.status(503).json({ message: 'Authentication service is not configured on the server.' });
  }

  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: 'Please enter a valid email address.' });
  }
  if (password.length < 6 || password.length > 256) {
    return res.status(400).json({ message: 'Password must be at least 6 characters long.' });
  }

  const safeRedirect = getSafeRedirectTo(req, req.body?.emailRedirectTo);
  const targetUrl = new URL('/auth/v1/signup', config.baseUrl);
  if (safeRedirect) {
    targetUrl.searchParams.set('redirect_to', safeRedirect);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const upstream = await fetch(targetUrl.toString(), {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json;charset=UTF-8',
        apikey: config.publishableKey,
        Authorization: `Bearer ${config.publishableKey}`,
        'X-Supabase-Api-Version': '2024-01-01',
      },
      body: JSON.stringify({
        email,
        password,
        data: {},
        gotrue_meta_security: {},
      }),
    });

    const text = await upstream.text();
    let payload: any = {};
    try {
      payload = text ? JSON.parse(text) : {};
    } catch {
      payload = { message: text || `Upstream returned HTTP ${upstream.status}` };
    }
    return res.status(upstream.status).json(payload);
  } catch (err: any) {
    const msg = err?.name === 'AbortError'
      ? `Authentication request to ${config.host} timed out.`
      : `Server could not reach ${config.host}: ${err?.message || 'network error'}`;
    return res.status(502).json({ message: msg });
  } finally {
    clearTimeout(timer);
  }
});

app.post('/api/supabase-auth/signin', async (req, res) => {
  const config = getSupabaseServerConfig();
  if (!config) {
    return res.status(503).json({ message: 'Authentication service is not configured on the server.' });
  }

  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || email.length > 254 || !password || password.length > 256) {
    return res.status(400).json({ message: 'Please enter a valid email and password.' });
  }

  const targetUrl = new URL('/auth/v1/token', config.baseUrl);
  targetUrl.searchParams.set('grant_type', 'password');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const upstream = await fetch(targetUrl.toString(), {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json;charset=UTF-8',
        apikey: config.publishableKey,
        Authorization: `Bearer ${config.publishableKey}`,
        'X-Supabase-Api-Version': '2024-01-01',
      },
      body: JSON.stringify({ email, password }),
    });

    const text = await upstream.text();
    let payload: any = {};
    try {
      payload = text ? JSON.parse(text) : {};
    } catch {
      payload = { message: text || `Upstream returned HTTP ${upstream.status}` };
    }
    return res.status(upstream.status).json(payload);
  } catch (err: any) {
    const msg = err?.name === 'AbortError'
      ? `Authentication request to ${config.host} timed out.`
      : `Server could not reach ${config.host}: ${err?.message || 'network error'}`;
    return res.status(502).json({ message: msg });
  } finally {
    clearTimeout(timer);
  }
});

const placesCache = new Map<string, { ts: number; suggestions: string[] }>();
const PLACES_CACHE_TTL_MS = 10 * 60 * 1000;
const PLACES_CACHE_MAX = 500;

function formatNominatimItem(item: any, mode: 'area' | 'address'): string | null {
  const addr = item?.address && typeof item.address === 'object' ? item.address : null;
  if (addr) {
    if (mode === 'address') {
      const streetLine = [addr.house_number, addr.road || addr.pedestrian || addr.footway]
        .filter((v) => typeof v === 'string' && v.trim())
        .join(' ')
        .trim();
      const parts = [
        item?.name && item.name !== addr.road ? item.name : '',
        streetLine,
        addr.suburb || addr.neighbourhood || addr.quarter || '',
        addr.city || addr.town || addr.village || addr.municipality || '',
        addr.state || '',
        addr.country || '',
      ]
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .filter(Boolean);
      const unique = Array.from(new Set(parts));
      if (unique.length > 0) return unique.join(', ');
    } else {
      const primary =
        addr.suburb ||
        addr.neighbourhood ||
        addr.quarter ||
        addr.city ||
        addr.town ||
        addr.village ||
        addr.municipality ||
        (typeof item?.name === 'string' ? item.name : '') ||
        addr.county ||
        '';
      const cityPart =
        addr.city || addr.town || addr.village || addr.municipality || '';
      const parts = [primary, cityPart, addr.state || '', addr.country || '']
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .filter(Boolean);
      const unique = Array.from(new Set(parts));
      if (unique.length > 0) return unique.join(', ');
    }
  }
  const fallback = typeof item?.display_name === 'string' ? item.display_name.trim() : '';
  return fallback || null;
}

function formatOpenMeteoItem(r: any): string | null {
  if (!r || typeof r !== 'object') return null;
  const parts = [r.name, r.admin1, r.country]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean);
  const unique = Array.from(new Set(parts));
  return unique.length > 0 ? unique.join(', ') : null;
}

function dedupeSuggestions(items: Array<string | null>, limit = 6): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const label = raw?.trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(label);
    if (out.length >= limit) break;
  }
  return out;
}

async function fetchJsonWithTimeout(url: string, headers?: Record<string, string>, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal, headers });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

app.get('/api/places-suggest', async (req, res) => {
  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const mode: 'area' | 'address' = req.query.mode === 'address' ? 'address' : 'area';

  if (rawQuery.length < 2 || rawQuery.length > 140) {
    return res.json({ suggestions: [] });
  }

  const cacheKey = `${mode}:${rawQuery.toLowerCase()}`;
  const cached = placesCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < PLACES_CACHE_TTL_MS) {
    return res.json({ suggestions: cached.suggestions });
  }

  const osmHeaders = {
    'User-Agent': 'CasuallyApp/1.0 (location-autocomplete)',
    Accept: 'application/json',
  };

  let suggestions: string[] = [];

  if (mode === 'area') {
    const omUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
    omUrl.searchParams.set('name', rawQuery);
    omUrl.searchParams.set('count', '8');
    omUrl.searchParams.set('language', 'en');
    omUrl.searchParams.set('format', 'json');

    const nomUrl = new URL('https://nominatim.openstreetmap.org/search');
    nomUrl.searchParams.set('format', 'jsonv2');
    nomUrl.searchParams.set('q', rawQuery);
    nomUrl.searchParams.set('limit', '6');
    nomUrl.searchParams.set('addressdetails', '1');
    nomUrl.searchParams.set('accept-language', 'en');

    // Run free prefix autocomplete and OpenStreetMap Nominatim together for complete, fast area coverage
    const [omData, nomData] = await Promise.all([
      fetchJsonWithTimeout(omUrl.toString(), { Accept: 'application/json' }),
      fetchJsonWithTimeout(nomUrl.toString(), osmHeaders),
    ]);

    const omLabels = Array.isArray(omData?.results)
      ? omData.results.map(formatOpenMeteoItem)
      : [];
    const nomLabels = Array.isArray(nomData)
      ? nomData.map((item: any) => formatNominatimItem(item, 'area'))
      : [];

    const qLower = rawQuery.toLowerCase();
    const combined = dedupeSuggestions([...omLabels, ...nomLabels], 12);
    combined.sort((a, b) => {
      const aStarts = a.toLowerCase().startsWith(qLower) ? 0 : 1;
      const bStarts = b.toLowerCase().startsWith(qLower) ? 0 : 1;
      return aStarts - bStarts;
    });
    suggestions = combined.slice(0, 6);
  } else {
    const nomUrl = new URL('https://nominatim.openstreetmap.org/search');
    nomUrl.searchParams.set('format', 'jsonv2');
    nomUrl.searchParams.set('q', rawQuery);
    nomUrl.searchParams.set('limit', '6');
    nomUrl.searchParams.set('addressdetails', '1');
    nomUrl.searchParams.set('accept-language', 'en');

    const nomData = await fetchJsonWithTimeout(nomUrl.toString(), osmHeaders);
    const nomLabels = Array.isArray(nomData)
      ? nomData.map((item: any) => formatNominatimItem(item, 'address'))
      : [];
    suggestions = dedupeSuggestions(nomLabels, 6);
  }

  if (suggestions.length > 0) {
    if (placesCache.size >= PLACES_CACHE_MAX) {
      const firstKey = placesCache.keys().next().value;
      if (firstKey) placesCache.delete(firstKey);
    }
    placesCache.set(cacheKey, { ts: Date.now(), suggestions });
  }

  return res.json({ suggestions });
});

const countryIpCache = new Map<string, { ts: number; countryCode: string | null }>();
const COUNTRY_CACHE_TTL_MS = 30 * 60 * 1000;

function isPrivateOrLoopbackIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/, '').trim();
  if (!clean) return true;
  if (clean === '::1' || clean === '127.0.0.1' || clean === 'localhost') return true;
  if (clean.startsWith('10.') || clean.startsWith('192.168.') || clean.startsWith('169.254.')) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(clean)) return true;
  if (clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80:')) return true;
  return false;
}

app.get('/api/user-country', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  const headerCountry = [
    req.get('x-appengine-country'),
    req.get('cf-ipcountry'),
    req.get('x-vercel-ip-country'),
    req.get('x-country-code'),
  ]
    .map((v) => (typeof v === 'string' ? v.trim().toUpperCase() : ''))
    .find((v) => /^[A-Z]{2}$/.test(v) && v !== 'XX' && v !== 'ZZ');

  if (headerCountry) {
    return res.json({ countryCode: headerCountry });
  }

  const forwarded = String(req.get('x-forwarded-for') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const candidateIp =
    forwarded.find((ip) => !isPrivateOrLoopbackIp(ip)) ||
    (typeof req.socket?.remoteAddress === 'string' ? req.socket.remoteAddress : '');

  const cleanIp = candidateIp.replace(/^::ffff:/, '').trim();
  if (!cleanIp || isPrivateOrLoopbackIp(cleanIp)) {
    return res.json({ countryCode: null });
  }

  const cached = countryIpCache.get(cleanIp);
  if (cached && Date.now() - cached.ts < COUNTRY_CACHE_TTL_MS) {
    return res.json({ countryCode: cached.countryCode });
  }

  const data = await fetchJsonWithTimeout(
    `https://get.geojs.io/v1/ip/country/${encodeURIComponent(cleanIp)}.json`,
    { Accept: 'application/json' },
    2500
  );
  const rawCode = typeof data?.country === 'string' ? data.country.trim().toUpperCase() : '';
  const countryCode = /^[A-Z]{2}$/.test(rawCode) && rawCode !== 'XX' ? rawCode : null;

  if (countryIpCache.size > 500) {
    const firstKey = countryIpCache.keys().next().value;
    if (firstKey) countryIpCache.delete(firstKey);
  }
  countryIpCache.set(cleanIp, { ts: Date.now(), countryCode });
  return res.json({ countryCode });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    const indexPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      try {
        const html = fs.readFileSync(indexPath, 'utf8');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        return res.send(injectRuntimeSupabaseConfig(html));
      } catch {
        return res.sendFile(indexPath);
      }
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
