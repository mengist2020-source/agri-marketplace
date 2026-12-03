const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();

// ==========================================
// 1. IMPORTS
// ==========================================
const authController = require('./controllers/authController');
const adminController = require('./controllers/adminController');
const postController = require('./controllers/postController');
const dealController = require('./controllers/dealController');
const escrowController = require('./controllers/escrowController');

const { requireAuth, requireRole } = require('./middleware/auth');

// ==========================================
// 2. MIDDLEWARE
// ==========================================
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../public'))); 

// ==========================================
// 3. ROUTES
// ==========================================

// --- AUTHENTICATION ---
app.post('/api/register', authController.register);
app.post('/api/admin/login', adminController.login); 

// --- ADMIN DASHBOARD ---
app.get('/api/admin/users', requireRole('Admin'), adminController.getUsers);
app.put('/api/admin/approve-user/:id', requireRole('Admin'), adminController.approveUser);

app.get('/api/admin/posts', requireRole('Admin'), adminController.getPosts);
app.put('/api/admin/approve-post/:id', requireRole('Admin'), adminController.approvePost);

app.get('/api/admin/deals', requireRole('Admin'), adminController.getDeals);
app.put('/api/admin/approve-deal/:id', requireRole('Admin'), adminController.approveDeal);

// --- MARKETPLACE (POSTS) ---
app.get('/api/posts', requireAuth, postController.getAllPosts);
app.post('/api/posts', requireRole('Seller'), postController.createPost);

// --- DEALS & ESCROW ---
app.post('/api/deals', requireRole('Buyer'), dealController.createDeal);
app.get('/api/deals/my', requireAuth, dealController.getMyDeals);
app.post('/api/deals/:id/accept', requireRole('Seller'), dealController.acceptDeal);
app.post('/api/deals/:id/confirm', requireAuth, dealController.confirmDeal);

// --- ESCROW PAYMENT ---
app.post('/api/deals/:id/escrow/mark-paid', requireRole('Buyer'), escrowController.markDepositPaid);

// --- SERVE HTML PAGES ---
app.get('/', (req, res) => res.sendFile(path.join(__dirname, '../public/index.html')));
app.get('/admin-login.html', (req, res) => res.sendFile(path.join(__dirname, '../public/admin-login.html')));
app.get('/admin.html', (req, res) => res.sendFile(path.join(__dirname, '../public/admin.html')));
app.get('/dashboard.html', (req, res) => res.sendFile(path.join(__dirname, '../public/dashboard.html')));

// ==========================================
// 4. START SERVER
// ==========================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Server running securely on port ${PORT}`);
});
