const samples = [
  ['product', 'New arrivals in Zaylo Store', 'Browse the latest bags, accessories and everyday essentials for your next recommendation.', 'store'],
  ['flash_deal', 'Flash deals are live', 'Check the offer details and end times before sharing a deal.', 'flash-deals'],
  ['membership', 'Explore your membership benefits', 'Find your ZayloPe membership details in My Account.', 'account'],
  ['system', 'New guide for sharing affiliate links', 'Learn how to pick a product, create a link and share it with your audience.', 'learning'],
  ['account_security', 'Review your contact details', 'Keep your email address and mobile number up to date so you can receive important account updates.', 'account'],
  ['product', 'Discover today’s top deals', 'Compare products and check store availability.', 'top-deals'],
  ['system', 'A reminder about sharing offers', 'Prices and availability can change. Check the latest details before posting.'],
  ['system', 'Welcome to ZayloPe', 'Get started with a short tour of the Learning Centre.', 'learning'],
];

export function createMock(adaptPage, scenario) {
  const now = Date.now();
  const rows = scenario === 'empty' ? [] : samples.map(([category,title,message,route], index) => ({
    id: String(index + 1), category, title, message,
    created_at: new Date(now - (index ** 3 + 1) * 600000).toISOString(),
    is_read: index === 3 || index > 5,
    action: route && { destination: '/dashboard/' + route },
  }));
  let failList = scenario === 'error';
  let failWrite = scenario === 'mutation';
  const save = items => {
    if (failWrite) { failWrite = false; throw new Error(); }
    items.forEach(item => { item.is_read = true; });
  };
  return {
    async getNotifications({cursor, unread} = {}) {
      await new Promise(resolve => setTimeout(resolve, scenario === 'slow' ? 2500 : 180));
      if (failList) { failList = false; throw new Error(); }
      const items = rows.filter(row => (!unread || !row.is_read) && Number(row.id) > Number(cursor || 0));
      return adaptPage({ items: items.slice(0, 4), next_cursor: items.length > 4 ? items[3].id : null });
    },
    async getUnreadCount() { return rows.filter(row => !row.is_read).length; },
    async markAsRead(id) { save(rows.filter(row => row.id === id)); },
    async markAllAsRead() { save(rows); },
    async deleteNotification(id) {
      if (failWrite) { failWrite = false; throw new Error(); }
      const idx = rows.findIndex(row => row.id === id);
      if (idx !== -1) rows.splice(idx, 1);
    },
    async clearAllNotifications() {
      if (failWrite) { failWrite = false; throw new Error(); }
      rows.splice(0, rows.length);
    },
  };
}
