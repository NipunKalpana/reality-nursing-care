const mongoose = require('mongoose');

/**
 * Checks whether the configured MongoDB URI is missing or still contains
 * placeholder credentials.
 *
 * @param {string|undefined} uri - The MongoDB connection string from environment variables.
 * @returns {boolean} True if the URI is missing or an unconfigured placeholder.
 */
const isPlaceholderUri = (uri) => {
  if (!uri || typeof uri !== 'string' || !uri.trim()) {
    return true;
  }

  return (
    uri.includes('<username>') ||
    uri.includes('<password>') ||
    uri.includes('cluster.mongodb.net')
  );
};

/**
 * Establishes an asynchronous connection to MongoDB using Mongoose.
 * Handles placeholder URIs and connection failures gracefully without
 * terminating the Node.js process so the server remains operational during
 * pre-configuration stages.
 *
 * @async
 * @function connectDB
 * @returns {Promise<import('mongoose').Connection|null>} Active Mongoose connection or null if unavailable.
 */
const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI;

  if (isPlaceholderUri(mongoUri)) {
    console.warn(
      '[Database] MONGO_URI is missing or still uses placeholder credentials. ' +
        'Server running without an active MongoDB connection until configured.'
    );
    return null;
  }

  try {
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });

    console.log(`[Database] MongoDB Connected: ${conn.connection.host}`);

    mongoose.connection.on('disconnected', () => {
      console.warn('[Database] MongoDB disconnected.');
    });

    mongoose.connection.on('error', (err) => {
      console.error(`[Database] MongoDB runtime error: ${err.message}`);
    });

    return conn.connection;
  } catch (error) {
    console.error(`[Database] MongoDB connection failed: ${error.message}`);
    console.warn(
      '[Database] Continuing server startup without database connectivity. ' +
        'Verify MONGO_URI and network access.'
    );
    return null;
  }
};

module.exports = connectDB;
