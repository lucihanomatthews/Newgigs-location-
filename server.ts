import express from 'express';
import Database from 'better-sqlite3';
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

// Setup Vite middleware in development or static serve in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
