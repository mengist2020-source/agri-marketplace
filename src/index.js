constitutes express = require('express');
const cors = require('cors');
const path = require('path');
const jwt = require('jsonwebtoken');
const app = express();

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_for_dev';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Import Controllers
const authController = require('./controllers/authController');
const postController = require('./controllers/postController');
const dealController = require('./controllers/dealController');
const escrowController = require('./controllers/escrowController');

// Middleware
const requireAuth = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: "Access denied. Please log in." });
    }
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        res.status(401).json({ error: "Invalid token." });
    }
};

const requireRole = (role) => (req, res, next) => {
    if (req.user.role !== role) {
        return res.status(403).json({ error: `Access denied. Requires ${role} role.` });
    }
    next();
};

// --- ROUTES ---
app.post('/api/auth/login', authController.login);
app.post('/api/auth/register', authController.register);
app.get('/api/admin/users', requireAuth, requireRole('Admin'), authController.getUsers);
app.post('/api/admin/users/:id/approve', requireAuth, requireRole('Admin'), authController.approveUser);
app.get('/api/admin/posts', requireAuth, requireRole('Admin'), authController.getPosts);
app.post('/api/admin/posts/:id/approve', requireAuth, requireRole('Admin'), authController.approvePost);
app.get('/api/admin/deals', requireAuth, requireRole('Admin'), authController.getDeals);
app.post('/api/admin/deals/:id/approve', requireAuth, requireRole('Admin'), authController.approveDeal);

app.get('/api/posts', requireAuth, postController.getAllPosts);
app.post('/api/posts', requireAuth, requireRole('Seller'), postController.createPost);

app.post('/api/deals', requireAuth, requireRole('Buyer'), dealController.createDeal);
app.get('/api/deals/my', requireAuth, dealController.getMyDeals);
app.post('/api/deals/:id/accept', requireAuth, requireRole('Seller'), dealController.acceptDeal);
app.post('/api/deals/:id/confirm', requireAuth, dealController.confirmDeal);

app.post('/api/deals/:id/escrow/mark-paid', requireAuth, requireRole('Buyer'), escrowController.markDepositPaid);

// 🟢 THE PORT FIX (Required for Render Free Tier)
const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Server running securely on port ${PORT}`);
});
