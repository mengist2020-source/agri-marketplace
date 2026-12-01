import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Import Middleware
import { upload } from './middleware/upload.js'; 
import { auth } from './middleware/auth.js'; // Assuming you have this for protected routes

// Import Controllers
import * as authCtrl from './controllers/authController.js';
import * as adminCtrl from './controllers/adminController.js';
// Import other controllers as needed based on your folder structure:
// import * as postCtrl from './controllers/postController.js';
// import * as dealCtrl from './controllers/dealController.js';
// import * as escrowCtrl from './controllers/escrowController.js';

dotenv.config();

const app = express();

// --- 1. GENERAL MIDDLEWARE ---
app.use(cors());
app.use(express.json()); 
app.use(express.urlencoded({ extended: true }));

// --- 2. SERVE STATIC FILES ---
// This allows you to access your public HTML files (like admin-login.html)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, '../public')));

// --- 3. ROUTES ---

// AUTH ROUTES
// Note: Multer handles the multipart/form-data for registration (files + text fields)
app.post(
  '/api/auth/register', 
  upload.fields([{ name: 'tradeLicenseFile', maxCount: 1 }, { name: 'tinFile', maxCount: 1 }]), 
  authCtrl.register
);

app.post('/api/auth/login', authCtrl.login);


// ADMIN ROUTES (Example - update based on your actual adminController.js functions)
app.post('/api/admin/login', adminCtrl.adminLogin); // Assuming this exists
app.get('/api/admin/users', auth, adminCtrl.getUsers); // Example protected route
app.put('/api/admin/verify-user/:id', auth, adminCtrl.verifyUser); // Example protected route


// OTHER ROUTES (Uncomment and update when ready)
// app.get('/api/posts', postCtrl.getPosts);
// app.post('/api/posts', auth, upload.single('image'), postCtrl.createPost);
// app.get('/api/deals', auth, dealCtrl.getDeals);
// app.get('/api/escrow', auth, escrowCtrl.getEscrows);


// --- 4. FALLBACK ROUTE (For Frontend Routing) ---
// If a user tries to go to a URL that doesn't match an API route or a static file,
// send them to index.html (useful if you use a frontend framework later).
app.get('*', (req, res) => {
  // Only send index.html if the request is not for an API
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
  console.log(`👉 Local URL: http://localhost:${PORT}`);
});
