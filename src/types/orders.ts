export type OrderItem = {
  readOnly?: boolean;
  canDeliverFish?: boolean;
  unitPrice?: number;
  subtotal?: number;
  sourceItemId?: string;
  sourceProductName?: string;
  unit?: string;
  areaId?: string;
  areaName?: string;
  id: string;
  amount: number;
  notes?: string | null;
  prepared: boolean;
  status?: 'pendente' | 'em_preparacao' | 'pronto' | 'entregue';
  deliveredAt?: string | null;
  awaitingStockPickup?: boolean;
  canceled?: boolean;
  selectedIngredient?: { name: string } | null;
  Product: { id: string; name: string; description?: string | null; categoryId: string; Category?: { name: string } };
};

export type Order = {
  pendingStockAreas?: (string | null)[];
  awaitingStockPickup?: boolean;
  id: string;
  name?: string;
  created_at: string;
  Session: { mesa: { number: number; Category?: { name: string } } };
  items: OrderItem[];
};

export type GroupedOrder = {
  awaitingStockPickup?: boolean;
  id: string;
  name: string;
  created_at: string;
  Session: Order['Session'];
  items: OrderItem[];
  orderIds: string[];
  allPrepared?: boolean;
};
