import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.UPTICK_DATA_DIR || path.resolve(__dirname, '../data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    workspaceName: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

const entrySchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    dateLabel: { type: String, required: true },
    text: { type: String, required: true },
    score: { type: Number, required: true },
    reflection: { type: String, required: true },
    activities: [{ category: String, description: String }],
  },
  { timestamps: true }
);

const goalSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true },
    meta: { type: String, default: 'Personal goal' },
    progress: { type: Number, default: 0, min: 0, max: 100 },
  },
  { timestamps: true }
);

const revokedTokenSchema = new mongoose.Schema({
  jti: { type: String, required: true, unique: true },
  exp: { type: Number, required: true },
});

const UserModel = mongoose.models.User || mongoose.model('User', userSchema);
const EntryModel = mongoose.models.Entry || mongoose.model('Entry', entrySchema);
const GoalModel = mongoose.models.Goal || mongoose.model('Goal', goalSchema);
const RevokedTokenModel =
  mongoose.models.RevokedToken || mongoose.model('RevokedToken', revokedTokenSchema);

function isMongoReady() {
  return mongoose.connection.readyState === 1;
}

function readLocalStore() {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return { users: [], entries: [], goals: [], revokedTokens: [] };
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      revokedTokens: Array.isArray(parsed.revokedTokens) ? parsed.revokedTokens : [],
    };
  } catch {
    return { users: [], entries: [], goals: [], revokedTokens: [] };
  }
}

function writeLocalStore(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const now = Math.floor(Date.now() / 1000);
  data.revokedTokens = (data.revokedTokens || []).filter((t) => t.exp > now);
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
}

export function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: String(user._id || user.id),
    name: user.name,
    email: user.email,
    workspaceName: user.workspaceName,
    createdAt: user.createdAt,
  };
}

function formatEntry(e) {
  return {
    id: String(e._id || e.id),
    dateLabel: e.dateLabel,
    text: e.text,
    score: e.score,
    reflection: e.reflection,
    activities: e.activities || [],
    createdAt: e.createdAt,
  };
}

function formatGoal(g) {
  return {
    id: String(g._id || g.id),
    title: g.title,
    meta: g.meta || 'Personal goal',
    progress: g.progress,
    createdAt: g.createdAt,
  };
}

export async function findUserByEmail(email) {
  const normalized = email.trim().toLowerCase();
  if (isMongoReady()) {
    return UserModel.findOne({ email: normalized }).lean();
  }
  const db = readLocalStore();
  return db.users.find((u) => u.email === normalized) || null;
}

export async function findUserById(userId) {
  if (isMongoReady()) {
    return UserModel.findById(userId).lean();
  }
  const db = readLocalStore();
  return db.users.find((u) => u.id === userId) || null;
}

export async function createUser({ name, email, passwordHash, workspaceName }) {
  const normalized = email.trim().toLowerCase();
  if (isMongoReady()) {
    const doc = await UserModel.create({
      name: name.trim(),
      email: normalized,
      passwordHash,
      workspaceName: workspaceName.trim(),
    });
    return doc.toObject();
  }
  const db = readLocalStore();
  const user = {
    id: crypto.randomUUID(),
    name: name.trim(),
    email: normalized,
    passwordHash,
    workspaceName: workspaceName.trim(),
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  writeLocalStore(db);
  return user;
}

export async function updateWorkspaceName(userId, workspaceName) {
  const clean = workspaceName.trim();
  if (isMongoReady()) {
    const doc = await UserModel.findByIdAndUpdate(
      userId,
      { workspaceName: clean },
      { new: true }
    ).lean();
    return sanitizeUser(doc);
  }
  const db = readLocalStore();
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;
  user.workspaceName = clean;
  writeLocalStore(db);
  return sanitizeUser(user);
}

export async function revokeToken(jti, exp) {
  if (!jti) return;
  if (isMongoReady()) {
    await RevokedTokenModel.updateOne({ jti }, { $set: { jti, exp } }, { upsert: true });
    return;
  }
  const db = readLocalStore();
  if (!db.revokedTokens.some((t) => t.jti === jti)) {
    db.revokedTokens.push({ jti, exp });
    writeLocalStore(db);
  }
}

export async function isTokenRevoked(jti) {
  if (!jti) return true;
  if (isMongoReady()) {
    const found = await RevokedTokenModel.exists({ jti });
    return Boolean(found);
  }
  const db = readLocalStore();
  return db.revokedTokens.some((t) => t.jti === jti);
}

export async function listEntriesForUser(userId) {
  if (isMongoReady()) {
    const docs = await EntryModel.find({ userId }).sort({ createdAt: 1 }).lean();
    return docs.map(formatEntry);
  }
  const db = readLocalStore();
  return db.entries.filter((e) => e.userId === userId).map(formatEntry);
}

export async function createEntryForUser(userId, entryData) {
  if (isMongoReady()) {
    const doc = await EntryModel.create({ userId, ...entryData });
    return formatEntry(doc.toObject());
  }
  const db = readLocalStore();
  const entry = {
    id: crypto.randomUUID(),
    userId,
    ...entryData,
    createdAt: new Date().toISOString(),
  };
  db.entries.push(entry);
  writeLocalStore(db);
  return formatEntry(entry);
}

export async function deleteEntryForUser(userId, entryId) {
  if (isMongoReady()) {
    const res = await EntryModel.deleteOne({ _id: entryId, userId });
    return res.deletedCount > 0;
  }
  const db = readLocalStore();
  const before = db.entries.length;
  db.entries = db.entries.filter((e) => !(e.id === entryId && e.userId === userId));
  if (db.entries.length === before) return false;
  writeLocalStore(db);
  return true;
}

export async function listGoalsForUser(userId) {
  if (isMongoReady()) {
    const docs = await GoalModel.find({ userId }).sort({ createdAt: 1 }).lean();
    return docs.map(formatGoal);
  }
  const db = readLocalStore();
  return db.goals.filter((g) => g.userId === userId).map(formatGoal);
}

export async function createGoalForUser(userId, { title, meta = 'Personal goal', progress = 0 }) {
  if (isMongoReady()) {
    const doc = await GoalModel.create({ userId, title: title.trim(), meta, progress });
    return formatGoal(doc.toObject());
  }
  const db = readLocalStore();
  const goal = {
    id: crypto.randomUUID(),
    userId,
    title: title.trim(),
    meta,
    progress,
    createdAt: new Date().toISOString(),
  };
  db.goals.push(goal);
  writeLocalStore(db);
  return formatGoal(goal);
}

export async function updateGoalForUser(userId, goalId, updates) {
  if (isMongoReady()) {
    const doc = await GoalModel.findOneAndUpdate(
      { _id: goalId, userId },
      updates,
      { new: true }
    ).lean();
    return doc ? formatGoal(doc) : null;
  }
  const db = readLocalStore();
  const goal = db.goals.find((g) => g.id === goalId && g.userId === userId);
  if (!goal) return null;
  if (typeof updates.progress === 'number') goal.progress = updates.progress;
  if (typeof updates.title === 'string') goal.title = updates.title.trim();
  writeLocalStore(db);
  return formatGoal(goal);
}

export async function deleteGoalForUser(userId, goalId) {
  if (isMongoReady()) {
    const res = await GoalModel.deleteOne({ _id: goalId, userId });
    return res.deletedCount > 0;
  }
  const db = readLocalStore();
  const before = db.goals.length;
  db.goals = db.goals.filter((g) => !(g.id === goalId && g.userId === userId));
  if (db.goals.length === before) return false;
  writeLocalStore(db);
  return true;
}
