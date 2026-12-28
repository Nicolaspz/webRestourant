'use client';

import { memo, useEffect, useState } from 'react';
import { Check, ChefHat, CircleCheck, Eye, Loader2, Settings2, PackageOpen, PackageCheck, Play } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { GroupedOrder } from '@/types/orders';

const timeAgo = (value: string, now = Date.now()) => {
  const minutes = Math.max(0, Math.floor((now - new Date(value).getTime()) / 60_000));
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `há ${hours} h` : `há ${Math.floor(hours / 24)} d`;
};

type Props = {
  overdueMinutes?: number;
  showAllItems?: boolean;
  canPrepare?: boolean;
  canFinish?: boolean;
  order: GroupedOrder;
  expanded: boolean;
  pendingItems: Set<string>;
  finishing: boolean;
  onToggleExpand: (id: string) => void;
  onManage?: (orderIds: string[]) => void;
  onUpdateStatus: (itemId: string, status: 'pendente' | 'em_preparacao' | 'pronto' | 'entregue') => void;
  onFinish: (order: GroupedOrder) => void;
};

export const OrderCard = memo(function OrderCard({ overdueMinutes, showAllItems = false, canPrepare = true, canFinish = true, order, expanded, pendingItems, finishing, onToggleExpand, onManage, onUpdateStatus, onFinish }: Props) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(timer); }, []);
  const allPrepared = order.allPrepared ?? (order.items.length > 0 && order.items.every(item => item.prepared || item.canceled));
  const actionableItems = order.items.filter(item => !item.readOnly);
  const allDelivered = actionableItems.length > 0 && actionableItems.every(item => item.deliveredAt || item.canceled);
  const readyToDeliver = actionableItems.length > 0 && actionableItems.every(item => item.prepared || item.canceled) && !allDelivered;
  const visibleItems = (expanded || showAllItems) ? order.items : order.items.slice(0, 3);

  return (
    <Card className={`overflow-hidden transition-colors ${allPrepared ? 'border-emerald-300 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20' : ''}`}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">{order.name}
              {allDelivered ? <Badge className="bg-sky-700 hover:bg-sky-700">Entregue</Badge> : allPrepared ? <Badge className="bg-emerald-600 hover:bg-emerald-600">Pronto</Badge> : order.items.some(item => item.status === 'em_preparacao') ? <Badge className="bg-amber-600 hover:bg-amber-600">Em preparação</Badge> : null}
            </CardTitle>
            <CardDescription>{order.orderIds.length} pedido(s) · último pedido {timeAgo(order.created_at, now)}</CardDescription>
          </div>
          <div className="flex gap-1">
            {!showAllItems && <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => onToggleExpand(order.id)} aria-label="Mostrar itens"><Eye className="h-4 w-4" /></Button>}
            {onManage && <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => onManage(order.orderIds)} aria-label="Gerir pedido"><Settings2 className="h-4 w-4" /></Button>}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-2 overflow-x-auto">
        {order.awaitingStockPickup && <div role="status" className="flex gap-3 rounded-xl border-2 border-amber-500 bg-amber-100 p-3 text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          <PackageOpen className="h-6 w-6 shrink-0" aria-hidden="true" />
          <div><p className="font-bold">Levantamento registado no economato</p><p className="text-sm">A entrega no economato continua pendente. Pode preparar e entregar o pedido normalmente.</p></div>
        </div>}
        {visibleItems.map(item => {
          const pending = pendingItems.has(item.id);
          const rawStatus = item.deliveredAt ? 'entregue' : item.status ?? (item.prepared ? 'pronto' : 'pendente');
          const status = rawStatus in {
            pendente: true, em_preparacao: true, pronto: true, entregue: true,
          } ? rawStatus as 'pendente' | 'em_preparacao' | 'pronto' | 'entregue' : 'pendente';
          const state = {
            pendente: { label: 'Pendente', next: 'em_preparacao' as const, action: item.canDeliverFish ? 'A preparar' : 'Iniciar preparação', icon: <Play className="h-4 w-4" />, style: 'border-slate-200 bg-slate-50 text-slate-700 dark:bg-slate-900' },
            em_preparacao: { label: item.canDeliverFish ? 'A preparar' : 'Em preparação', next: 'pronto' as const, action: item.canDeliverFish ? 'Feito' : 'Concluir preparação', icon: <ChefHat className="h-4 w-4" />, style: 'border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200' },
            pronto: { label: item.canDeliverFish ? 'Feito' : 'Pronto', next: 'entregue' as const, action: item.canDeliverFish ? 'Entregue' : 'Marcar entregue', icon: <CircleCheck className="h-4 w-4" />, style: 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200' },
            entregue: { label: 'Entregue', next: null, action: 'Entregue', icon: <PackageCheck className="h-4 w-4" />, style: 'border-sky-300 bg-sky-50 text-sky-900 dark:bg-sky-950/40 dark:text-sky-200' },
          }[status];
          const overdue = overdueMinutes !== undefined && !item.canceled && !item.prepared && status === 'pendente' && now - Date.parse(item.orderedAt || order.created_at) >= overdueMinutes * 60000;
          return <div key={item.id} className={`flex min-h-12 min-w-max flex-nowrap items-center gap-3 text-xs rounded-xl border px-3 py-2 ${item.canceled ? 'bg-destructive/5 opacity-60' : overdue ? 'border-amber-500 bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100' : state.style}`}>
            <div className="flex flex-1 flex-nowrap items-center gap-3 whitespace-nowrap">
              <div className="flex min-w-0 items-center gap-1.5">
                <p className={`whitespace-nowrap text-xs font-semibold ${item.canceled ? 'line-through' : ''}`}>{item.amount}{item.readOnly && item.unit ? ` ${item.unit}` : "×"} {item.Product.name}</p>

              </div>
              {item.readOnly && item.unitPrice !== undefined && <p className="whitespace-nowrap text-xs font-semibold">Preço: {Number(item.unitPrice).toLocaleString('pt-AO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Kz</p>}
              {item.readOnly && <p className="mt-1 text-sm font-semibold">Para: {item.sourceProductName}</p>}
              {item.Product.description?.trim() && <p className="whitespace-nowrap text-xs text-muted-foreground">{item.Product.description}</p>}
              {item.selectedIngredient && <p className="whitespace-nowrap text-xs font-semibold text-sky-800 dark:text-sky-200">Peixe escolhido: {item.selectedIngredient.name}</p>}
              {item.notes && <p className="whitespace-nowrap text-xs font-semibold text-amber-700">Observação: {item.notes}</p>}
              {item.canceled && <p className="text-xs text-destructive">Cancelado</p>}
            </div>
            <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">Pedido #{(item.sourceOrderId || order.orderIds[0] || '').slice(0,8)} · {new Date(item.orderedAt || order.created_at).toLocaleTimeString('pt-PT', {timeZone:'Africa/Luanda', hour:'2-digit', minute:'2-digit'})} · {timeAgo(item.orderedAt || order.created_at, now)} · Garçom: {item.waiterName || 'Não identificado'}</span>
            {overdue && <Badge variant="outline" className="border-amber-700 text-amber-900 dark:text-amber-100">Sem acção</Badge>}
            {item.areaName && <Badge variant="outline">{item.areaName}</Badge>}
            {!item.canceled && <Badge className={status === 'pendente' ? 'bg-slate-600' : status === 'em_preparacao' ? 'bg-amber-600' : status === 'pronto' ? 'bg-emerald-600' : 'bg-sky-700'}>{state.label}</Badge>}
            {(!item.readOnly || item.canDeliverFish) && !item.canceled && state.next && <Button variant="outline" size="sm" disabled={!canPrepare || pending} className="h-8 shrink-0 bg-background" onClick={() => onUpdateStatus(item.id, state.next!)} aria-label={`Avançar ${item.Product.name}: ${state.action}`}>
              {pending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : state.icon}{state.action}
            </Button>}
          </div>;
        })}
        {!showAllItems && !expanded && order.items.length > 3 && <Button variant="ghost" size="sm" className="w-full text-xs" onClick={() => onToggleExpand(order.id)}>Ver mais {order.items.length - 3} itens</Button>}
        {readyToDeliver && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">Todos os itens estão prontos. Marque-os como <strong>Entregue</strong> para concluir o pedido.</p>}
        {allDelivered && !canFinish && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Todos os itens foram entregues, mas o seu perfil não pode concluir o pedido. Peça ao administrador para ativar <strong>Pedidos — concluir atendimento</strong> no role.</p>}
        {canFinish && (allDelivered || readyToDeliver) && <Button className="mt-3 w-full bg-sky-700 hover:bg-sky-800" disabled={finishing} onClick={() => onFinish(order)}>
          {finishing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}{allDelivered ? "Fechar pedidos entregues" : "Entregar todos os itens"}
        </Button>}
      </CardContent>
    </Card>
  );
});
