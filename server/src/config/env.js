import dotenv from 'dotenv';

dotenv.config();

/**
 * Centralized runtime configuration loaded from environment variables.
 */
export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pulseops',
  mongodbTestUri:
    process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017/pulseops_test',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
};
