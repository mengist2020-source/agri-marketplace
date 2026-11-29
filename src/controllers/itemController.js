const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// 1. Supplier: Create/Post a new item
exports.createItem = async (req, res) => {
    try {
        const { itemType, price, grade, localArea } = req.body;
        
        const item = await prisma.item.create({
            data: {
                supplierId: req.user.id, // Gets the ID from the logged-in user's token
                itemType,
                price: parseFloat(price),
                grade,
                localArea,
                isApproved: false // Items must be approved by admin before buyers see them
            }
        });

        res.status(201).json({ message: "Item posted successfully", item });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to post item" });
    }
};

// 2. Buyer: Get all approved items
exports.getApprovedItems = async (req, res) => {
    try {
        const items = await prisma.item.findMany({
            where: { isApproved: true },
            include: {
                supplier: {
                    select: { name: true, registrationId: true } // Shows seller ID (e.g., S-ADM-100001)
                }
            }
        });
        res.json(items);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to load items" });
    }
};

// 3. Buyer: Make an offer (Create a Deal)
exports.makeOffer = async (req, res) => {
    try {
        const { itemId, offeredPrice } = req.body;

        // Check if the item exists and is approved
        const item = await prisma.item.findUnique({
            where: { id: parseInt(itemId) }
        });

        if (!item || !item.isApproved) {
            return res.status(400).json({ error: "Item not found or not approved yet" });
        }

        const deal = await prisma.deal.create({
            data: {
                itemId: parseInt(itemId),
                buyerId: req.user.id, // Gets the buyer's ID from the token
                agreedPrice: parseFloat(offeredPrice),
                status: "PENDING"
            }
        });

        res.status(201).json({ message: "Offer sent successfully", deal });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to send offer" });
    }
};
