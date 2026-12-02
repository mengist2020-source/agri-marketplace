const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../db');
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_for_dev';

// 1. Login
exports.login = async (req, res) => {
    try {
        const { phone, password } = req.body;
        const user = await prisma.user.findUnique({ where: { phone: String(phone).trim() } });
        if (!user || !(await bcrypt.compare(password, user.password))) return res.status(401).json({ error: "Invalid credentials." });
        
        const token = jwt.sign({ userId: user.id, role: user.role }, JWT_SECRET, { expiresIn: '1d' });
        res.status(200).json({ token, role: user.role });
    } catch (error) { res.status(500).json({ error: "Internal server error." }); }
};

// 2. Fetch Users
exports.getUsers = async (req, res) => {
    const users = await prisma.user.findMany({ orderBy: { createdAt: 'desc' } });
    res.status(200).json(users);
};

// 3. Approve User & Generate ID (S-0001 / B-0001)
exports.approveUser = async (req, res) => {
    try {
        const user = await prisma.user.findUnique({ where: { id: Number(req.params.id) } });
        if (!user) return res.status(404).json({ error: "User not found" });

        const prefix = user.role === 'Seller' ? 'S' : 'B';
        const count = await prisma.user.count({ where: { role: user.role, status: 'Approved' } });
        const codedId = `${prefix}-${String(count + 1).padStart(4, '0')}`;

        const updated = await prisma.user.update({
            where: { id: user.id },
            data: { status: 'Approved', codedId }
        });
        res.json({ ok: true, data: updated });
    } catch (error) { res.status(500).json({ error: error.message }); }
};

// 4. Fetch All Posts (For Admin view)
exports.getPosts = async (req, res) => {
    try {
        const posts = await prisma.post.findMany({ 
            include: { seller: { select: { name: true, codedId: true } } },
            orderBy: { createdAt: 'desc' } 
        });
        res.status(200).json(posts);
    } catch (error) { res.status(500).json({ error: error.message }); }
};

// 5. Approve Post
exports.approvePost = async (req, res) => {
    try {
        const post = await prisma.post.update({
            where: { id: Number(req.params.id) },
            data: { status: 'live' }
        });
        res.json({ ok: true, data: post });
    } catch (error) { res.status(500).json({ error: error.message }); }
};

// 6. Fetch All Deals (For Admin view)
exports.getDeals = async (req, res) => {
    try {
        const deals = await prisma.dealRequest.findMany({
            include: { 
                post: { select: { product: true } },
                buyer: { select: { name: true, codedId: true } }
            },
            orderBy: { createdAt: 'desc' }
        });
        res.status(200).json(deals);
    } catch (error) { res.status(500).json({ error: error.message }); }
};

// 7. Approve Deal Offer
exports.approveDeal = async (req, res) => {
    try {
        const deal = await prisma.dealRequest.update({
            where: { id: Number(req.params.id) },
            data: { adminApproved: true }
        });
        res.json({ ok: true, data: deal });
    } catch (error) { res.status(500).json({ error: error.message }); }
};
