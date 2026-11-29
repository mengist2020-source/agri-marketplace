const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = new PrismaClient();

const register = async (req, res) => {
    try {
        const { email, password, name, role, location } = req.body;

        const existing = await prisma.user.findUnique({ where: { email } });
        if (existing) return res.status(400).json({ error: "Email already exists" });

        // Generate ID: B-ADM-100001
        const lastUser = await prisma.user.findFirst({
            where: { role: role, location: location },
            orderBy: { registrationId: 'desc' }
        });

        let sequence = 100001;
        if (lastUser && lastUser.registrationId) {
            const parts = lastUser.registrationId.split('-');
            sequence = parseInt(parts[2], 10) + 1;
        }
        const registrationId = `${role}-${location}-${sequence}`;

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const user = await prisma.user.create({
            data: { email, password: hashedPassword, name, role, location, registrationId }
        });

        res.status(201).json({ message: "Registration successful", userId: user.registrationId });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Server error during registration" });
    }
};

const login = async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) return res.status(404).json({ error: "User not found" });

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) return res.status(400).json({ error: "Invalid credentials" });

        const token = jwt.sign(
            { id: user.id, role: user.role, registrationId: user.registrationId },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({ token, role: user.role, userId: user.registrationId });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Server error during login" });
    }
};

module.exports = { register, login };
