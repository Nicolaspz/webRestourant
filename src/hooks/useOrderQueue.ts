'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { getConnectionErrorMessage } from '@/services/api';
import { useSocket } from '@/contexts/SocketContext';
import { ordersService } from '@/services/orders';
import type { GroupedOrder, Order, OrderItem } from '@/types/orders';

export type OrderQueueArea = 'all' | 'kitchen' | 'bar' | `area:${string}`;

const DRINK_CATEGORY = /bebida|vinho|cocktail|sangria|gin|vodka|whisk|champan|espumante|aguardente|brandy|cognac|cerveja|refrigerante|sumo|água|agua/;
const isDrink = (item: OrderItem) => DRINK_CATEGORY.test(item.Product?.Category?.name?.trim().toLocaleLowerCase() ?? '');
const belongsToArea = (item: OrderItem, area: OrderQueueArea) => (area === 'all' || area.startsWith('area:')) || (area === 'bar' ? isDrink(item) : !isDrink(item));

function groupOrders(orders: Order[], area: OrderQueueArea): GroupedOrder[] {
  const groups = new Map<string, GroupedOrder>();
  orders.forEach(order => {
    const table = order.Session?.mesa?.number;
    const groupKey = table == null ? `pedido-${order.id}` : `mesa-${table}`;
    const visibleItems = order.items.filter(item => area === 'all' ? true : belongsToArea(item, area) && !item.canceled);
    if (visibleItems.length === 0) return;
    const group = groups.get(groupKey) ?? {
      id: groupKey, name: table == null ? (order.name || "Takeaway") : `Mesa ${table}`, created_at: order.created_at,
      Session: order.Session, items: [], orderIds: [], allPrepared: true,
    };
    group.items.push(...visibleItems.map(item => ({ ...item, sourceOrderId: order.id, orderedAt: order.created_at, waiterName: order.User?.name || 'Não identificado', awaitingStockPickup: item.awaitingStockPickup ?? Boolean(order.awaitingStockPickup) })));
    group.awaitingStockPickup = Boolean(group.awaitingStockPickup || order.awaitingStockPickup);
    group.orderIds.push(order.id);
    group.allPrepared = Boolean(group.allPrepared) && order.items.every(item => item.prepared || item.canceled);
    if (order.created_at > group.created_at) group.created_at = order.created_at;
    groups.set(groupKey, group);
  });
  return Array.from(groups.values()).sort((a, b) => (a.Session?.mesa?.number ?? 999999) - (b.Session?.mesa?.number ?? 999999));
}

export function useOrderQueue(organizationId?: string, area: OrderQueueArea = 'all') {
  const { socket } = useSocket();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadedScope,setLoadedScope]=useState('');
  const [loading, setLoading] = useState(true);
  const [pendingItems, setPendingItems] = useState<Set<string>>(() => new Set());
  const [pendingTables, setPendingTables] = useState<Set<string>>(() => new Set());
  const suppressSocketUntil = useRef(0);
  const requestId = useRef(0);
  const preparing = useRef(false);

  const refresh = useCallback(async (silent = false) => {
    if (!organizationId) return;
    const currentRequest = ++requestId.current;
    if (!silent) {setLoading(true);setOrders([]);}
    try {
      const data = await ordersService.list(organizationId, area.startsWith('area:') ? area.slice(5) : undefined);
      if (currentRequest === requestId.current) {setOrders(data);setLoadedScope(organizationId+"|"+area);}
    } catch (error:any) {
      if(currentRequest !== requestId.current)return;
      if(!silent || error?.response?.status===401 || error?.response?.status===403){setOrders([]);setLoadedScope('');}
      if (!silent) toast.error('Não foi possível carregar os pedidos.');
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [organizationId, area]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!socket || !organizationId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handleRefresh = (data: { organizationId?: string }) => {
      if (data.organizationId !== organizationId) return;
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(true), Math.max(180, suppressSocketUntil.current - Date.now()));
    };
    socket.on('orders_refresh', handleRefresh);
    const reconnect = () => void refresh(true);
    socket.on('connect', reconnect);
    return () => { clearTimeout(timer); socket.off('orders_refresh', handleRefresh); socket.off('connect', reconnect); };
  }, [organizationId, refresh, socket]);

  // Recover missed events when the socket is unavailable or the tab resumes.
  useEffect(() => {
    if (!organizationId) return;
    const recover = () => { if (document.visibilityState === 'visible') void refresh(true); };
    const timer = setInterval(recover, 15000);
    window.addEventListener('focus', recover);
    return () => { clearInterval(timer); window.removeEventListener('focus', recover); };
  }, [organizationId, refresh]);

  const updateItemStatus = useCallback(async (itemId: string, status: 'pendente' | 'em_preparacao' | 'pronto' | 'entregue') => {
    if (!organizationId) return;
    if (orders.some(order => order.items.some(item => item.id === itemId && item.readOnly && !item.canDeliverFish))) return;
    if (preparing.current) {
      toast.info('Aguarde a atualização do item anterior antes de marcar outro.', { toastId: 'preparing-item' });
      return;
    }
    const previousItem = orders.flatMap(order => order.items).find(item => item.id === itemId);
    preparing.current = true;
    setPendingItems(current => new Set(current).add(itemId));
    const prepared = status === 'pronto' || status === 'entregue';
    setOrders(current => current.map(order => ({ ...order, items: order.items.map(item => item.id === itemId ? { ...item, status, prepared, deliveredAt: status === 'entregue' ? new Date().toISOString() : null } : item) })));
    suppressSocketUntil.current = Date.now() + 900;
    try {
      const itemAreaId = orders.flatMap(order=>order.items).find(item=>item.id===itemId)?.areaId;
      if (previousItem?.canDeliverFish && previousItem.sourceItemId && itemAreaId) {
        await ordersService.updateFishStatus(previousItem.sourceItemId, itemAreaId, organizationId, status);
        if (status === 'entregue') setOrders(current => current.map(order => ({...order, items: order.items.filter(item => item.id !== itemId)})));
      } else await ordersService.updateItemStatus(itemId, status, organizationId, area.startsWith('area:') ? itemAreaId || area.slice(5) : undefined);
    } catch (error: any) {
      if (previousItem) setOrders(current => current.map(order => ({ ...order, items: order.items.map(item => item.id === itemId ? previousItem : item) })));
      const serverMessage = error.response?.data?.error || error.response?.data?.message;
      const message = getConnectionErrorMessage(error) || serverMessage ||
        (error.response?.status === 409
          ? 'O pedido foi alterado por outro utilizador. Atualize a lista e tente novamente.'
          : 'Não foi possível atualizar o item. Aguarde um momento, confirme o estado do pedido e tente novamente.');
      toast.error(message);
      void refresh(true);
    } finally {
      preparing.current = false;
      setPendingItems(current => { const next = new Set(current); next.delete(itemId); return next; });
    }
  }, [organizationId, pendingItems, orders, refresh, area]);

  const finishOrders = useCallback(async (group: GroupedOrder) => {
    if (!organizationId || pendingTables.has(group.id)) return;
    setPendingTables(current => new Set(current).add(group.id));
    const snapshot = orders;
    setOrders(current => current.filter(order => !group.orderIds.includes(order.id)));
    suppressSocketUntil.current = Date.now() + 1200;
    try {
      if (area.startsWith('area:')) {
        const areaIds = [...new Set(group.items.filter(item=>!item.readOnly).map(item=>item.areaId).filter((id): id is string=>Boolean(id)))];
        for (const id of areaIds) await ordersService.deliverArea(id, group.items.filter(item=>!item.readOnly&&item.areaId===id).map(item=>item.id), organizationId);
        await refresh(true);
      } else await ordersService.finishMany(group.orderIds, organizationId);
    } catch (error: any) {
      setOrders(snapshot);
      toast.error('Não foi possível concluir os pedidos. Atualize a lista e tente novamente.');
      void refresh(true);
    } finally {
      setPendingTables(current => { const next = new Set(current); next.delete(group.id); return next; });
    }
  }, [organizationId, orders, pendingTables, area, refresh]);

  const groupedOrders = useMemo(() => groupOrders(orders, area), [area, orders]);
  const hasPendingStockPickup = orders.some(order => {
    if (!order.awaitingStockPickup) return false;
    if (area === 'all') return true;
    return order.pendingStockAreas?.some(name => name?.trim().toLocaleLowerCase() === (area === 'bar' ? 'bar' : 'cozinha')) ?? false;
  });
  return { groupedOrders, loadedScope, hasPendingStockPickup, loading, pendingItems, pendingTables, refresh, updateItemStatus, finishOrders };
}
