const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Get all users for the admin dashboard
exports.getUsers = async (req, res) => {
    try {
        // Fetch all users, ordered by newest first. 
        // We DO NOT send the password back to the frontend for security.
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
            orderBy: {
                createdAt: 'desc'
            }
        });

        res.status(200).json(users);
    } catch (error) {
        console.error("Error fetching users:", error);
        res.status(500).json({ error: "Failed to fetch users from database." });
    }
};
