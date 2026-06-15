import mongoose, { type ConnectOptions } from 'mongoose';

type MongooseCache = {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

declare global {
  var mongoose: MongooseCache | undefined;
}

/**
 * Global is used here to maintain a cached connection across hot reloads
 * in development. This prevents connections growing exponentially
 * during API Route usage.
 */
const globalWithMongoose = globalThis as typeof globalThis & { mongoose?: MongooseCache };
const cached: MongooseCache = globalWithMongoose.mongoose ?? { conn: null, promise: null };
globalWithMongoose.mongoose = cached;

function getMongoUri(): string {
  const raw = process.env.MONGODB_URI;
  if (!raw) {
    throw new Error('Please define the MONGODB_URI environment variable');
  }

  const uri = raw.trim();
  if (!uri.startsWith('mongodb://') && !uri.startsWith('mongodb+srv://')) {
    throw new Error('MONGODB_URI must start with mongodb:// or mongodb+srv://');
  }
  if (/\s/.test(uri)) {
    throw new Error('MONGODB_URI must not contain whitespace');
  }
  return uri;
}

async function connectDB() {
  const MONGODB_URI = getMongoUri();

  if (cached.conn) {
    if (cached.conn.connection.readyState === 1) {
      return cached.conn;
    }
    console.warn('⚠️ Cached connection is not ready. Reconnecting...');
    cached.conn = null;
    cached.promise = null;
  }

  if (!cached.promise) {
    const opts: ConnectOptions = {
      bufferCommands: false,
      // Connection pooling configuration.
      // On serverless (Vercel), each concurrent function instance keeps its own
      // pool, so total connections = maxPoolSize × live instances. A high value
      // here can exhaust the Atlas connection limit under load. Keep the default
      // small and let it be tuned per-environment without a code change.
      maxPoolSize: parseInt(process.env.MONGODB_MAX_POOL_SIZE || '5', 10),
      minPoolSize: parseInt(process.env.MONGODB_MIN_POOL_SIZE || '0', 10),
      socketTimeoutMS: 45000, // Close sockets after 45 seconds of inactivity
      serverSelectionTimeoutMS: 5000, // Timeout for selecting a server
      family: 4, // Use IPv4, skip trying IPv6
    };

    cached.promise = mongoose.connect(MONGODB_URI, opts).then((m) => {
      console.warn('MongoDB connected successfully');
      return m;
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    console.error('❌ MongoDB connection error:', e);
    throw e;
  }

  return cached.conn;
}

export default connectDB;
