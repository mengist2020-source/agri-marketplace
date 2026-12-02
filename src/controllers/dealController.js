const prisma = require('../db');
const { calculateEscrow, calculateCommissions } = require('../utils/money');
const { serializeDeal } = require('../utils/serialize');

// Security check to ensure users only modify their own deals
async function verifyDealAccess(dealId, userId, role) {
    const deal = await prisma.dealRequest.findUnique({ 
        where: { id: Number(dealId) }, 
        include: { post: true } 
    });
    if (!deal) throw new Error("Deal not found");
    if (role === 'Buyer' && deal.buyerId !== userId) throw new Error("Unauthorized");
    if (role === 'Seller' && deal.post.sellerId !== userId) throw new Error("Unauthorized");
    return deal;
}

exports.createDeal = async (req, res) => {
    try {
        const { postId, quantity, offeredPrice } = req.body;
        const dealValue = Number(quantity) * Number(offeredPrice);
        const escrowAmount = calculateEscrow(dealValue);
        const comms = calculateCommissions(dealValue);
  
        const deal = await prisma.dealRequest.create({
            data: {
                postId: Number(postId), 
                buyerId: req.user.userId,
                quantity: Number(quantity), 
                offeredPrice: Number(offeredPrice), 
                dealValue, 
                escrowAmount,
                buyerComm: comms.buyer, 
                sellerComm: comms.seller,
                dealState: 'requested'
            }
        });
        res.json({ ok: true, data: deal });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.getMyDeals = async (req, res) => {
    try {
        const role = req.user.role;
        const where = role === 'Seller' 
            ? { post: { sellerId: req.user.userId } } 
            : { buyerId: req.user.userId };
      
        const deals = await prisma.dealRequest.findMany({
            where,
            include: { post: { include: { seller: true } }, buyer: true },
            orderBy: { createdAt: 'desc' }
        });
    
        res.json({ ok: true, data: deals.map(d => serializeDeal(d, role)) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.acceptDeal = async (req, res) => {
    try {
        await verifyDealAccess(req.params.id, req.user.userId, 'Seller');
        await prisma.dealRequest.update({
            where: { id: Number(req.params.id) },
            data: { dealState: 'seller_accepted' }
        });
        res.json({ ok: true });
    } catch (err) {
        res.status(403).json({ error: err.message });
    }
};

exports.confirmDeal = async (req, res) => {
    try {
        const deal = await verifyDealAccess(req.params.id, req.user.userId, req.user.role);
        const isBuyer = req.user.role === 'Buyer';
        const data = isBuyer ? { buyerCommitAt: new Date() } : { sellerCommitAt: new Date() };
    
        const buyerConfirmed = isBuyer ? true : !!deal.buyerCommitAt;
        const sellerConfirmed = !isBuyer ? true : !!deal.sellerCommitAt;
  
        if (buyerConfirmed && sellerConfirmed) {
            data.dealState = 'deal_locked';
            data.dealLockedAt = new Date();
        }
  
        const updated = await prisma.dealRequest.update({ 
            where: { id: Number(req.params.id) }, 
            data 
        });
        res.json({ ok: true, data: updated });
    } catch (err) {
        res.status(403).json({ error: err.message });
    }
};
