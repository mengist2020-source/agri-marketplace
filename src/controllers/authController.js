const bcrypt = require('bcrypt'); 
const jwt = require('jsonwebtoken');
const prisma = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_for_dev';

// 1. REGISTER
exports.register = async (req, res) => {
    try {
        const { name, tradeLicense, tinNumber, role, city, phone, password } = req.body;
        const hashedPassword = await bcrypt.hash(password, 10);
        
        const user = await prisma.user.create({
            data: {
                name,
                tradeLicense,
                tinNumber,
                role,
                city,
                phone: String(phone).trim(),
                password: hashedPassword
            }
        });
        res.status(201).json({ ok: true, message: "User registered. Wait for admin approval." });
    } catch (error) {
        console.error("Register Error:", error);
        res.status(500).json({ error: "Registration failed. Phone number might be in use." });
    }
};

// 2. LOGIN
exports.login = async (req, res) => {
    try {
        const { phone, password } = req.body;
        const user = await prisma.user.findUnique({ where: { phone: String(phone).trim() } });
        
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ error: "Invalid credentials." });
        }

        if (user.status === 'Pending' && user.role !== 'Admin') {
            return res.status(403).json({ error: "Your account is pending Admin approval." });
        }
        
        const token = jwt.sign(
            { userId: user.id, role: user.role, codedId: user.codedId }, 
            JWT_SECRET, 
            { expiresIn: '1d' }
        );
        
        res.status(200).json({ token, role: user.role, name: user.name, codedId: user.codedId });
    } catch (error) { 
        console.error("Login Error:", error);
        res.status(500).json({ error: "Internal server error." }); 
    }
};

// 3. ADMIN: GET USERS
exports.getUsers = async (req, res) => {
    try {
        const users = await prisma.user.findMany({ orderBy: { createdAt: 'desc' } });
        res.status(200).json(users);
    } catch (error) { res.status(500).json({ error: "Failed to fetch users." }); }
};

// 4. ADMIN: APPROVE USER
exports.approveUser = async (req, res) => {
    try {
        const user = await prisma.user.findUnique({ where: { id: Number(req.params.id) } });
        if (!user) return res.status(404).json({ error: "User not found" });

        let prefix = 'B'; 
        if (user.role === 'Seller') prefix = 'S';
        if (user.role === 'Admin') prefix = 'A'; 

        let nextNum = 1;
        let codedId = "";
        let isUnique = false;
        
        while (!isUnique) {
            codedId = `${prefix}-${String(nextNum).padStart(4, '0')}`;
            const existing = await prisma.user.findUnique({ where: { codedId } });
            if (!existing) { isUnique = true; } else { nextNum++; }
        }

        const updated = await prisma.user.update({
            where: { id: user.id },
            data: { status: 'Approved', codedId }
        });
        res.json({ ok: true, data: updated });
    } catch (error) { res.status(500).json({ error: error.message }); }
};

// 5. ADMIN: GET POSTS
exports.getPosts = async (req, res) => {
    try {
        const posts = await prisma.post.findMany({ include: { seller: true }, orderBy: { createdAt: 'desc' } });
        res.status(200).json(posts);
    } catch (error) { res.status(500).json({ error: "Failed to fetch posts." }); }
};

// 6. ADMIN: APPROVE POST
exports.approvePost = async (req, res) => {
    try {
        const post = await prisma.post.update({ where: { id: Number(req.params.id) }, data: { status: 'live' } });
        res.json({ ok: true, data: post });
    } catch (error) { res.status(500).json({ error: error.message }); }
};

// 7. ADMIN: GET DEALS
exports.getDeals = async (req, res) => {
    try {
        const deals = await prisma.dealRequest.findMany({
            include: { post: true, buyer: true },
            orderBy: { createdAt: 'desc' }
        });
        res.status(200).json(deals);
    } catch (error) { res.status(500).json({ error: "Failed to fetch deals." }); }
};

// 8. ADMIN: APPROVE DEAL
exports.approveDeal = async (req, res) => {
    try {
        const deal = await prisma.dealRequest.update({ where: { id: Number(req.params.id) }, data: { adminApproved: true } });
        res.json({ ok: true, data: deal });
    } catch (error) { res.status(500).json({ error: error.message }); }
};
