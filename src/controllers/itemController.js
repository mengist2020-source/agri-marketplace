const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const createItem = async (req, res) => {
    try {
        const { itemType, price, grade, localArea } = req.body;
        const item = await prisma.item.create({
            data: {
                supplierId: req.user.id,
                itemType, price: parseFloat(price), grade, localArea, isApproved: false
            }
        });
        res.status(201).json({ message: "Item posted successfully", item });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to post item" });
    }
};

const getApprovedItems = async (req, res) => {
    try {
        const items = await prisma.item.findMany({
            where: { isApproved: true },
            include: { supplier: { select: { name: true, registrationId: true } } }
        });
        res.json(items);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to load items" });
    }
};

const makeOffer = async (req, res) => {
    try {
        const { itemId, offeredPrice } = req.body;
        const deal = await prisma.deal.create({
            data: {
                itemId: parseInt(itemId), buyerId: req.user.id,
                agreedPrice: parseFloat(offeredPrice), status: "PENDING"
            }
        });
        res.status(201).json({ message: "Offer sent successfully", deal });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to send offer" });
    }
};

module.exports = { createItem, getApprovedItems, makeOffer };
