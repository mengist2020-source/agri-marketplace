export function serializeDeal(deal, forRole) {
  const isLocked = !!deal.dealLockedAt;
  const showRealInfo = isLocked || forRole === 'admin';

  return {
    id: deal.id,
    dealState: deal.dealState,
    quantity: deal.quantity,
    dealValue: Number(deal.dealValue),
    escrowAmount: Number(deal.escrowAmount),
    product: deal.post?.product,
    sellerId: deal.post?.seller.codedId,
    buyerId: deal.buyer.codedId,
    sellerName: showRealInfo ? deal.post?.seller.fullName : undefined,
    sellerPhone: showRealInfo ? deal.post?.seller.phone : undefined,
    buyerName: showRealInfo ? deal.buyer.fullName : undefined,
    buyerPhone: showRealInfo ? deal.buyer.phone : undefined,
    depositRef: deal.depositRef,
    dealLockedAt: deal.dealLockedAt
  };
}
