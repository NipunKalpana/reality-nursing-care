const path = require('path');
const express = require('express');
const cors = require('cors');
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

// Load environment configuration from backend/.env
dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();

// Core middleware
app.use(
  cors({
    origin: process.env.CLIENT_URL || [/^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/],
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Static file serving for uploaded clinical documents and profile assets
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

/**
 * Health check endpoint verifying API availability and MongoDB connection state.
 */
app.get('/api/health', (_req, res) => {
  const dbStates = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  res.status(200).json({
    success: true,
    message: 'Reality Nursing Care Center API is operational',
    database: dbStates[mongoose.connection.readyState] || 'unknown',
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
