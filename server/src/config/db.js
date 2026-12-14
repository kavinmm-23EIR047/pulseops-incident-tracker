import mongoose from 'mongoose';

/**
 * Establish a MongoDB connection via Mongoose.
 * Reuses existing connection if already connected.
 */
export async function connectDB(uri) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  await mongoose.connect(uri);
  return mongoose.connection;
}

/**
 * Gracefully close the active Mongoose connection.
 */
export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
