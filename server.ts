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
