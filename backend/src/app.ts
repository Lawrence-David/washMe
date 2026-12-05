import fs from 'fs';
import path from 'path';
import express from 'express';
import cookieParser from 'cookie-parser';
import routes from './routes';
import authRoutes from './routes/auth';
import { env } from './config/env';
import { securityHeaders, corsPolicy, ipLimiter, apiLimiter, writeLimiter } from './middleware/security';
import { requireAuth } from './middleware/auth';
import { notFound, errorHandler } from './middleware/errorHandler';

const app = express();

if (env.TRUST_PROXY) app.set('trust proxy', env.TRUST_PROXY);

app.use(securityHeaders);
app.use(corsPolicy);
app.use(cookieParser());
app.use(express.json({ limit: '10kb' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api', ipLimiter);
app.use('/api/auth', authRoutes); // login / logout / me
app.use('/api', requireAuth, apiLimiter, writeLimiter, routes); // everything else needs a login

// Serve the built frontend (frontend/dist) from this same server when it exists, so the
// page and the API share one site and the login cookie works without cross-site setup.
// The path is the same from src/ (dev) and dist/ (production build).
const frontendDist = path.resolve(__dirname, '../../frontend/dist');
const frontendIndex = path.join(frontendDist, 'index.html');
if (fs.existsSync(frontendIndex)) {
  app.use(express.static(frontendDist, { index: false, maxAge: '1h' }));
  // Any other page address (e.g. a refresh on /orders) gets the app; unknown /api paths still 404
  app.get(/^(?!\/api(\/|$)).*/, (_req, res) => res.sendFile(frontendIndex));
}

app.use(notFound);
app.use(errorHandler);

export default app;
