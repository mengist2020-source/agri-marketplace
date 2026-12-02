const prisma = require('../db');

exports.markDepositPaid = async (req, res) => {
    try {
        const dealId = Number(req.params.id);
        const userId = req.user.userId; // From JWT middleware

        // 1. Security Check: Verify the deal exists and belongs to this Buyer
        const deal = await prisma.dealRequest.findUnique({
            where: { id: dealId }
        });

        if (!deal) {
            return res.status(404).json({ error: "Deal not found." });
        }

        if (deal.buyerId !== userId) {
            return res.status(403).json({ error: "Unauthorized. You are not the buyer for this deal." });
        }

        // 2. Handle the uploaded file
        // Since we use multer.memoryStorage(), req.file.buffer contains the file data.
        // In a production app, you would upload this buffer to Cloudinary/S3.
        // For now, we save a placeholder to prevent the app from crashing.
        const proofUrl = req.file ? 'https://dummyimage.com/600x400/000/fff&text=Proof+Uploaded' : 'No proof uploaded';
        
        const depositReference = req.body.depositReference || 'REF-MANUAL';

        // 3. Update the deal in the database
        const updatedDeal = await prisma.dealRequest.update({
            where: { id: dealId },
            data: { 
                dealState: 'buyer_marked_deposit_paid',
                depositRef: depositReference,
                depositProof: proofUrl
            }
        });

        // 4. Send success response
        res.json({ ok: true, data: updatedDeal });

    } catch (err) {
        console.error("Escrow Error:", err);
        res.status(500).json({ error: "Failed to update deposit status." });
    }
};
