export function calculateEscrow(dealValue) {
  return Math.max(Number((dealValue * 0.10).toFixed(2)), 500);
}

export function calculateCommissions(dealValue) {
  // 1% total for platform, split 50/50
  const total = Number((dealValue * 0.01).toFixed(2));
  const perSide = Number((total / 2).toFixed(2));
  return { buyer: perSide, seller: perSide, total };
}
