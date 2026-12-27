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

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n >= 32 && n <= 126 ? String.fromCharCode(n) : ' ';
    });
}

function stripHtmlToText(raw: unknown, maxLen = 900): string {
  if (typeof raw !== 'string') return '';
  const withoutScripts = raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const spaced = withoutScripts
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6])\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ');
  const cleaned = decodeBasicEntities(spaced)
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen).trim()}…` : cleaned;
}

function sanitizeExternalUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

interface NormalizedImportedVacancy {
  externalId: string;
  source: 'Remotive' | 'Arbeitnow';
  title: string;
  organization: string;
  location: string;
  pay: string;
  description: string;
  applyUrl?: string;
  createdAt: string;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 10000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'NewGiGs-Vacancy-Importer/1.0',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

app.get('/api/import-vacancies', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  const rawSource = typeof req.query.source === 'string' ? req.query.source.toLowerCase() : 'all';
  const source = rawSource === 'remotive' || rawSource === 'arbeitnow' ? rawSource : 'all';
  const parsedLimit = Number(req.query.limit);
  const maxItems = Number.isFinite(parsedLimit)
    ? Math.max(1, Math.min(30, Math.round(parsedLimit)))
    : 20;

  const results: NormalizedImportedVacancy[] = [];
  const warnings: string[] = [];
  const lowerQ = rawQuery.toLowerCase();

  const tasks: Array<Promise<void>> = [];

  if (source === 'all' || source === 'remotive') {
    tasks.push(
      (async () => {
        try {
          const url = new URL('https://remotive.com/api/remote-jobs');
          if (rawQuery) url.searchParams.set('search', rawQuery);
          url.searchParams.set('limit', String(maxItems));
          const data = await fetchJsonWithTimeout(url.toString());
          const jobs = Array.isArray(data?.jobs) ? data.jobs : [];
          for (const job of jobs.slice(0, maxItems)) {
            const title = typeof job?.title === 'string' ? job.title.trim().slice(0, 180) : '';
            if (!title) continue;
            results.push({
              externalId: `remotive_${String(job?.id || title)}`,
              source: 'Remotive',
              title,
              organization:
                typeof job?.company_name === 'string' ? job.company_name.trim().slice(0, 140) : '',
              location:
                typeof job?.candidate_required_location === 'string' &&
                job.candidate_required_location.trim()
                  ? job.candidate_required_location.trim().slice(0, 140)
                  : 'Remote',
              pay: typeof job?.salary === 'string' ? job.salary.trim().slice(0, 80) : '',
              description: stripHtmlToText(job?.description, 750),
              applyUrl: sanitizeExternalUrl(job?.url),
              createdAt:
                typeof job?.publication_date === 'string' &&
                !Number.isNaN(new Date(job.publication_date).getTime())
                  ? new Date(job.publication_date).toISOString()
                  : new Date().toISOString(),
            });
          }
        } catch (err: any) {
          warnings.push(`Remotive feed unavailable (${err?.message || 'network error'}).`);
        }
      })()
    );
  }

  if (source === 'all' || source === 'arbeitnow') {
    tasks.push(
      (async () => {
        try {
          const data = await fetchJsonWithTimeout('https://www.arbeitnow.com/api/job-board-api');
          const jobs = Array.isArray(data?.data) ? data.data : [];
          let count = 0;
          for (const job of jobs) {
            if (count >= maxItems) break;
            const title = typeof job?.title === 'string' ? job.title.trim().slice(0, 180) : '';
            const organization =
              typeof job?.company_name === 'string' ? job.company_name.trim().slice(0, 140) : '';
            const location =
              typeof job?.location === 'string' && job.location.trim()
                ? job.location.trim().slice(0, 140)
                : job?.remote
                  ? 'Remote'
                  : '';
            const description = stripHtmlToText(job?.description, 750);
            if (!title) continue;
            if (
              lowerQ &&
              !title.toLowerCase().includes(lowerQ) &&
              !organization.toLowerCase().includes(lowerQ) &&
              !location.toLowerCase().includes(lowerQ) &&
              !description.toLowerCase().includes(lowerQ)
            ) {
              continue;
            }
            const createdTs =
              typeof job?.created_at === 'number' && Number.isFinite(job.created_at)
                ? new Date(job.created_at * 1000).toISOString()
                : new Date().toISOString();
            results.push({
              externalId: `arbeitnow_${String(job?.slug || title)}`,
              source: 'Arbeitnow',
              title,
              organization,
              location,
              pay: '',
              description,
              applyUrl: sanitizeExternalUrl(job?.url),
              createdAt: createdTs,
            });
            count++;
          }
        } catch (err: any) {
          warnings.push(`Arbeitnow feed unavailable (${err?.message || 'network error'}).`);
        }
      })()
    );
  }

  await Promise.all(tasks);
  results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return res.json({
    vacancies: results.slice(0, maxItems),
    warnings,
  });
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
