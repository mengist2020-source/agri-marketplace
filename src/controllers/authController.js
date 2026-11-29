const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Supplier: Create Item
exports.createItem = async (req, res) => {
    try {
        const { itemType, price, grade, localArea } = req.body;
        
        const item = await prisma.item.create({
            data: {
                supplierId: req.user.id, // From JWT
                itemType,
                price: parseFloat(price),
                grade,
                localArea,
                isApproved: false
            }
        });

        res.status(201).json({ message: "Item posted successfully", item });
    } catch (error) {
        res.status(500).json({ error: "Failed to post item" });
    }
};

// Buyer: Get Approved Items
exports.getApprovedItems = async (req, res) => {
    try {
        const items = await prisma.item.findMany({
            where: { isApproved: true },
            include: {
                supplier: {
                    select: { name: true, registrationId: true }
                }
            }
        });
        res.json(items);
    } catch (error) {
        res.status(500).json({ error: "Failed to load items" });
    }
};

// Buyer: Make an Offer (Create Deal)
exports.makeOffer = async (req, res) => {
    try {
        const { itemId, offeredPrice } = req.body;

        const deal = await prisma.deal.create({
            data: {
                itemId: parseInt(itemId),
                buyerId: req.user.id,
                agreedPrice: parseFloat(offeredPrice),
                status: "PENDING"
            }
        });

        res.status(201).json({ message: "Offer sent successfully", deal });
    } catch (error) {
        res.status(500).json({ error: "Failed to send offer" });
    }
};
