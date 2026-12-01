import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Import Middleware
import { upload } from './middleware/upload.js'; 
import { auth } from './middleware/auth.js'; 

// Import Controllers
import * as authCtrl from './controllers/authController.js';
import * as adminCtrl from './controllers/adminController.js';
// import * as postCtrl from './controllers/postController.js';
// import * as dealCtrl from './controllers/dealController.js';

dotenv.config();

const app = express();

// --- 1. GENERAL MIDDLEWARE ---
app.use(cors());
app.use(express.json()); 
app.use(express.urlencoded({ extended: true }));

// --- 2. SERVE STATIC FILES ---
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, '../public')));

// --- 3. ROUTES ---

// AUTH ROUTES
// Note: Keeps Multer to parse the form-data, but uses memoryStorage to prevent Render crashes
app.post(
  '/api/auth/register', 
  upload.fields([{ name: 'tradeLicenseFile', maxCount: 1 }, { name: 'tinFile', maxCount: 1 }]), 
  authCtrl.register
);
app.post('/api/auth/login', authCtrl.login);

// ADMIN ROUTES (Protected by auth middleware)
// Note: Admin login uses the regular authCtrl.login route above
app.get('/api/admin/users/pending', auth, adminCtrl.getPendingUsers);
app.put('/api/admin/users/:id/verify', auth, adminCtrl.verifyUser);

app.get('/api/admin/posts/pending', auth, adminCtrl.getPendingPosts);
app.put('/api/admin/posts/:id/approve', auth, adminCtrl.approvePost);

// --- 4. FALLBACK ROUTE ---
app.get('*', (req, res) => {
  if (!req.url.startsWith('/api')) {
    res.sendFile(path.join(__dirname, '../public/index.html'));
  } else {
    res.status(404).json({ ok: false, error: { message: 'API Route Not Found' } });
  }
});

// --- 5. START SERVER ---
const PORT = process.env.PORT || 10000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
