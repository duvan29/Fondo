import { MongoClient } from 'mongodb';

// One client per instance: Vercel reuses it between requests.
let ready;
export function db() {
  ready ??= connect().catch((e) => { ready = undefined; throw e; });
  return ready;
}

async function connect() {
  const client = await new MongoClient(env('MONGODB_URI'), { maxPoolSize: 5, maxIdleTimeMS: 60_000, serverSelectionTimeoutMS: 6_000 }).connect();
  const fondo = client.db('fondo');
  await Promise.all(['attempts'].map((name) => fondo.collection(name).createIndex({ expires: 1 }, { expireAfterSeconds: 0 })));
  return fondo;
}

export function env(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}
