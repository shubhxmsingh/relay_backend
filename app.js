require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { poolPromise } = require('./db');
const path = require('path');
const fs = require('fs');
const cookieParser = require('cookie-parser');

const app = express();

const corsOptions = {
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
};
app.use(cors(corsOptions));
app.use(express.json());
app.use(cookieParser());

// Mount profile routes (if profile.js exports a router)
const profileRoutes = require('./routes/profile');
app.use('/api/profile', profileRoutes);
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