import cors from 'cors';
import express from 'express';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

try {
  process.loadEnvFile(path.join(__dirname, '.env'));
} catch {
  // Ignore if .env is not present
}

const PORT = process.env.PORT || 5050;
const MONGO_URI =
  process.env.MONGO_URI ||
  'mongodb+srv://karthi276:karth1ck@cluster0.bbxsjow.mongodb.net/titikshaaa_db?retryWrites=true&w=majority&appName=Cluster0';
const SAFE_DB_LABEL = MONGO_URI.replace(/\/\/([^:@]+):([^@]+)@/, '//***:***@');

const noteSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true, maxlength: 240 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const tributeSchema = new mongoose.Schema(
  {
    slug: { type: String, unique: true, default: 'titikshaaa' },
    name: { type: String, default: 'Titiksha' },
    subtitle: { type: String, default: '2 AM thoughts, always her.' },
    songTitle: { type: String, default: 'Kanha (Thumri)' },
    youtubeId: { type: String, default: '_yn4VAucagI' },
    startSeconds: { type: Number, default: 0 },
    butterflyTaps: { type: Number, default: 12 },
    notes: { type: [noteSchema], default: [] },
  },
  { timestamps: true }
);

const Tribute = mongoose.model('Tribute', tributeSchema);

// In-memory fallback if MongoDB daemon is stopped when user runs locally
let mongoConnected = false;
let fallbackStore = {
  slug: 'titikshaaa',
  name: 'Titiksha',
  subtitle: '2 AM thoughts, always her.',
  songTitle: 'Kanha (Thumri)',
  youtubeId: '_yn4VAucagI',
  startSeconds: 0,
  butterflyTaps: 12,
  notes: [
    { _id: 'seed-1', text: 'Every blue butterfly reminds me of your smile.', createdAt: new Date().toISOString() },
  ],
};

async function getOrCreateTribute() {
  if (!mongoConnected) return fallbackStore;
  let doc = await Tribute.findOne({ slug: 'titikshaaa' });
  if (!doc) {
    doc = await Tribute.create({
      slug: 'titikshaaa',
      notes: [{ text: 'Every blue butterfly reminds me of your smile.' }],
    });
  }
  return doc;
}

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, mongoConnected, db: mongoConnected ? SAFE_DB_LABEL : 'fallback-memory' });
});

app.get('/api/tribute', async (_req, res) => {
  try {
    const doc = await getOrCreateTribute();
    res.json({ tribute: doc, mongoConnected });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tribute/butterfly', async (req, res) => {
  const count = Math.max(1, Math.min(20, Number(req.body?.count) || 3));
  try {
    if (!mongoConnected) {
      fallbackStore.butterflyTaps += count;
      return res.json({ butterflyTaps: fallbackStore.butterflyTaps, mongoConnected });
    }
    const doc = await Tribute.findOneAndUpdate(
      { slug: 'titikshaaa' },
      { $inc: { butterflyTaps: count } },
      { new: true, upsert: true }
    );
    res.json({ butterflyTaps: doc.butterflyTaps, mongoConnected });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tribute/notes', async (req, res) => {
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Note text is required' });
  try {
    if (!mongoConnected) {
      const entry = { _id: String(Date.now()), text, createdAt: new Date().toISOString() };
      fallbackStore.notes.unshift(entry);
      return res.status(201).json({ notes: fallbackStore.notes, mongoConnected });
    }
    const doc = await getOrCreateTribute();
    doc.notes.unshift({ text });
    if (doc.notes.length > 40) doc.notes = doc.notes.slice(0, 40);
    await doc.save();
    res.status(201).json({ notes: doc.notes, mongoConnected });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/tribute/notes/:noteId', async (req, res) => {
  const { noteId } = req.params;
  try {
    if (!mongoConnected) {
      fallbackStore.notes = fallbackStore.notes.filter((n) => String(n._id) !== noteId);
      return res.json({ notes: fallbackStore.notes, mongoConnected });
    }
    const doc = await getOrCreateTribute();
    doc.notes = doc.notes.filter((n) => String(n._id) !== noteId);
    await doc.save();
    res.json({ notes: doc.notes, mongoConnected });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Serve built React frontend in production
const distPath = path.resolve(__dirname, '../client/dist');
app.use(express.static(distPath));
app.get('*', (_req, res, next) => {
  if (_req.path.startsWith('/api')) return next();
  res.sendFile(path.join(distPath, 'index.html'), (err) => {
    if (err) res.status(404).send('Run npm run build in client/ first.');
  });
});

async function start() {
  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    mongoConnected = true;
    await getOrCreateTribute();
    console.log('Connected to MongoDB:', SAFE_DB_LABEL);
  } catch (err) {
    mongoConnected = false;
    console.warn('MongoDB not reachable right now, using memory fallback:', err.message);
  }

  app.listen(PORT, () => {
    console.log(`Titikshaaa server listening on http://localhost:${PORT}`);
  });
}

start();
