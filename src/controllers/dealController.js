const prisma = require('../db');
const { serializeDeal } = require('../utils/serialize');

exports.createDeal = async (req, res) => {
    try {
        const { postId, quantity, offeredPrice } = req.body;
        const buyerId = req.user.userId;

        const post = await prisma.post.findUnique({ where: { id: Number(postId) } });
        if (!post) return res.status(404).json({ error: "Post not found." });

        const dealValue = Number(quantity) * Number(offeredPrice);
        const escrowAmount = dealValue * 0.10; 
        const buyerComm = dealValue * 0.02;    
        const sellerComm = dealValue * 0.02;   

        const newDeal = await prisma.dealRequest.create({
            data: {
                postId: Number(postId),
                buyerId: buyerId,
                quantity: Number(quantity),
                offeredPrice: Number(offeredPrice),
                dealValue,
                escrowAmount,
                buyerComm,
                sellerComm,
                dealState: 'requested'
            }
        });
        res.status(201).json({ ok: true, data: newDeal });
    } catch (error) {
        console.error("Create Deal Error:", error);
        res.status(500).json({ error: "Failed to create deal." });
    }
};

exports.getMyDeals = async (req, res) => {
    try {
        const userId = req.user.userId;
        const role = req.user.role;

        let deals;
        if (role === 'Buyer') {
            deals = await prisma.dealRequest.findMany({
                where: { buyerId: userId },
                include: { post: { include: { seller: true } }, buyer: true },
                orderBy: { createdAt: 'desc' }
            });
        } else {
            deals = await prisma.dealRequest.findMany({
                where: { post: { sellerId: userId } },
                include: { post: { include: { seller: true } }, buyer: true },
                orderBy: { createdAt: 'desc' }
            });
        }

        const serializedDeals = deals.map(d => serializeDeal(d, role));
        res.json({ ok: true, data: serializedDeals });
    } catch (error) {
        console.error("Get My Deals Error:", error);
        res.status(500).json({ error: "Failed to fetch deals." });
    }
};

exports.acceptDeal = async (req, res) => {
    try {
        const dealId = Number(req.params.id);
        const deal = await prisma.dealRequest.findUnique({ where: { id: dealId }, include: { post: true } });

        if (!deal) return res.status(404).json({ error: "Deal not found." });
        if (deal.post.sellerId !== req.user.userId) return res.status(403).json({ error: "Unauthorized." });
        if (deal.dealState !== 'buyer_marked_deposit_paid') return res.status(400).json({ error: "Deal not ready to accept." });

        const updatedDeal = await prisma.dealRequest.update({
            where: { id: dealId },
            data: { dealState: 'seller_accepted', sellerCommitAt: new Date() }
        });
        res.json({ ok: true, data: updatedDeal });
    } catch (error) { res.status(500).json({ error: "Failed to accept deal." }); }
};

exports.confirmDeal = async (req, res) => {
    try {
        const dealId = Number(req.params.id);
        const updatedDeal = await prisma.dealRequest.update({
            where: { id: dealId },
            data: { dealState: 'deal_locked', dealLockedAt: new Date() }
        });
        res.json({ ok: true, data: updatedDeal });
    } catch (error) { res.status(500).json({ error: "Failed to lock deal." }); }
};
