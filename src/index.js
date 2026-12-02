const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

// Controllers
const authController = require('./controllers/authController');
const adminController = require('./controllers/adminController');
const postController = require('./controllers/postController');
const dealController = require('./controllers/dealController');
const escrowController = require('./controllers/escrowController');

// Middleware
const { requireAuth, requireRole } = require('./middleware/auth');
const { upload } = require('./middleware/upload');

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../public'))); 

// ==========================================
// DEBUG CHECKS (Look at Render logs for these!)
// ==========================================
console.log("--- DEBUGGING IMPORTS ---");
console.log("authController.register:", typeof authController.register);
console.log("adminController.login:", typeof adminController.login);
console.log("adminController.getUsers:", typeof adminController.getUsers);
console.log("postController.getAllPosts:", typeof postController.getAllPosts);
console.log("dealController.getMyDeals:", typeof dealController.getMyDeals);
console.log("requireAuth:", typeof requireAuth);
console.log("requireRole:", typeof requireRole);
console.log("upload:", typeof upload);
console.log("-------------------------");

// ==========================================
// ROUTES
// ==========================================

// 1. Auth
app.post('/api/register', authController.register);
app.post('/api/admin/login', adminController.login);
console.log("✅ Auth routes loaded");

// 2. Admin
app.get('/api/admin/users', requireRole('Admin'), adminController.getUsers);
console.log("✅ Admin routes loaded");

// 3. Posts
app.get('/api/posts', requireAuth, postController.getAllPosts);
app.post('/api/posts', requireRole('Seller'), postController.createPost);
console.log("✅ Post routes loaded");

// 4. Deals
app.post('/api/deals', requireRole('Buyer'), dealController.createDeal);
app.get('/api/deals/my', requireAuth, dealController.getMyDeals);
app.post('/api/deals/:id/accept', requireRole('Seller'), dealController.acceptDeal);
app.post('/api/deals/:id/confirm', requireAuth, dealController.confirmDeal);
console.log("✅ Deal routes loaded");

// 5. Escrow
app.post('/api/deals/:id/escrow/mark-paid', requireRole('Buyer'), upload.single('proof'), escrowController.markDepositPaid);
console.log("✅ Escrow routes loaded");

// Serve HTML Pages
app.get('/', (req, res) => res.sendFile(path.join(__dirname, '../public/index.html')));
console.log("✅ HTML routes loaded");

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Server running securely on port ${PORT}`));
