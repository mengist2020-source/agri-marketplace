const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const authController = require('./controllers/authController');
const adminController = require('./controllers/adminController');
const postController = require('./controllers/postController');
const dealController = require('./controllers/dealController');
const escrowController = require('./controllers/escrowController');

const { requireAuth, requireRole } = require('./middleware/auth');
const { upload } = require('./middleware/upload');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../public'))); 

// --- AUTH ---
app.post('/api/register', authController.register);
app.post('/api/admin/login', adminController.login); 

// --- ADMIN ROUTES ---
app.get('/api/admin/users', requireRole('Admin'), adminController.getUsers);
app.put('/api/admin/approve-user/:id', requireRole('Admin'), adminController.approveUser);

app.get('/api/admin/posts', requireRole('Admin'), adminController.getPosts);
app.put('/api/admin/approve-post/:id', requireRole('Admin'), adminController.approvePost);

app.get('/api/admin/deals', requireRole('Admin'), adminController.getDeals);
app.put('/api/admin/approve-deal/:id', requireRole('Admin'), adminController.approveDeal);

// --- MARKETPLACE ROUTES ---
app.get('/api/posts', requireAuth, postController.getAllPosts); // Buyers only see 'live'
app.post('/api/posts', requireRole('Seller'), postController.createPost); // Sellers create posts

app.post('/api/deals', requireRole('Buyer'), dealController.createDeal);
app.get('/api/deals/my', requireAuth, dealController.getMyDeals);
app.post('/api/deals/:id/accept', requireRole('Seller'), dealController.acceptDeal);
app.post('/api/deals/:id/confirm', requireAuth, dealController.confirmDeal);

app.post('/api/deals/:id/escrow/mark-paid', requireRole('Buyer'), upload.single('proof'), escrowController.markDepositPaid);

// --- SERVE HTML ---
app.get('/', (req, res) => res.sendFile(path.join(__dirname, '../public/index.html')));
app.get('/admin-login.html', (req, res) => res.sendFile(path.join(__dirname, '../public/admin-login.html')));
app.get('/admin.html', (req, res) => res.sendFile(path.join(__dirname, '../public/admin.html')));
app.get('/dashboard.html', (req, res) => res.sendFile(path.join(__dirname, '../public/dashboard.html')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
