function calculateEscrow(dealValue) {
    // Example: 10% escrow deposit
    return Number((dealValue * 0.10).toFixed(2));
}

function calculateCommissions(dealValue) {
    // Example: 2% buyer commission, 2% seller commission
    return {
        buyer: Number((dealValue * 0.02).toFixed(2)),
        seller: Number((dealValue * 0.02).toFixed(2))
    };
}

module.exports = { calculateEscrow, calculateCommissions };
