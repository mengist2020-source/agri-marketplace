const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Admin: Get Pending Items
exports.getPendingItems = async (req, res) => {
    try {
        const items = await prisma.item.findMany({
            where: { isApproved: false },
            include: {
                supplier: {
                    select: { name: true, registrationId: true } // Includes S-ADM-100001
                }
            }
        });
        res.json(items);
    } catch (error) {
        res.status(500).json({ error: "Failed to load pending items" });
    }
};

// Admin: Approve Item
exports.approveItem = async (req, res) => {
    try {
        const { id } = req.params;
        await prisma.item.update({
            where: { id: parseInt(id) },
            data: { isApproved: true }
        });
        res.json({ message: "Item approved" });
    } catch (error) {
        res.status(500).json({ error: "Failed to approve item" });
    }
};
