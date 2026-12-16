export function normalizeBackendNotification(item) {
  if (!item || typeof item !== 'object') return null;
  const numericId = Number(item.id);
  const createdMs = item.created_at ? new Date(item.created_at).getTime() : Date.now();
  return {
    id: Number.isFinite(numericId) ? `api-${numericId}` : String(item.id || `api-${Date.now()}`),
    apiId: Number.isFinite(numericId) ? numericId : null,
    title: item.title || 'Update',
    text: item.message || '',
    category: item.category || 'Announcement',
    actionLabel: item.action_label || '',
    actionRoute: item.action_route || '',
    sender: item.sender || 'ZayloPe Admin',
    createdAt: Number.isFinite(createdMs) ? createdMs : Date.now(),
    read: Boolean(item.is_read),
    source: 'backend',
  };
}
