import { prisma } from '../db.js';
import { calculateEscrow, calculateCommissions } from '../utils/money.js';
import { serializeDeal } from '../utils/serialize.js';

export async function createDeal(req, res) {
  const { postId, quantity, offeredPrice } = req.body;
  const dealValue = Number(quantity) * Number(offeredPrice);
  const escrowAmount = calculateEscrow(dealValue);
  const comms = calculateCommissions(dealValue);

  const deal = await prisma.dealRequest.create({
    data: {
      postId, buyerId: req.user.sub, quantity: Number(quantity), 
      offeredPrice: Number(offeredPrice), dealValue, escrowAmount,
      buyerComm: comms.buyer, sellerComm: comms.seller,
      dealState: 'requested'
    }
  });
  res.json({ ok: true, data: deal });
}

export async function getMyDeals(req, res) {
  const role = req.user.role;
  const where = role === 'seller' ? { post: { sellerId: req.user.sub } } : { buyerId: req.user.sub };
    
  const deals = await prisma.dealRequest.findMany({
    where,
    include: { post: { include: { seller: true } }, buyer: true },
    orderBy: { createdAt: 'desc' }
  });
  
  res.json({ ok: true, data: deals.map(d => serializeDeal(d, role)) });
}

export async function acceptDeal(req, res) {
  await prisma.dealRequest.update({
    where: { id: req.params.id },
    data: { dealState: 'seller_accepted' }
  });
  res.json({ ok: true });
}

export async function confirmDeal(req, res) {
  const deal = await prisma.dealRequest.findUnique({ where: { id: req.params.id } });
  const isBuyer = req.user.role === 'buyer';
  const data = isBuyer ? { buyerCommitAt: new Date() } : { sellerCommitAt: new Date() };
  
  const buyerConfirmed = isBuyer ? true : !!deal.buyerCommitAt;
  const sellerConfirmed = !isBuyer ? true : !!deal.sellerCommitAt;

  if (buyerConfirmed && sellerConfirmed) {
    data.dealState = 'deal_locked';
    data.dealLockedAt = new Date();
  }

  const updated = await prisma.dealRequest.update({ where: { id: req.params.id }, data });
  res.json({ ok: true, data: updated });
}
