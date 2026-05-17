import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import connectDB from './config/db.js';
import admissionRoutes from './routes/admission.js';
import adminRoutes from './routes/admin.js';

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Serve uploaded files from /uploads
import path from 'path';
import fs from 'fs';
const uploadsDir = path.join(process.cwd(), 'server', 'uploads');
try { fs.mkdirSync(uploadsDir, { recursive: true }); } catch (e) { /* ignore */ }
app.use('/uploads', express.static(uploadsDir));

// Connect to DB
connectDB();

// Mount only the admission/admin routes needed for testing deposits
// Mount admin routes (includes student list endpoints) and admission routes
app.use('/api/admin', adminRoutes);
app.use('/api/admin', admissionRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Dev server listening on http://localhost:${PORT}`));

export default app;
