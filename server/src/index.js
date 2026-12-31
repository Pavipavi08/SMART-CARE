import 'express-async-errors';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import authRoutes from './routes/auth.js';
import doctorRoutes from './routes/doctors.js';
import appointmentRoutes from './routes/appointments.js';
import queueRoutes from './routes/queue.js';
import wheelchairRoutes from './routes/wheelchair.js';
import consultRoutes from './routes/consults.js';
import prescriptionRoutes from './routes/prescriptions.js';
import pharmacyRoutes from './routes/pharmacy.js';
import nurseRoutes from './routes/nurse.js';
import bloodRoutes from './routes/blood.js';
import accidentRoutes, { publicRouter as accidentPublic } from './routes/accidents.js';
import labRoutes, { publicReportRouter } from './routes/lab.js';
import assistantRoutes from './routes/assistant.js';
import adminRoutes from './routes/admin.js';
import notificationRoutes from './routes/notifications.js';
import { notFound, errorHandler } from './middleware/helpers.js';
import { query } from './config/db.js';

dotenv.config();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = process.env.PORT || 5000;

app.use(helmet());
app.use(cors({ origin: (process.env.CLIENT_URL || 'http://localhost:5173').split(',') }));
app.use(express.json({ limit: '2mb' }));

// Rate limiting
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 500, standardHeaders: true, legacyHeaders: false });
app.use('/api/', limiter);
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 50 });
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// Static lab report PDFs (token-protected viewing happens client-side)
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// Health check
app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'SMARTCARE API', time: new Date().toISOString() }));
app.get('/api/health/db', async (req, res) => {
  try { await query('SELECT 1'); res.json({ db: 'ok' }); }
  catch (e) { res.status(500).json({ db: 'error', code: e.code || null, message: e.message }); }
});

// Public endpoints
app.use('/api/public/accidents', accidentPublic);
app.use('/api/public/reports', publicReportRouter);

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/queue', queueRoutes);
app.use('/api/wheelchairs', wheelchairRoutes);
app.use('/api/consultations', consultRoutes);
app.use('/api/prescriptions', prescriptionRoutes);
app.use('/api/pharmacy', pharmacyRoutes);
app.use('/api/nurse', nurseRoutes);
app.use('/api/blood', bloodRoutes);
app.use('/api/accidents', accidentRoutes);
app.use('/api/lab', labRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes);

app.use('/api', notFound);

// Serve the built React client in production (single-service deployment).
// In dev, Vite on :5173 proxies /api and /uploads here instead.
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
app.use(express.static(clientDist));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
  res.sendFile(path.join(clientDist, 'index.html'), (err) => { if (err) next(); });
});

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`SMARTCARE API listening on http://localhost:${PORT}`);
  console.log(`Client URL: ${process.env.CLIENT_URL || 'http://localhost:5173'}`);
});
