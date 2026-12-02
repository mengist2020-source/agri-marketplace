const prisma = require('../db');

exports.markDepositPaid = async (req, res) => {
    try {
        // req.file.buffer holds the file. For now, we use a dummy URL.
        const proofUrl = req.file ? 'https://dummyimage.com/600x400/000/fff&text=Proof+Uploaded' : 'No proof uploaded';

        const deal = await prisma.dealRequest.update({
            where: { id: Number(req.params.id) },
            data: { 
                dealState: 'buyer_marked_deposit_paid',
                depositRef: req.body.depositReference || 'REF-MANUAL',
                depositProof: proofUrl
            }
        });
        res.json({ ok: true, data: deal });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to update deposit status." });
    }
};
