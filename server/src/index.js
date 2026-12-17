import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import {
  extractBearerToken,
  hashPassword,
  signToken,
  verifyPassword,
  verifyToken,
} from './auth.js';
import { analyseJournalText, computeNextScore } from './analyser.js';
import {
  createEntryForUser,
  createGoalForUser,
  createUser,
  deleteEntryForUser,
  deleteGoalForUser,
  findUserByEmail,
  findUserById,
  isTokenRevoked,
  listEntriesForUser,
  listGoalsForUser,
  revokeToken,
  sanitizeUser,
  updateGoalForUser,
  updateWorkspaceName,
} from './store.js';

dotenv.config();

const app = express();
const allowedOrigins = new Set([
  'http://localhost:5179',
  'http://127.0.0.1:5179',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  ...(process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(',').map((s) => s.trim()) : []),
]);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) return callback(null, true);
      return callback(new Error('Origin not allowed by CORS'));
    },
  })
);
app.use(express.json({ limit: '20kb' }));
app.use(rateLimit({ windowMs: 60_000, limit: 200, standardHeaders: true, legacyHeaders: false }));

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function requireAuth(req, res, next) {
  const token = extractBearerToken(req.headers.authorization);
  const claims = verifyToken(token);
  if (!claims) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (await isTokenRevoked(claims.jti)) {
    return res.status(401).json({ error: 'Session has been logged out.' });
  }
  const user = await findUserById(claims.sub);
  if (!user) {
    return res.status(401).json({ error: 'Account no longer exists.' });
  }
  req.user = sanitizeUser(user);
  req.authClaims = claims;
  return next();
}

app.get('/api/health', (_, res) =>
  res.json({
    status: 'ok',
    service: 'uptick-api',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'demo-mode',
  })
);

app.post('/api/auth/signup', async (req, res) => {
  const { name, email, password, workspaceName } = req.body || {};
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) {
    return res.status(400).json({ error: 'Please enter your name (1–80 characters).' });
  }
  if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
    return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
  }

  const existing = await findUserByEmail(email);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const firstName = name.trim().split(/\s+/)[0];
  const resolvedWorkspace =
    typeof workspaceName === 'string' && workspaceName.trim()
      ? workspaceName.trim().slice(0, 60)
      : `${firstName}'s space`;

  const user = await createUser({
    name,
    email,
    passwordHash: hashPassword(password),
    workspaceName: resolvedWorkspace,
  });

  const token = signToken(String(user._id || user.id));
  return res.status(201).json({ token, user: sanitizeUser(user) });
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const user = await findUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const token = signToken(String(user._id || user.id));
  return res.json({ token, user: sanitizeUser(user) });
});

app.post('/api/auth/logout', requireAuth, async (req, res) => {
  await revokeToken(req.authClaims.jti, req.authClaims.exp);
  return res.json({ status: 'logged_out' });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

app.patch('/api/auth/workspace', requireAuth, async (req, res) => {
  const { workspaceName } = req.body || {};
  if (typeof workspaceName !== 'string' || !workspaceName.trim() || workspaceName.trim().length > 60) {
    return res.status(400).json({ error: 'Workspace name must be 1–60 characters.' });
  }
  const updated = await updateWorkspaceName(req.user.id, workspaceName);
  return res.json({ user: updated });
});

app.get('/api/workspace', requireAuth, async (req, res) => {
  const [entries, goals] = await Promise.all([
    listEntriesForUser(req.user.id),
    listGoalsForUser(req.user.id),
  ]);
  return res.json({ user: req.user, entries, goals });
});

app.post('/api/journal/analyse', (req, res) => {
  const { text } = req.body || {};
  if (typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'A journal entry is required.' });
  }
  if (text.length > 5000) {
    return res.status(400).json({ error: 'Entry must be under 5,000 characters.' });
  }
  return res.json(analyseJournalText(text));
});

app.post('/api/entries', requireAuth, async (req, res) => {
  const { text } = req.body || {};
  if (typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'A journal entry is required.' });
  }
  if (text.length > 5000) {
    return res.status(400).json({ error: 'Entry must be under 5,000 characters.' });
  }

  const analysis = analyseJournalText(text);
  const existing = await listEntriesForUser(req.user.id);
  const score = computeNextScore(existing, analysis.activities);
  const dateLabel = new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit' });

  const entry = await createEntryForUser(req.user.id, {
    dateLabel,
    text: text.trim(),
    score,
    reflection: analysis.reflection,
    activities: analysis.activities,
  });

  return res.status(201).json({ entry });
});

app.delete('/api/entries/:id', requireAuth, async (req, res) => {
  const deleted = await deleteEntryForUser(req.user.id, req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Entry not found.' });
  return res.json({ status: 'deleted' });
});

app.post('/api/goals', requireAuth, async (req, res) => {
  const { title, meta } = req.body || {};
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 100) {
    return res.status(400).json({ error: 'Goal title must be 1–100 characters.' });
  }
  const goal = await createGoalForUser(req.user.id, {
    title,
    meta: typeof meta === 'string' && meta.trim() ? meta.trim().slice(0, 50) : 'Personal goal',
    progress: 0,
  });
  return res.status(201).json({ goal });
});

app.patch('/api/goals/:id', requireAuth, async (req, res) => {
  const { progress, title } = req.body || {};
  const updates = {};
  if (progress !== undefined) {
    if (typeof progress !== 'number' || Number.isNaN(progress) || progress < 0 || progress > 100) {
      return res.status(400).json({ error: 'Progress must be a number between 0 and 100.' });
    }
    updates.progress = Math.round(progress);
  }
  if (title !== undefined) {
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 100) {
      return res.status(400).json({ error: 'Goal title must be 1–100 characters.' });
    }
    updates.title = title.trim();
  }
  const updated = await updateGoalForUser(req.user.id, req.params.id, updates);
  if (!updated) return res.status(404).json({ error: 'Goal not found.' });
  return res.json({ goal: updated });
});

app.delete('/api/goals/:id', requireAuth, async (req, res) => {
  const deleted = await deleteGoalForUser(req.user.id, req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Goal not found.' });
  return res.json({ status: 'deleted' });
});

const port = process.env.PORT || 8090;
if (process.env.MONGODB_URI) {
  mongoose
    .connect(process.env.MONGODB_URI)
    .then(() => console.log('MongoDB connected'))
    .catch((e) => console.error('MongoDB connection failed:', e.message));
}

app.listen(port, () => console.log(`UPTICK API running on http://localhost:${port}`));
