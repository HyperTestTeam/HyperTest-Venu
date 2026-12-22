const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const samples = [
  ['commission', 'Affiliate Commission Credited', '₹185.00 commission from order #ZLP-9482 has been added to your available balance.', 'earnings', 18 * MINUTE, false],
  ['flash_deal', 'Flash Deal Going Live Now', 'Up to 60% off on audio accessories for the next 4 hours. Share your link early for higher conversions.', 'flash-deals', 2 * HOUR, false],
  ['affiliate_order', 'New Order Through Your Link', 'A customer placed an order for Wireless Earbuds Pro using your shared affiliate link.', 'activity', 5 * HOUR, false],
  ['product', 'New Arrivals in Zaylo Store', 'Browse the latest bags, smartwatches, and everyday essentials for your next recommendation.', 'store', 7 * HOUR, true],
  ['payout', 'Payout Request Processed', 'Your withdrawal of ₹1,250.00 to HDFC Bank (•••• 4821) has been completed successfully.', 'earnings', 1 * DAY + 2 * HOUR, false],
  ['system', 'Coupon Redeemed & Expired', 'Coupon ZP-4MNP5ALXJX was redeemed for a 15% discount and is now marked as expired.', null, 1 * DAY + 5 * HOUR, true],
  ['membership', 'Explore Your Membership Benefits', 'Review your active ZayloPe partner perks, coin balance, and bonus milestones in My Account.', 'account', 1 * DAY + 8 * HOUR, false],
  ['account_security', 'New Sign-In Detected', 'We noticed a sign-in from Chrome on Windows. If this was you, no action is needed.', 'account', 2 * DAY + 3 * HOUR, true],
  ['commission', 'Bonus Commission Unlocked', 'You hit 10 orders this week! A ₹250.00 tier bonus has been credited to your earnings.', 'earnings', 3 * DAY + 4 * HOUR, false],
  ['product', 'Trending: Summer Travel Kit', 'High click-through rate reported this week on travel organizers and power banks.', 'top-deals', 4 * DAY + 2 * HOUR, true],
  ['affiliate_order', 'Order Confirmed & Shipped', 'Order #ZLP-9310 has shipped. Commission will move to available after the return window.', 'activity', 5 * DAY + 6 * HOUR, true],
  ['flash_deal', 'Weekend Mega Sale Preview', 'Early links for Saturday’s flash deals are ready in your dashboard.', 'flash-deals', 6 * DAY + 1 * HOUR, true],
  ['payout', 'Bank Details Verified', 'Your primary payout account has passed IFSC verification and is ready for withdrawals.', 'account', 8 * DAY + 4 * HOUR, true],
  ['system', 'New Guide for Sharing Links', 'Learn best practices for creating high-converting product posts across WhatsApp and Instagram.', 'learning', 10 * DAY + 3 * HOUR, true],
  ['product', 'Price Drop Alert: Smart Watch X2', 'Now ₹2,499 (down from ₹3,999). Great time to reshare your affiliate link.', 'store', 12 * DAY + 5 * HOUR, false],
  ['membership', 'Monthly Reward Coins Added', '120 Coupon Coins were added to your balance for staying active this month.', 'rewards', 15 * DAY + 2 * HOUR, true],
  ['account_security', 'Review Your Contact Details', 'Keep your email address and mobile number up to date to receive important payout alerts.', 'account', 18 * DAY + 6 * HOUR, true],
  ['system', 'Welcome to ZayloPe', 'Get started with a quick tour of the Learning Centre and create your first affiliate link.', 'learning', 21 * DAY + 4 * HOUR, true],
];

export function createMock(adaptPage, scenario) {
  const now = Date.now();
  const rows = scenario === 'empty' ? [] : samples.map(([category, title, message, route, offsetMs, isRead], index) => ({
    id: String(index + 1),
    category,
    title,
    message,
    created_at: new Date(now - offsetMs).toISOString(),
    is_read: isRead,
    action: route ? { destination: `/dashboard/${route}` } : undefined,
  }));
  let failList = scenario === 'error';
  let failWrite = scenario === 'mutation';
  const save = (items) => {
    if (failWrite) { failWrite = false; throw new Error(); }
    items.forEach((item) => { item.is_read = true; });
  };
  return {
    async getNotifications({ cursor, unread } = {}) {
      await new Promise((resolve) => setTimeout(resolve, scenario === 'slow' ? 2500 : 180));
      if (failList) { failList = false; throw new Error(); }
      const items = rows.filter((row) => (!unread || !row.is_read) && Number(row.id) > Number(cursor || 0));
      return adaptPage({ items: items.slice(0, 20), next_cursor: items.length > 20 ? items[19].id : null });
    },
    async getUnreadCount() { return rows.filter((row) => !row.is_read).length; },
    async markAsRead(id) { save(rows.filter((row) => row.id === id)); },
    async markAllAsRead() { save(rows); },
    async deleteNotification(id) {
      if (failWrite) { failWrite = false; throw new Error(); }
      const idx = rows.findIndex((row) => row.id === id);
      if (idx !== -1) rows.splice(idx, 1);
    },
    async clearAllNotifications() {
      if (failWrite) { failWrite = false; throw new Error(); }
      rows.splice(0, rows.length);
    },
  };
}
