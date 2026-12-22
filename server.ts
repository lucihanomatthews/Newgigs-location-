import 'dotenv/config';
import express from 'express';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '10mb' }));

// Initialize SQLite Database
const db = new Database(path.join(__dirname, 'timegig_storage.db'));

// Create Tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users_subscription (
    userId TEXT PRIMARY KEY,
    email TEXT,
    status TEXT DEFAULT 'active', -- 'active', 'suspended', 'grace', 'expired'
    paidUntil TEXT,
    graceUntil TEXT,
    updatedAt TEXT
  );

  CREATE TABLE IF NOT EXISTS image_storage (
    id TEXT PRIMARY KEY,
    userId TEXT,
    imageType TEXT, -- 'profile', 'selfie', 'permitted', 'id_verification'
    imageUrl TEXT,
    status TEXT DEFAULT 'active', -- 'active', 'suspended', 'deleted'
    suspendedAt TEXT,
    deletedAt TEXT,
    protected INTEGER DEFAULT 0 -- 1 for ID verification docs requiring admin approval
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId TEXT,
    action TEXT, -- 'SUSPEND', 'RESTORE', 'DELETE', 'RENEW', 'PAYMENT_FAIL', 'ADMIN_APPROVE_DELETE'
    details TEXT,
    createdAt TEXT
  );
`);

// Helper for audit logging
function logAudit(userId: string, action: string, details: string) {
  const stmt = db.prepare('INSERT INTO audit_logs (userId, action, details, createdAt) VALUES (?, ?, ?, ?)');
  stmt.run(userId || 'system', action, details, new Date().toISOString());
  console.log(`[Audit] [${action}] User: ${userId} - ${details}`);
}

// Scheduled Background Job: Check Subscriptions, Grace Periods, and Image Suspension/Deletion
function runSubscriptionMaintenanceJob() {
  const now = new Date();
  const users = db.prepare('SELECT * FROM users_subscription').all() as any[];

  for (const user of users) {
    if (!user.paidUntil) continue;
    const paidUntilDate = new Date(user.paidUntil);
    const graceUntilDate = user.graceUntil ? new Date(user.graceUntil) : new Date(paidUntilDate.getTime() + 30 * 24 * 60 * 60 * 1000);

    if (now > graceUntilDate && user.status !== 'expired') {
      // Grace period expired without payment -> Permanently delete subscription-protected images
      db.prepare("UPDATE users_subscription SET status = 'expired', updatedAt = ? WHERE userId = ?")
        .run(now.toISOString(), user.userId);

      // Delete unprotected images (profile, selfie, permitted), NEVER delete ID verification documents (protected = 1) without admin approval
      const imagesToDelete = db.prepare("SELECT * FROM image_storage WHERE userId = ? AND status != 'deleted' AND protected = 0").all(user.userId) as any[];
      for (const img of imagesToDelete) {
        db.prepare("UPDATE image_storage SET status = 'deleted', deletedAt = ? WHERE id = ?").run(now.toISOString(), img.id);
      }
      logAudit(user.userId, 'DELETE', `Grace period expired (30 days). Permanently deleted ${imagesToDelete.length} unprotected subscription images. ID verification documents retained.`);
    } else if (now > paidUntilDate && now <= graceUntilDate && user.status === 'active') {
      // Payment failed or expired, entering 30-day grace period
      db.prepare("UPDATE users_subscription SET status = 'grace', graceUntil = ?, updatedAt = ? WHERE userId = ?")
        .run(graceUntilDate.toISOString(), now.toISOString(), user.userId);

      // Suspend access to subscription-protected images (do not delete yet)
      db.prepare("UPDATE image_storage SET status = 'suspended', suspendedAt = ? WHERE userId = ? AND status = 'active' AND protected = 0")
        .run(now.toISOString(), user.userId);
      logAudit(user.userId, 'SUSPEND', 'Subscription expired/payment failed. Entered 30-day grace period. Image access suspended.');
    }
  }
}

// Run maintenance job every 60 seconds
setInterval(runSubscriptionMaintenanceJob, 60000);

// API Routes
app.get('/api/subscription/:userId', (req, res) => {
  const { userId } = req.params;
  let sub = db.prepare('SELECT * FROM users_subscription WHERE userId = ?').get(userId) as any;
  if (!sub) {
    // Default initial active subscription for new users
    const now = new Date();
    const paidUntil = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO users_subscription (userId, email, status, paidUntil, updatedAt) VALUES (?, ?, ?, ?, ?)')
      .run(userId, req.query.email || '', 'active', paidUntil, now.toISOString());
    sub = db.prepare('SELECT * FROM users_subscription WHERE userId = ?').get(userId);
  }
  const images = db.prepare('SELECT * FROM image_storage WHERE userId = ?').all(userId);
  res.json({ subscription: sub, images });
});

app.post('/api/subscription/update', (req, res) => {
  const { userId, email, status, paidUntil } = req.body;
  if (!userId) return res.status(400).json({ error: 'userId required' });

  const now = new Date().toISOString();
  const existing = db.prepare('SELECT * FROM users_subscription WHERE userId = ?').get(userId) as any;

  if (!existing) {
    const defaultPaid = paidUntil || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const graceUntil = new Date(new Date(defaultPaid).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO users_subscription (userId, email, status, paidUntil, graceUntil, updatedAt) VALUES (?, ?, ?, ?, ?, ?)')
      .run(userId, email || '', status || 'active', defaultPaid, graceUntil, now);
    logAudit(userId, 'RENEW', 'New subscription created.');
  } else {
    const newStatus = status || existing.status;
    const newPaidUntil = paidUntil || existing.paidUntil;
    const graceUntil = new Date(new Date(newPaidUntil).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

    db.prepare('UPDATE users_subscription SET email = ?, status = ?, paidUntil = ?, graceUntil = ?, updatedAt = ? WHERE userId = ?')
      .run(email || existing.email, newStatus, newPaidUntil, graceUntil, now, userId);

    if (newStatus === 'active') {
      // Automatically restore image access if renewed during grace period
      db.prepare("UPDATE image_storage SET status = 'active', suspendedAt = NULL WHERE userId = ? AND status = 'suspended'")
        .run(userId);
      logAudit(userId, 'RESTORE', 'Subscription renewed. Image access automatically restored.');
    } else if (newStatus === 'suspended' || newStatus === 'grace') {
      db.prepare("UPDATE image_storage SET status = 'suspended', suspendedAt = ? WHERE userId = ? AND status = 'active' AND protected = 0")
        .run(now, userId);
      logAudit(userId, 'SUSPEND', 'Subscription payment failed / suspended manually.');
    }
  }

  const updatedSub = db.prepare('SELECT * FROM users_subscription WHERE userId = ?').get(userId);
  const images = db.prepare('SELECT * FROM image_storage WHERE userId = ?').all(userId);
  res.json({ success: true, subscription: updatedSub, images });
});

// Register or update user images
app.post('/api/images/register', (req, res) => {
  const { id, userId, imageType, imageUrl, protected: isProtected } = req.body;
  if (!userId || !imageUrl) return res.status(400).json({ error: 'userId and imageUrl required' });

  const sub = db.prepare('SELECT * FROM users_subscription WHERE userId = ?').get(userId) as any;
  const imgStatus = (sub && sub.status === 'active') ? 'active' : 'suspended';
  const imageId = id || `img_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  db.prepare(`
    INSERT INTO image_storage (id, userId, imageType, imageUrl, status, protected)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET imageUrl = ?, status = ?, protected = ?
  `).run(imageId, userId, imageType || 'profile', imageUrl, imgStatus, isProtected ? 1 : 0, imageUrl, imgStatus, isProtected ? 1 : 0);

  res.json({ success: true, imageId, status: imgStatus });
});

// Enforce backend subscription check for image access
app.get('/api/images/:userId', (req, res) => {
  const { userId } = req.params;
  const sub = db.prepare('SELECT * FROM users_subscription WHERE userId = ?').get(userId) as any;
  const isActive = sub && sub.status === 'active';

  const images = db.prepare('SELECT * FROM image_storage WHERE userId = ?').all(userId) as any[];

  // If subscription is not active, return images with access restricted (except protected ID docs which remain securely stored)
  const processedImages = images.map(img => {
    if (img.protected === 1) {
      return { ...img, accessAllowed: true, note: 'ID verification document securely retained under legal requirement' };
    }
    return {
      ...img,
      accessAllowed: isActive && img.status === 'active',
      imageUrl: (isActive && img.status === 'active') ? img.imageUrl : null // Mask URL if subscription suspended/expired
    };
  });

  res.json({ isActive, subscription: sub, images: processedImages });
});

// Admin endpoints
app.get('/api/admin/storage-status', (req, res) => {
  const subscriptions = db.prepare('SELECT * FROM users_subscription').all();
  const images = db.prepare('SELECT * FROM image_storage').all();
  const logs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100').all();
  res.json({ subscriptions, images, logs });
});

app.post('/api/admin/approve-deletion', (req, res) => {
  const { imageId, adminUserId, reason } = req.body;
  if (!imageId) return res.status(400).json({ error: 'imageId required' });

  const img = db.prepare('SELECT * FROM image_storage WHERE id = ?').get(imageId) as any;
  if (!img) return res.status(404).json({ error: 'Image not found' });

  db.prepare("UPDATE image_storage SET status = 'deleted', deletedAt = ? WHERE id = ?")
    .run(new Date().toISOString(), imageId);

  logAudit(adminUserId || 'admin', 'ADMIN_APPROVE_DELETE', `Authorized admin approval to delete protected image ID ${imageId} (${img.imageType}). Reason: ${reason || 'Admin authorized'}`);
  res.json({ success: true, message: 'Protected image successfully deleted with Admin authorization.' });
});

app.get('/api/admin/audit-logs', (req, res) => {
  const logs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 200').all();
  res.json({ logs });
});

// In-memory cache for location search to prevent external 429 rate limit errors
const geocodeCache = new Map<string, { results: any[]; failed: boolean; timestamp: number }>();

// Location autocomplete proxy (avoids browser CORS/referrer/User-Agent blocks)
app.get('/api/geocode/suggest', async (req, res) => {
  const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (rawQ.length < 2 || rawQ.length > 200) {
    return res.json({ results: [], failed: false });
  }

  const cacheKey = rawQ.toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 1000 * 60 * 30) {
    return res.json({ results: cached.results, failed: cached.failed });
  }

  const latNum = typeof req.query.lat === 'string' ? Number(req.query.lat) : NaN;
  const lonNum = typeof req.query.lon === 'string' ? Number(req.query.lon) : NaN;
  const hasBias = Number.isFinite(latNum) && Number.isFinite(lonNum) && Math.abs(latNum) <= 90 && Math.abs(lonNum) <= 180;

  const normalize = (items: any[]) => {
    const seen = new Set<string>();
    const out: any[] = [];
    for (const item of items) {
      const display_name = String(item.display_name || '').trim();
      const lat = Number(item.lat);
      const lon = Number(item.lon);
      if (!display_name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const key = display_name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const parts = display_name.split(',').map((p: string) => p.trim()).filter(Boolean);
      out.push({
        display_name,
        primary: String(item.primary || parts[0] || display_name),
        secondary: String(item.secondary || parts.slice(1).join(', ')),
        lat,
        lon,
        address: item.address || undefined
      });
      if (out.length >= 6) break;
    }
    return out;
  };

  const fetchWithTimeout = async (url: string, headers: Record<string, string> = {}) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      return await fetch(url, { signal: controller.signal, headers });
    } finally {
      clearTimeout(timer);
    }
  };

  let anyProviderSucceeded = false;

  const searchOnce = async (qText: string): Promise<any[]> => {
    // 1. Photon (OSM autocomplete)
    try {
      const bias = hasBias ? `&lat=${encodeURIComponent(String(latNum))}&lon=${encodeURIComponent(String(lonNum))}` : '';
      const r = await fetchWithTimeout(
        `https://photon.komoot.io/api/?q=${encodeURIComponent(qText)}&limit=6${bias}`,
        { 'User-Agent': 'NewGiGsLocator/1.0' }
      );
      if (r.ok) {
        anyProviderSucceeded = true;
        const data = await r.json() as any;
        if (Array.isArray(data?.features) && data.features.length > 0) {
          const mapped = normalize(
            data.features.map((f: any) => {
              const p = f?.properties || {};
              const coords = Array.isArray(f?.geometry?.coordinates) ? f.geometry.coordinates : [];
              const streetPart = [p.housenumber, p.street].filter(Boolean).join(' ').trim();
              const primary = p.name || streetPart || p.city || p.district || p.state || '';
              const secondaryParts = [
                p.name && streetPart ? streetPart : '',
                p.district && p.district !== primary ? p.district : '',
                p.city && p.city !== primary ? p.city : '',
                p.state && p.state !== primary ? p.state : '',
                p.postcode || '',
                p.country && p.country !== primary ? p.country : ''
              ].filter(Boolean);
              const secondary = Array.from(new Set(secondaryParts)).join(', ');
              const display_name = [primary, secondary].filter(Boolean).join(', ');
              return {
                display_name,
                primary,
                secondary,
                lon: coords[0],
                lat: coords[1],
                address: {
                  country_code: p.countrycode ? String(p.countrycode).toLowerCase() : undefined,
                  country: p.country || undefined
                }
              };
            })
          );
          if (mapped.length > 0) return mapped;
        }
      }
    } catch {}

    // 2. ArcGIS World Geocoder
    try {
      const bias = hasBias ? `&location=${encodeURIComponent(`${lonNum},${latNum}`)}` : '';
      const r = await fetchWithTimeout(
        `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(qText)}&f=json&outFields=PlaceName,City,Region,Country,LongLabel&maxLocations=6${bias}`,
        { 'User-Agent': 'NewGiGsLocator/1.0' }
      );
      if (r.ok) {
        anyProviderSucceeded = true;
        const data = await r.json() as any;
        if (Array.isArray(data?.candidates) && data.candidates.length > 0) {
          const mapped = normalize(
            data.candidates.map((c: any) => {
              const label = String(c?.attributes?.LongLabel || c?.address || '').trim();
              const parts = label.split(',').map((p: string) => p.trim()).filter(Boolean);
              const primary = String(c?.attributes?.PlaceName || parts[0] || label);
              const secondary = parts.slice(1).join(', ');
              return {
                display_name: label,
                primary,
                secondary,
                lat: c?.location?.y,
                lon: c?.location?.x,
                address: { country: c?.attributes?.Country || undefined }
              };
            })
          );
          if (mapped.length > 0) return mapped;
        }
      }
    } catch {}

    // 3. Nominatim (OSM)
    try {
      const r = await fetchWithTimeout(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&q=${encodeURIComponent(qText)}`,
        { 'User-Agent': 'NewGiGsLocator/1.0', 'Accept-Language': 'en' }
      );
      if (r.ok) {
        anyProviderSucceeded = true;
        const data = await r.json() as any;
        if (Array.isArray(data) && data.length > 0) {
          const mapped = normalize(data);
          if (mapped.length > 0) return mapped;
        }
      }
    } catch {}

    // 4. Open-Meteo Geocoding
    try {
      const r = await fetchWithTimeout(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(qText)}&count=6&language=en&format=json`,
        { 'User-Agent': 'NewGiGsLocator/1.0' }
      );
      if (r.ok) {
        anyProviderSucceeded = true;
        const data = await r.json() as any;
        if (Array.isArray(data?.results) && data.results.length > 0) {
          const mapped = normalize(
            data.results.map((item: any) => {
              const primary = String(item.name || '').trim();
              const secondary = Array.from(
                new Set([item.admin2, item.admin1, item.country].map((v: any) => String(v || '').trim()).filter((v: string) => v && v !== primary))
              ).join(', ');
              return {
                display_name: [primary, secondary].filter(Boolean).join(', '),
                primary,
                secondary,
                lat: item.latitude,
                lon: item.longitude,
                address: {
                  country_code: item.country_code ? String(item.country_code).toLowerCase() : undefined,
                  country: item.country || undefined
                }
              };
            })
          );
          if (mapped.length > 0) return mapped;
        }
      }
    } catch {}

    return [];
  };

  let results = await searchOnce(rawQ);
  if (results.length === 0 && rawQ.includes(',')) {
    const firstPart = rawQ.split(',')[0].trim();
    if (firstPart.length >= 2) {
      results = await searchOnce(firstPart);
    }
  }

  const payload = { results, failed: !anyProviderSucceeded && results.length === 0 };
  geocodeCache.set(cacheKey, { ...payload, timestamp: Date.now() });
  return res.json(payload);
});

// Same-origin Supabase Auth proxy fallback (bypasses browser CORS/extension/ISP blocks on *.supabase.co
// and surfaces real upstream Supabase HTTP status & error messages instead of "Failed to fetch").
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

// Setup Vite middleware in development or static serve in production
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
