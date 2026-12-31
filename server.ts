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

app.get('/api/places-suggest', async (req, res) => {
  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const mode = req.query.mode === 'address' ? 'address' : 'area';

  if (rawQuery.length < 2 || rawQuery.length > 140) {
    return res.json({ suggestions: [] });
  }

  const formatPhotonFeature = (feature: any): string | null => {
    const p = feature?.properties;
    if (!p || typeof p !== 'object') return null;
    if (mode === 'address') {
      const streetLine = [p.housenumber, p.street].filter(Boolean).join(' ').trim();
      const parts = [
        p.name && p.name !== p.street ? p.name : '',
        streetLine,
        p.district || p.suburb || '',
        p.city || p.town || p.village || p.county || '',
        p.state || '',
        p.country || '',
      ]
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .filter(Boolean);
      const unique = Array.from(new Set(parts));
      return unique.length > 0 ? unique.join(', ') : null;
    }

    const parts = [
      p.name || p.district || p.suburb || '',
      p.city || p.town || p.village || '',
      p.state || '',
      p.country || '',
    ]
      .map((v) => (typeof v === 'string' ? v.trim() : ''))
      .filter(Boolean);
    const unique = Array.from(new Set(parts));
    return unique.length > 0 ? unique.join(', ') : null;
  };

  const fetchWithTimeout = async (url: string, headers?: Record<string, string>) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetch(url, { signal: controller.signal, headers });
      if (!resp.ok) return null;
      return await resp.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  // Primary: Photon (fast type-ahead autocomplete built on OpenStreetMap)
  const photonUrl = new URL('https://photon.komoot.io/api/');
  photonUrl.searchParams.set('q', rawQuery);
  photonUrl.searchParams.set('limit', '6');
  photonUrl.searchParams.set('lang', 'en');
  if (mode === 'area') {
    photonUrl.searchParams.set('osm_tag', 'place');
  }

  let suggestions: string[] = [];
  const photonData = await fetchWithTimeout(photonUrl.toString(), {
    'User-Agent': 'CasuallyApp/1.0',
    Accept: 'application/json',
  });
  if (Array.isArray(photonData?.features)) {
    const seen = new Set<string>();
    for (const f of photonData.features) {
      const label = formatPhotonFeature(f);
      if (label && !seen.has(label.toLowerCase())) {
        seen.add(label.toLowerCase());
        suggestions.push(label);
      }
    }
  }

  // Retry Photon without osm_tag filter if area query returned no hits (e.g., neighborhoods/suburbs)
  if (suggestions.length === 0 && mode === 'area') {
    const broadUrl = new URL('https://photon.komoot.io/api/');
    broadUrl.searchParams.set('q', rawQuery);
    broadUrl.searchParams.set('limit', '6');
    broadUrl.searchParams.set('lang', 'en');
    const broadData = await fetchWithTimeout(broadUrl.toString(), {
      'User-Agent': 'CasuallyApp/1.0',
      Accept: 'application/json',
    });
    if (Array.isArray(broadData?.features)) {
      const seen = new Set<string>();
      for (const f of broadData.features) {
        const label = formatPhotonFeature(f);
        if (label && !seen.has(label.toLowerCase())) {
          seen.add(label.toLowerCase());
          suggestions.push(label);
        }
      }
    }
  }

  // Fallback: OpenStreetMap Nominatim
  if (suggestions.length === 0) {
    const nomUrl = new URL('https://nominatim.openstreetmap.org/search');
    nomUrl.searchParams.set('format', 'jsonv2');
    nomUrl.searchParams.set('q', rawQuery);
    nomUrl.searchParams.set('limit', '6');
    nomUrl.searchParams.set('addressdetails', '1');
    const nomData = await fetchWithTimeout(nomUrl.toString(), {
      'User-Agent': 'CasuallyApp/1.0',
      Accept: 'application/json',
    });
    if (Array.isArray(nomData)) {
      const seen = new Set<string>();
      for (const item of nomData) {
        const label = typeof item?.display_name === 'string' ? item.display_name.trim() : '';
        if (label && !seen.has(label.toLowerCase())) {
          seen.add(label.toLowerCase());
          suggestions.push(label);
        }
      }
    }
  }

  return res.json({ suggestions: suggestions.slice(0, 6) });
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
