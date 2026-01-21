export type OrderStatus = 'new' | 'accepted' | 'completed';

export type OrderItem = {
  name: string;
  qty: number;
};

export type Order = {
  orderId: string;
  tableId: string;
  items: OrderItem[];
  status: OrderStatus;
  createdAt: string;
};
