import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

// Controllers
import * as authController from './controllers/authController.js';
import * as adminController from './controllers/adminController.js';
import * as postController from './controllers/postController.js';
import * as dealController from './controllers/dealController.js';
import * as escrowController from './controllers/escrowController.js';

// Middleware
import { auth, requireRole, requireVerified } from './middleware/auth.js';
import { upload } from './middleware/upload.js';
import { notFound, errorHandler } from './middleware/error.js';

// Setup Express
const app = express();

// Needed to resolve paths when using ES Modules (import/export)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ==========================================
// 1. GLOBAL MIDDLEWARE
// ==========================================
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve static files from the 'public' folder
// This is what allows your index.html, dashboard.html, and deals.html to load!
app.use(express.static(path.join(__dirname, '../public')));

// Serve uploaded files (Trade Licenses, TIN, Escrow Proofs)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// ==========================================
// 2. HEALTH CHECK
// ==========================================
app.get('/health', (req, res) => {
    res.status(200).json({ status: 'success', message: 'AgriBridge API is running' });
});

// ==========================================
// 3. AUTHENTICATION ROUTES (No auth required)
// ==========================================
app.post(
    '/api/auth/register',
    upload.fields([
        { name: 'tradeLicenseFile', maxCount: 1 },
        { name: 'tinFile', maxCount: 1 }
    ]),
    authController.register
);

app.post('/api/auth/login', authController.login);
app.get('/api/auth/me', auth, authController.getMe);

// ==========================================
// 4. POST ROUTES (Sellers & Buyers)
// ==========================================
// Sellers only
app.post('/api/posts', auth, requireRole('seller'), requireVerified, postController.createPost);
app.get('/api/posts/my', auth, requireRole('seller'), postController.getMyPosts);

// Both can browse
app.get('/api/posts', auth, postController.getAllPosts);
app.get('/api/posts/:id', auth, postController.getPostById);

// ==========================================
// 5. DEAL & ESCROW ROUTES
// ==========================================
// Buyer requests a deal
app.post('/api/deals', auth, requireRole('buyer'), requireVerified, dealController.createDeal);

// View deals (Both roles use this, logic splits based on role inside controller)
app.get('/api/deals/my', auth, dealController.getMyDeals);
app.get('/api/deals/:id', auth, dealController.getDealById);

// Escrow Payment (Buyer uploads proof)
app.post(
    '/api/deals/:id/escrow/mark-paid',
    auth,
    requireRole('buyer'),
    upload.single('proof'),
    escrowController.markDepositPaid
);

// Deal Actions
app.post('/api/deals/:id/accept', auth, requireRole('seller'), dealController.acceptDeal);
app.post('/api/deals/:id/decline', auth, requireRole('seller'), dealController.declineDeal);
app.post('/api/deals/:id/confirm', auth, dealController.confirmDeal); // Dual confirmation

// ==========================================
// 6. ADMIN ROUTES (Protected)
// ==========================================
app.use('/api/admin', auth, requireRole('admin'));

app.get('/api/admin/users/pending', adminController.getPendingUsers);
app.post('/api/admin/users/:id/verify', adminController.verifyUser);

app.get('/api/admin/posts/pending', adminController.getPendingPosts);
app.post('/api/admin/posts/:id/approve', adminController.approvePost);

app.post('/api/admin/escrow/:dealId/confirm-deposit', adminController.confirmDeposit);
app.post('/api/admin/deals/:dealId/settle', adminController.settleDeal);

// ==========================================
// 7. CATCH-ALL & ERROR HANDLING
// ==========================================

// If a request comes in for an API route that doesn't exist, return a JSON 404
app.use('/api', (req, res) => {
    res.status(404).json({ ok: false, error: { message: 'API Route not found' } });
});

// If a browser requests a page that doesn't exist, send them back to the homepage
app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
        return res.sendFile(path.join(__dirname, '../public/index.html'));
    }
    next();
});

// Global Error Handler (must be the very last middleware)
app.use(notFound);
app.use(errorHandler);

// ==========================================
// 8. START SERVER
// ==========================================
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🚀 AgriBridge Server running on port ${PORT}`);
    console.log(`📁 Serving static files from: ${path.join(__dirname, '../public')}`);
});
