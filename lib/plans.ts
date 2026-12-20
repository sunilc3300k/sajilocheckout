export const FREE_MONTHLY_ORDER_LIMIT = 20;

export function getEffectiveOrderLimit(
  monthlyOrderLimit: number,
  subscriptionExpiresAt: Date | null,
  now = new Date(),
) {
  if (subscriptionExpiresAt && subscriptionExpiresAt.getTime() <= now.getTime()) {
    return FREE_MONTHLY_ORDER_LIMIT;
  }
  return monthlyOrderLimit;
}
