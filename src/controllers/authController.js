const bcrypt = require('bcrypt');
const prisma = require('../db');

exports.register = async (req, res) => {
    try {
        const { name, tradeLicense, tinNumber, role, city, phone, password } = req.body;

        const cleanName = String(name).trim();
        const cleanTradeLicense = String(tradeLicense).trim();
        const cleanTin = String(tinNumber).trim();
        const cleanPhone = String(phone).trim();

        if (!/^\d{10}$/.test(cleanTin)) return res.status(400).json({ error: "TIN must be exactly 10 digits." });
        if (cleanTradeLicense.length < 5) return res.status(400).json({ error: "Trade License number is too short." });

        const existingUser = await prisma.user.findFirst({ where: { OR: [{ tinNumber: cleanTin }, { phone: cleanPhone }] } });
        if (existingUser) return res.status(400).json({ error: "This TIN or Phone number is already registered." });

        const hashedPassword = await bcrypt.hash(password, 10);
        
        await prisma.user.create({
            data: {
                name: cleanName,
                tradeLicense: cleanTradeLicense,
                tinNumber: cleanTin,
                role: ["Buyer", "Seller"].includes(role) ? role : "Buyer",
                city: city,
                phone: cleanPhone,
                password: hashedPassword,
                status: 'Pending' // 🟢 FORCED PENDING STATUS
            }
        });

        res.status(201).json({ message: "Registration successful! Your account is pending Admin approval." });
    } catch (error) {
        res.status(500).json({ error: "Internal server error. Please try again later." });
    }
};
