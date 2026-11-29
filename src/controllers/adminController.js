const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const getPendingItems = async (req, res) => {
    try {
        const items = await prisma.item.findMany({
            where: { isApproved: false },
            include: { supplier: { select: { name: true, registrationId: true } } }
        });
        res.json(items);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to load pending items" });
    }
};

const approveItem = async (req, res) => {
    try {
        const { id } = req.params;
        await prisma.item.update({
            where: { id: parseInt(id) },
            data: { isApproved: true }
        });
        res.json({ message: "Item approved" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to approve item" });
    }
};

module.exports = { getPendingItems, approveItem };
