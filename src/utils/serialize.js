function serializeDeal(deal, role) {
    const isLocked = deal.dealState === 'deal_locked';

    return {
        id: deal.id,
        product: deal.post.product,
        quantity: deal.quantity,
        dealValue: deal.dealValue,
        escrowAmount: deal.escrowAmount,
        dealState: deal.dealState,
        
        // Only reveal real names and phones if the deal is locked
        sellerId: deal.post.sellerId,
        sellerName: isLocked ? deal.post.seller.name : null,
        sellerPhone: isLocked ? deal.post.seller.phone : null,
        
        buyerId: deal.buyerId,
        buyerName: isLocked ? deal.buyer.name : null,
        buyerPhone: isLocked ? deal.buyer.phone : null,
        
        createdAt: deal.createdAt
    };
}

module.exports = { serializeDeal };
