const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = new PrismaClient();

// REGISTER FUNCTION
const register = async (req, res) => {
    try {
        const { email, password, name, role, location } = req.body;

        // Check if user exists
        const existing = await prisma.user.findUnique({ where: { email } });
        if (existing) return res.status(400).json({ error: "Email already exists" });

        // ==========================================
        // ⚠️ TEMPORARY ADMIN HACK ⚠️
        // If the email is admin@agribridge.com, force the role to ADMIN
        let finalRole = role;
        if (email === 'admin@agribridge.com') {
            finalRole = 'ADMIN';
        }
        // ==========================================

        // Generate Registration ID (e.g., B-ADM-100001 or ADMIN-ADM-100001)
        const lastUser = await prisma.user.findFirst({
            where: { role: finalRole, location: location },
            orderBy: { registrationId: 'desc' }
        });

        let sequence = 100001; // Start at 100001
        
        if (lastUser && lastUser.registrationId) {
            const parts = lastUser.registrationId.split('-');
            sequence = parseInt(parts[2], 10) + 1;
        }

        const registrationId = `${finalRole}-${location}-${sequence}`;

        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Create User in Database
        const user = await prisma.user.create({
            data: {
                email,
                password: hashedPassword,
                name,
                role: finalRole, // Uses the hacked role if it's the admin email
                location,
                registrationId
            }
        });

        res.status(201).json({ 
            message: "Registration successful", 
            userId: user.registrationId 
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Server error during registration" });
    }
};

// LOGIN FUNCTION
const login = async (req, res) => {
    try {
        const { email, password } = req.body;

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) return res.status(404).json({ error: "User not found" });

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) return res.status(400).json({ error: "Invalid credentials" });

        // Generate JWT Token
        const token = jwt.sign(
            { id: user.id, role: user.role, registrationId: user.registrationId },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({ 
            token, 
            role: user.role,
            userId: user.registrationId 
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Server error during login" });
    }
};

module.exports = { register, login };
