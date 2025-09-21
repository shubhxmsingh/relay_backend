require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { poolPromise } = require('./db');
const path = require('path');
const fs = require('fs');
const cookieParser = require('cookie-parser');

const app = express();
// Trust proxy so secure cookies and same-site work behind proxies/CDNs (production)
app.set('trust proxy', 1);

// CORS: allow multiple origins (dev + deployed)
const allowedOrigins = [
  process.env.FRONTEND_URL || 'http://localhost:3000',
  process.env.FRONTEND_URL_2,
  process.env.FRONTEND_URL_3,
].filter(Boolean);
app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET','POST','PUT','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization'],
}));
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
try {
  // Lazy require to avoid mandatory dep if not installed yet
  const helmet = require('helmet');
  const compression = require('compression');
  app.use(helmet());
  app.use(compression());
} catch (e) {
  // Optional: helmet/compression not installed in dev
}

// Mount profile routes (if profile.js exports a router)
const profileRoutes = require('./routes/profile');
app.use('/api/profile', profileRoutes);
// NOTE: Serving uploads statically is risky. Prefer signed/authorized access.
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)){
    fs.mkdirSync(uploadsDir);
}

// Mount auth routes (pass poolPromise!)
const authRoutes = require('./routes/auth')(poolPromise);
app.use('/api/auth', authRoutes);

const taskRoutes = require('./routes/task')
app.use('/api/task',taskRoutes);

// Notifications routes (fail fast if route cannot mount)
const notificationRoutes = require('./routes/notifications');
app.use('/api/notifications', notificationRoutes);

// Groups routes
const groupRoutes = require('./routes/group');
app.use('/api/groups', groupRoutes);

// Project routes
const projectRoutes = require('./routes/project');
app.use('/api/projects', projectRoutes);

// Health check
app.get('/', (req, res) => {
  res.send('API is running');
});

app.get('/api/ping', (req, res) => {
  res.json({ message: 'pong' });
});

// DB test endpoint
app.get('/api/db-test', async (req, res) => {
  try {
    const pool = await poolPromise;
    const result = await pool.request().query('SELECT 1 AS test');
    res.json({ success: true, result: result.recordset });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {});