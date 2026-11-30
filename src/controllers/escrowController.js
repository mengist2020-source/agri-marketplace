import { prisma } from '../db.js';

export async function markDepositPaid(req, res) {
  const deal = await prisma.dealRequest.update({
    where: { id: req.params.id },
    data: { 
      dealState: 'buyer_marked_deposit_paid',
      depositRef: req.body.depositReference,
      depositProof: req.file?.path || 'No proof uploaded'
    }
  });
  res.json({ ok: true, data: deal });
}
