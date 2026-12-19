const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

const connectDB = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const triageRoutes = require('./routes/triageRoutes');
const appointmentRoutes = require('./routes/appointmentRoutes');
const woundRoutes = require('./routes/woundRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const invoiceRoutes = require('./routes/invoiceRoutes');
const billingRoutes = require('./routes/billingRoutes');
const nurseApplicationRoutes = require('./routes/nurseApplicationRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const { getEmailProviderStatus } = require('./utils/emailService');

// Load environment configuration from backend/.env
dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();

// Hide Express technology signature header
app.disable('x-powered-by');

// Trust first reverse-proxy hop (Render / Vercel) for accurate rate-limit IPs
app.set('trust proxy', 1);

// HTTP security headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const DEFAULT_ALLOWED_ORIGINS = [
  'https://realitynursingcare.live',
  'https://www.realitynursingcare.live',
];

const ALLOWED_ORIGIN_PATTERNS = [
  /^http:\/\/localhost:\d+$/i,
  /^http:\/\/127\.0\.0\.1:\d+$/i,
  /^https:\/\/[a-z0-9-]+\.vercel\.app$/i,
];

/**
 * Builds the normalized set of explicitly allowed CORS origins from environment
 * variables (`CLIENT_URL`, `CORS_ORIGINS`) and production domain defaults.
 *
 * @returns {Set<string>} Normalized origin strings without trailing slashes.
 */
const buildAllowedOriginsSet = () => {
  const rawOrigins = [
    ...DEFAULT_ALLOWED_ORIGINS,
    ...(process.env.CLIENT_URL || '').split(','),
    ...(process.env.CORS_ORIGINS || '').split(','),
  ];

  const allowed = new Set();
  for (const entry of rawOrigins) {
    const cleaned = String(entry || '')
      .trim()
      .replace(/\/+$/, '');
    if (!cleaned) continue;
    allowed.add(cleaned);

    // Allow www.<domain> automatically when an https apex domain is configured
    const apexMatch = cleaned.match(/^(https:\/\/)(?!www\.)([^/]+)$/i);
    if (apexMatch) {
      allowed.add(`${apexMatch[1]}www.${apexMatch[2]}`);
    }
  }

  return allowed;
};

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) {
      return callback(null, true);
    }

    const normalizedOrigin = origin.trim().replace(/\/+$/, '');
    const allowedOrigins = buildAllowedOriginsSet();

    if (
      allowedOrigins.has(normalizedOrigin) ||
      ALLOWED_ORIGIN_PATTERNS.some((pattern) => pattern.test(normalizedOrigin))
    ) {
      return callback(null, true);
    }

    console.warn(`[CORS] Blocked request from origin: ${origin}`);
    return callback(new Error(`CORS policy blocked origin: ${origin}`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

// Core middleware
app.use((_req, res, next) => {
  res.vary('Origin');
  next();
});
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(mongoSanitize());

// Static file serving for uploaded clinical documents and profile assets
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

/**
 * Root status route for platform health probes.
 */
app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Reality Nursing Care Center API is operational',
    healthCheck: '/api/health',
  });
});

/**
 * Health check endpoint. In production, returns a minimal `{ status: "ok" }`
 * payload without exposing internal provider or database metadata.
 */
app.get('/api/health', (_req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(200).json({ status: 'ok' });
  }

  const dbStates = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  return res.status(200).json({
    status: 'ok',
    success: true,
    message: 'Reality Nursing Care Center API is operational',
    database: dbStates[mongoose.connection.readyState] || 'unknown',
    emailProvider: getEmailProviderStatus(),
    timestamp: new Date().toISOString(),
  });
});

// Domain routes
app.use('/api/auth', authRoutes);
app.use('/api/triage', triageRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/wounds', woundRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/nurse-applications', nurseApplicationRoutes);
app.use('/api/settings', settingsRoutes);

// 404 fallback and centralized error handler
app.use(notFound);
app.use(errorHandler);

const PORT = Number(process.env.PORT) || 5000;

/**
 * Initializes the database connection and starts the HTTP server.
 *
 * @async
 * @function startServer
 * @returns {Promise<import('http').Server>} Active HTTP server instance.
 */
const startServer = async () => {
  await connectDB();

  return app.listen(PORT, () => {
    console.log(
      `[Server] Reality Nursing Care API listening on http://localhost:${PORT}`
    );
  });
};

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
