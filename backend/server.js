import './config/env.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { pool } from './config/db.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { aiLimiter, authLimiter } from './middleware/rateLimit.middleware.js';
import accountRoutes from './routes/account.routes.js';
import aiRoutes from './routes/ai.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import authRoutes from './routes/auth.routes.js';
import contactRoutes from './routes/contact.routes.js';
import dealRoutes from './routes/deal.routes.js';
import leadRoutes from './routes/lead.routes.js';
import noteRoutes from './routes/note.routes.js';
import projectRoutes from './routes/project.routes.js';
import searchRoutes from './routes/search.routes.js';
import taskRoutes from './routes/task.routes.js';
import timeEntryRoutes from './routes/timeEntry.routes.js';

const isProd = process.env.NODE_ENV === 'production';
const rawClientUrl = (process.env.CLIENT_URL || '').trim().replace(/\/+$/, '');
const CLIENT_URL = rawClientUrl || (!isProd ? 'http://localhost:5173' : '');

if (isProd) {
  const missing = [];
  if (!rawClientUrl) missing.push('CLIENT_URL');
  if (!process.env.DATABASE_URL?.trim()) missing.push('DATABASE_URL');
  if (!process.env.JWT_SECRET?.trim()) {
    missing.push('JWT_SECRET');
  } else if (process.env.JWT_SECRET.trim().length < 32) {
    console.error(
      '[server] Startup aborted: JWT_SECRET must be at least 32 characters in production.'
    );
    process.exit(1);
  }
  if (missing.length > 0) {
    console.error(
      `[server] Startup aborted: missing required production environment variable(s): ${missing.join(', ')}`
    );
    process.exit(1);
  }
}

const app = express();
const PORT = Number.parseInt(process.env.PORT, 10) || 8000;

// Trust first reverse-proxy hop (Render) so express-rate-limit reads real client IPs.
app.set('trust proxy', 1);
app.use(helmet());

app.use(
  cors({
    origin: CLIENT_URL,
    credentials: true,
  })
);

app.use(express.json({ limit: '100kb' }));

// Safe request logging without headers, cookies, or body payloads.
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan(':method :url :status :res[content-length] - :response-time ms'));
}

app.get('/api/health', async (_req, res, next) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({
      success: true,
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/ai', aiLimiter, aiRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/accounts', accountRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/deals', dealRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/notes', noteRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/time-entries', timeEntryRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

const startServer = async () => {
  try {
    // Boot gate: verify Neon PostgreSQL connectivity before listening.
    await pool.query('SELECT 1');
    console.log('[db] Neon PostgreSQL connection verified.');

    app.listen(PORT, () => {
      console.log(`[server] FleetPulse API listening on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('[server] Failed to connect to Neon PostgreSQL:', err.message);
    process.exit(1);
  }
};

startServer();
