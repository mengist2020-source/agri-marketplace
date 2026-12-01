const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken'); // We will add this package

const prisma = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_fallback_key';

// 1. Admin Login Logic
exports.login = async (req, res) => {
    try {
        const { phone, password } = req.body;
        const cleanPhone = String(phone).trim();

        // Find user by phone number
        const user = await prisma.user.findUnique({
            where: { phone: cleanPhone }
        });

        if (!user) {
            return res.status(401).json({ error: "Invalid phone number or password." });
        }

        // Check password
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ error: "Invalid phone number or password." });
        }

        // Create a Token valid for 1 day
        const token = jwt.sign(
            { userId: user.id, role: user.role }, 
            JWT_SECRET, 
            { expiresIn: '1d' }
        );

        res.status(200).json({ message: "Login successful", token });

    } catch (error) {
        console.error("Login Error:", error);
        res.status(500).json({ error: "Internal server error." });
    }
};

// 2. Get Users Logic (We added authentication to this)
exports.getUsers = async (req, res) => {
    try {
        const users = await prisma.user.findMany({
            select: {
                id: true,
                name: true,
                tradeLicense: true,
                tinNumber: true,
                role: true,
                city: true,
                phone: true,
                createdAt: true
            },
            orderBy: { createdAt: 'desc' }
        });

        res.status(200).json(users);
    } catch (error) {
        console.error("Error fetching users:", error);
        res.status(500).json({ error: "Failed to fetch users." });
    }
};
