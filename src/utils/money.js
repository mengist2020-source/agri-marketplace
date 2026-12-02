function calculateEscrow(dealValue) {
    return Number((dealValue * 0.10).toFixed(2));
}
function calculateCommissions(dealValue) {
    return { buyer: Number((dealValue * 0.02).toFixed(2)), seller: Number((dealValue * 0.02).toFixed(2)) };
}
// MUST use module.exports
module.exports = { calculateEscrow, calculateCommissions };
