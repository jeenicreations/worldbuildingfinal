import 'dotenv/config';
import app from './app.js';
import { connectDB, isMongoConfigured } from './db.js';
import { FIREBASE_CONFIG, isFirebaseAdminConfigured } from './firebaseBackend.js';

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  const fbMode = isFirebaseAdminConfigured() ? 'admin-sdk' : 'client-sdk';
  console.log(
    `Firebase Database Backend enabled (Project: ${FIREBASE_CONFIG.projectId}, Mode: ${fbMode})`
  );

  if (isMongoConfigured()) {
    try {
      await connectDB();
      console.log('Connected to MongoDB (secondary mirror active)');
    } catch (err) {
      console.warn(
        'MongoDB connection failed at startup (Firebase backend still active):',
        err instanceof Error ? err.message : err
      );
    }
  }

  app.listen(PORT, () => {
    console.log(`Express API listening on http://localhost:${PORT}`);
  });
}

start();
