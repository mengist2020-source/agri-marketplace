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

// Global Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../public'))); 

// ==========================================
// ROUTES
// ==========================================

// Public Auth Routes
app.post('/api/register', authController.register);
app.post('/api/admin/login', adminController.login);

// Admin Protected Routes
app.get('/api/admin/users', requireRole('Admin'), adminController.getUsers);

// Post Routes
app.get('/api/posts', requireAuth, postController.getAllPosts);
app.post('/api/posts', requireRole('Seller'), postController.createPost);

// Deal Routes
app.post('/api/deals', requireRole('Buyer'), dealController.createDeal);
app.get('/api/deals/my', requireAuth, dealController.getMyDeals);
app.post('/api/deals/:id/accept', requireRole('Seller'), dealController.acceptDeal);
app.post('/api/deals/:id/confirm', requireAuth, dealController.confirmDeal);

// Escrow Routes (Multer handles the file upload here)
app.post('/api/deals/:id/escrow/mark-paid', requireRole('Buyer'), upload.single('proof'), escrowController.markDepositPaid);

// ==========================================

// Serve HTML Pages
app.get('/', (req, res) => res.sendFile(path.join(__dirname, '../public/index.html')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running securely on port ${PORT}`));
