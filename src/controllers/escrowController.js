const prisma = require('../db');

exports.markDepositPaid = async (req, res) => {
    try {
        const dealId = Number(req.params.id);
        const userId = req.user.userId;
        const { bankName, transactionRef } = req.body;

        if (!bankName || !transactionRef) {
            return res.status(400).json({ error: "Bank Name and Transaction Reference are required." });
        }

        const deal = await prisma.dealRequest.findUnique({ where: { id: dealId } });
        if (!deal) return res.status(404).json({ error: "Deal not found." });
        if (deal.buyerId !== userId) return res.status(403).json({ error: "Unauthorized." });
        if (!deal.adminApproved) return res.status(400).json({ error: "Deal not approved by Admin yet." });
        if (deal.dealState !== 'requested') return res.status(400).json({ error: "Escrow already marked as paid." });

        const updatedDeal = await prisma.dealRequest.update({
            where: { id: dealId },
            data: { 
                dealState: 'buyer_marked_deposit_paid',
                bankName: bankName,
                transactionRef: transactionRef,
                buyerCommitAt: new Date() 
            }
        });
        res.json({ ok: true, data: updatedDeal });
    } catch (err) {
        console.error("Escrow Error:", err);
        res.status(500).json({ error: "Failed to update deposit status." });
    }
};
