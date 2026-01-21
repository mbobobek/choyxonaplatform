type OrderPayload = {
  tenantId: string;
  venueId: string;
  nodeId: string;
  roomId: string;
  items: { name: string; qty: number }[];
  totalPrice: number;
  completedAt: string;
};

export const pushOrderToCloud = async (payload: OrderPayload) => {
  const baseUrl = process.env.CLOUD_API_URL;
  if (!baseUrl) {
    throw new Error('CLOUD_API_URL is not set');
  }
  const res = await fetch(`${baseUrl}/sync/orders/push`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`cloud-sync failed: ${res.status} ${text.trim()}`);
  }
  return res.json().catch(() => ({}));
};
