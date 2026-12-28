'use client';
import { filterPosProducts, popularCategories } from '@/utils/posProductSearch';
import { OrderManagerModal } from '@/components/dashboard/order/OrderManagerModal';
import { useAccess } from '@/contexts/AccessContext';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cachedGet, setupAPIClient } from '@/services/api';
import { useSocket } from '@/contexts/SocketContext';
import { Mesa } from '@/types/product';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ProductImage } from '@/components/ProductImage';
import { CenterScreenLoader } from '@/components/ui/center-screen-loader';
import { toast } from 'react-toastify';
import { Armchair, ArrowLeft, CreditCard, Loader2, Minus, Plus, Printer, Search, Send, X } from 'lucide-react';

type PosProduct = {
  orderCount?: number;
  allowSalesWithoutStock?: boolean;
  id: string;
  name: string;
  description?: string;
  banner?: string | null;
  isIgredient: boolean;
  isDerived?: boolean;
  requiresFishSelection?: boolean;
  is_fractional?: boolean;
  unit?: string;
  recipeItems?: Array<{ quantity: number }>;
  fishOptions?: Array<{ id: string; name: string; unit: string; is_fractional: boolean; availableQuantity: number; price: number }>;
  Category?: { id: string; name: string } | null;
  PrecoVenda?: Array<{ preco_venda: number | string }>;
};
type CartLine = { id: string; product: PosProduct; quantity: number; unitPrice?: number; selectedIngredientId?: string; selectedIngredientName?: string; selectedIngredientUnit?: string; selectedIngredientQuantity?: number };
type MufeteEntry = { id: string; fishId: string };
type MesaOrderItem = { id: string; amount: number; canceled?: boolean; prepared: boolean; status?: 'pendente' | 'em_preparacao' | 'pronto'; deliveredAt?: string | null; Product?: { name: string }; selectedIngredient?: { name: string; unit: string } | null };
type MesaOrder = { id: string; name?: string | null; draft: boolean; items: MesaOrderItem[] };

const money = new Intl.NumberFormat('pt-AO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const amountOf = (product: PosProduct) => Number(product.PrecoVenda?.[0]?.preco_venda ?? 0);
const getMesaToken = (userId: string | undefined, mesaId: string) => `POS-${userId || 'caixa'}-${mesaId}`;

export function CashierPOS({
  organizationId,
  userId,
  mesas,
  loadingMesas,
  caixaAberto,
  onRefreshMesas,
  onOpenCheckout,
  onPrintConsumption,
  mode = 'cashier',
}: {
  organizationId: string;
  userId?: string;
  mesas: Mesa[];
  loadingMesas: boolean;
  caixaAberto: boolean;
  onRefreshMesas: () => Promise<void> | void;
  onOpenCheckout: (mesa: Mesa) => void;
  onPrintConsumption: (mesaNumber: number) => void;
  mode?: 'cashier' | 'waiter';
}) {
  const { can, access } = useAccess();
  const [managedOrderIds, setManagedOrderIds] = useState<string[]>([]);
  const [cancelMesa, setCancelMesa] = useState<Mesa | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [returnStock, setReturnStock] = useState(false);
  async function cancelOpening() {
    if (!cancelMesa?.sessaoAtiva?.id || busy || cancelReason.trim().length < 3) return;
    setBusy(true);
    try {
      const { data } = await api.post('/mesas/' + cancelMesa.id + '/cancel-attendance', { sessionId: cancelMesa.sessaoAtiva.id, motivo: cancelReason.trim(), devolverStock: returnStock });
      toast.success(data.mesaLivre ? 'Abertura cancelada. Mesa disponível, sem pagamento.' : 'Atendimento cancelado. Existe outro atendimento activo na mesa.');
      setCarts(current => ({ ...current, [cancelMesa.id]: [] }));
      setCancelMesa(null);
      await onRefreshMesas();
    } catch (error: any) { toast.error(error.response?.data?.error || 'Não foi possível cancelar a abertura.'); }
    finally { setBusy(false); }
  }
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsRefreshing, setProductsRefreshing] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [mesaSearch, setMesaSearch] = useState('');
  const [category, setCategory] = useState('Todas');
  const [selectedMesaId, setSelectedMesaId] = useState('');
  const [tableTab, setTableTab] = useState<'ocupadas' | 'livres'>('ocupadas');
  const [productEntryOpen, setProductEntryOpen] = useState(false);
  const [carts, setCarts] = useState<Record<string, CartLine[]>>({});
  const [busy, setBusy] = useState(false);
  const [emptyMesaToClose, setEmptyMesaToClose] = useState<Mesa | null>(null);
  const [productToConfigure, setProductToConfigure] = useState<PosProduct | null>(null);
  const [mufeteEntries, setMufeteEntries] = useState<MufeteEntry[]>([]);
  const [mesaOrders, setMesaOrders] = useState<MesaOrder[]>([]);
  const requestKey = useRef<string | null>(null);
  const { socket } = useSocket();
  const api = useMemo(() => setupAPIClient(), []);
  const isWaiter = mode === 'waiter';

  const loadMesaOrders = useCallback(async (mesaId: string) => {
    if (!isWaiter || !mesaId) return;
    try {
      const { data } = await api.get('/pos/tables/orders', { params: { organizationId, mesaId } });
      setMesaOrders(data || []);
    } catch {
      setMesaOrders([]);
    }
  }, [api, isWaiter, organizationId]);

  const loadProducts = useCallback(async (force = false) => {
    if (!organizationId) { setProductsLoading(false); return; }
    if (force) setProductsRefreshing(true);
    else setProductsLoading(true);
    try {
      const { data } = await cachedGet<PosProduct[]>('/pos/products', { organizationId }, 120_000, force);
      setProducts((data || []).filter(product => product.isIgredient === false && !['ingrediente', 'ingredientes'].includes(product.Category?.name?.trim().toLocaleLowerCase('pt') || '')));
    } catch {
      toast.error('Não foi possível carregar os produtos do POS.');
    } finally {
      setProductsLoading(false);
      setProductsRefreshing(false);
    }
  }, [organizationId]);

  useEffect(() => { void loadProducts(); }, [loadProducts]);
  useEffect(() => {
    if (!selectedMesaId && mesas.length) {
      const first = mesas.find(mesa => mesa.status === 'ocupada') || mesas.find(mesa => mesa.status === 'livre');
      if (first) setSelectedMesaId(first.id);
    } else if (selectedMesaId && !mesas.some(mesa => mesa.id === selectedMesaId)) {
      setSelectedMesaId('');
    }
  }, [mesas, selectedMesaId]);
  useEffect(() => {
    if (!socket || !organizationId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = (event: { organizationId?: string }) => {
      if (event.organizationId !== organizationId) return;
      clearTimeout(timer);
      timer = setTimeout(() => { void onRefreshMesas(); if (isWaiter && productEntryOpen && selectedMesaId) void loadMesaOrders(selectedMesaId); }, 250);
    };
    socket.on('orders_refresh', refresh);
    return () => { clearTimeout(timer); socket.off('orders_refresh', refresh); };
  }, [socket, organizationId, onRefreshMesas, isWaiter, productEntryOpen, selectedMesaId, loadMesaOrders]);

  async function manageTableOrders(mesa: Mesa) {
    if (busy || !can('orders.read') || !(can('orders.update') || can('orders.delete'))) return;
    setBusy(true);
    try {
      const {data} = await api.get('/pos/tables/orders', {params:{organizationId,mesaId:mesa.id}});
      const ids=(data as MesaOrder[]).map(order=>order.id);
      if (!ids.length) {toast.info('Esta mesa não tem pedidos para gerir.');return;}
      setManagedOrderIds(ids);
    } catch(error:any) {toast.error(error.response?.data?.error || 'Não foi possível carregar os pedidos.');}
    finally {setBusy(false);}
  }

  async function deliverWholeOrder(order: MesaOrder) {
    if (busy || !can('orders.finish') || !selectedMesaId) return;
    if (!window.confirm('Confirmar a entrega de todos os produtos deste pedido? Esta ação não fecha nem cobra a mesa.')) return;
    setBusy(true);
    try {
      await api.put('/orders/finish-many', {orderIds:[order.id],organizationId});
      toast.success('Pedido entregue. A mesa continua aberta.');
      await loadMesaOrders(selectedMesaId);
      await onRefreshMesas();
    } catch(error:any) {toast.error(error.response?.data?.error || 'Não foi possível entregar o pedido.');}
    finally {setBusy(false);}
  }

  const selectedMesa = mesas.find(mesa => mesa.id === selectedMesaId);
  const cart = selectedMesa ? carts[selectedMesa.id] || [] : [];
  const categories = useMemo(() => popularCategories(products), [products]);
  const visibleProducts = useMemo(() => filterPosProducts(products, productSearch, category), [products, productSearch, category]);
  const visibleMesas = useMemo(() => {
    const search = mesaSearch.trim().toLocaleLowerCase('pt');
    const status = tableTab === 'ocupadas' ? 'ocupada' : 'livre';
    return mesas.filter(mesa => mesa.status === status && (!search || `mesa ${mesa.number} ${mesa.areaName || ''}`.toLocaleLowerCase('pt').includes(search)));
  }, [mesas, mesaSearch, tableTab]);
  const occupiedCount = mesas.filter(mesa => mesa.status === 'ocupada').length;
  const freeCount = mesas.filter(mesa => mesa.status === 'livre').length;
  const waiterCanServe = (mesa: Mesa) => mesa.status === 'livre'
    || mesa.sessaoAtiva?.userId === userId
    || mesa.sessaoAtiva?.ownerRole === 'CAIXA';
  const cartTotal = cart.reduce((total, line) => total + (line.unitPrice ?? amountOf(line.product)) * line.quantity, 0);

  const addProduct = (product: PosProduct) => {
    if (!selectedMesa) { toast.info('Selecione uma mesa primeiro.'); return; }
    if (product.requiresFishSelection) {
      setProductToConfigure(product);
      setMufeteEntries([{ id: crypto.randomUUID(), fishId: '' }]);
      return;
    }
    setCarts(current => {
      const currentCart = current[selectedMesa.id] || [];
      const found = currentCart.find(line => line.product.id === product.id && !line.selectedIngredientId);
      return { ...current, [selectedMesa.id]: found
        ? currentCart.map(line => line.id === found.id ? { ...line, quantity: line.quantity + 1 } : line)
        : [...currentCart, { id: crypto.randomUUID(), product, quantity: 1 }] };
    });
  };

  const addConfiguredDish = () => {
    if (!selectedMesa || !productToConfigure) return;
    if (!mufeteEntries.length) return;
    const configured = mufeteEntries.map(entry => {
      const fish = productToConfigure.fishOptions?.find(option => option.id === entry.fishId);
      const stockQuantity = 1;
      const price = Number(fish?.price ?? 0);
      return { fish, stockQuantity, price };
    });
    if (configured.some(({ fish, stockQuantity, price }) => !fish || !Number.isFinite(stockQuantity) || stockQuantity <= 0 || !Number.isFinite(price) || price <= 0)) {
      toast.error('Para cada Mufete, selecione um peixe com stock e preço cadastrado.');
      return;
    }
    setCarts(current => ({ ...current, [selectedMesa.id]: [...(current[selectedMesa.id] || []), ...configured.map(({ fish, stockQuantity, price }) => ({
      id: crypto.randomUUID(), product: productToConfigure, quantity: 1, unitPrice: price,
      selectedIngredientId: fish!.id, selectedIngredientName: fish!.name, selectedIngredientQuantity: stockQuantity,
      selectedIngredientUnit: fish!.unit,
    }))] }));
    setProductToConfigure(null);
  };

  const updateMufeteEntry = (id: string, changes: Partial<MufeteEntry>) => setMufeteEntries(entries => entries.map(entry => entry.id === id ? { ...entry, ...changes } : entry));

  const adjustQuantity = (lineId: string, delta: number) => {
    if (!selectedMesa) return;
    setCarts(current => {
      const updated = (current[selectedMesa.id] || []).map(line => line.id === lineId ? { ...line, quantity: line.quantity + delta } : line).filter(line => line.quantity > 0);
      return { ...current, [selectedMesa.id]: updated };
    });
  };

  const beginProductEntry = async (mesa: Mesa) => {
    if (!caixaAberto || busy) return;
    setSelectedMesaId(mesa.id);
    if (isWaiter) void loadMesaOrders(mesa.id);
    setCategory('Todas');
    setProductSearch('');
    setProductEntryOpen(true);
    // Selecting products does not open a session or occupy the table.
  };

  const sendOrder = async () => {
    if (!selectedMesa || !cart.length || busy || !caixaAberto) return;
    setBusy(true);
    try {
      const idempotencyKey = requestKey.current || crypto.randomUUID();
      requestKey.current = idempotencyKey;
      await api.post('/orders/with-stock', {
        tableNumber: selectedMesa.number,
        organizationId,
        items: cart.map(line => ({ productId: line.product.id, amount: line.quantity, ...(line.selectedIngredientId ? { selectedIngredientId: line.selectedIngredientId, selectedIngredientQuantity: line.selectedIngredientQuantity } : {}) })),
        customerName: `Caixa — Mesa ${selectedMesa.number}`,
        clientToken: getMesaToken(userId, selectedMesa.id),
        idempotencyKey,
      });
      setCarts(current => ({ ...current, [selectedMesa.id]: [] }));
      requestKey.current = null;
      toast.success(`Pedido enviado para a Mesa ${selectedMesa.number}.`);
      if (isWaiter) void loadMesaOrders(selectedMesa.id);
      setTableTab('ocupadas');
      setProductEntryOpen(false);
      await onRefreshMesas();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Não foi possível enviar o pedido. O carrinho foi mantido.');
    } finally { setBusy(false); }
  };

  const closeMesa = async (mesa: Mesa) => {
    if (busy) return;
    setBusy(true);
    try {
      const { data } = await api.post('/pos/tables/close-empty', { mesaId: mesa.id, confirm: false });
      if (data?.reason === 'has_orders') {
        // Se já existe qualquer pedido, o checkout habitual continua obrigatório.
        onOpenCheckout(mesa);
      } else {
        setEmptyMesaToClose(mesa);
      }
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Não foi possível fechar a mesa.');
    } finally { setBusy(false); }
  };

  const confirmCloseEmptyMesa = async () => {
    if (!emptyMesaToClose || busy) return;
    const mesa = emptyMesaToClose;
    setBusy(true);
    try {
      const { data } = await api.post('/pos/tables/close-empty', { mesaId: mesa.id, confirm: true });
      if (data?.closed) {
        setEmptyMesaToClose(null);
        toast.success(`Mesa ${mesa.number} fechada sem cobrança.`);
        await onRefreshMesas();
      } else if (data?.reason === 'has_orders') {
        setEmptyMesaToClose(null);
        onOpenCheckout(mesa);
      }
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Não foi possível fechar a mesa.');
    } finally { setBusy(false); }
  };

  return <>{(loadingMesas || productsLoading) && <CenterScreenLoader />}<div className="min-h-full bg-muted/20 p-3 sm:p-5 lg:p-6">
    <div className="mx-auto flex max-w-[1800px] flex-col gap-4">
      {!isWaiter && !caixaAberto && <Card><CardContent className="p-4 text-sm text-muted-foreground">Abra o caixa no cabeçalho para começar a atender.</CardContent></Card>}

      <section className="rounded-2xl border bg-background p-3 shadow-sm sm:p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">Mesas</h1>
            <p className="text-sm text-muted-foreground">Escolha uma mesa para consultar, fechar ou adicionar um pedido.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-64"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={mesaSearch} onChange={event => setMesaSearch(event.target.value)} placeholder="Pesquisar mesa" className="pl-9" /></div>
            <Button type="button" variant="outline" disabled={loadingMesas || productsRefreshing} onClick={() => { void onRefreshMesas(); void loadProducts(true); if (isWaiter && selectedMesaId) void loadMesaOrders(selectedMesaId); }} aria-label="Atualizar mesas e produtos"><Loader2 className={`h-4 w-4 ${(loadingMesas || productsRefreshing) ? 'animate-spin' : 'hidden'}`} />{!(loadingMesas || productsRefreshing) && 'Atualizar'}</Button>
          </div>
        </div>
        <div role="tablist" aria-label="Estado das mesas" className="mb-4 inline-flex rounded-xl bg-muted p-1">
          <button type="button" role="tab" aria-selected={tableTab === 'ocupadas'} onClick={() => { setTableTab('ocupadas'); setProductEntryOpen(false); }} className={`rounded-lg px-4 py-2 text-sm font-medium ${tableTab === 'ocupadas' ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground'}`}>Ocupadas <span className="ml-1">({occupiedCount})</span></button>
          <button type="button" role="tab" aria-selected={tableTab === 'livres'} onClick={() => { setTableTab('livres'); setProductEntryOpen(false); }} className={`rounded-lg px-4 py-2 text-sm font-medium ${tableTab === 'livres' ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground'}`}>Livres <span className="ml-1">({freeCount})</span></button>
        </div>

        {!productEntryOpen && (loadingMesas ? <p className="py-6 text-center text-sm text-muted-foreground">A carregar mesas…</p>
          : visibleMesas.length ? <div className="pos-table-grid">{visibleMesas.map(mesa => isWaiter ? <button key={mesa.id} type="button" disabled={busy || !waiterCanServe(mesa)} onClick={() => void beginProductEntry(mesa)} className="rounded-xl border bg-card p-4 text-left shadow-sm transition-colors hover:border-primary/50 hover:bg-primary/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-55"><div className="mb-3 flex items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Armchair className="h-5 w-5" /></span><div><h2 className="font-semibold">Mesa {mesa.number}</h2><p className="text-xs text-muted-foreground">{mesa.areaName || 'Restaurante'}</p></div></div><Badge variant={mesa.status === 'ocupada' ? 'default' : 'secondary'}>{mesa.status === 'ocupada' ? 'Ocupada' : 'Livre'}</Badge></div><p className="text-sm text-muted-foreground">{waiterCanServe(mesa) ? 'Selecionar mesa' : `Em atendimento por ${mesa.sessaoAtiva?.ownerName || 'outro funcionário'}`}</p></button> : <article key={mesa.id} className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Armchair className="h-5 w-5" /></span><div><h2 className="font-semibold">Mesa {mesa.number}</h2><p className="text-xs text-muted-foreground">{mesa.areaName || 'Restaurante'}</p>{tableTab === 'ocupadas' && <p className="mt-1 text-xs text-muted-foreground">Aberta por: {mesa.sessaoAtiva?.ownerName || 'Utilizador não identificado'}</p>}</div></div><Badge variant={tableTab === 'ocupadas' ? 'default' : 'secondary'}>{tableTab === 'ocupadas' ? 'Ocupada' : 'Livre'}</Badge></div>
            {tableTab === 'ocupadas' ? <div className="grid gap-2 sm:grid-cols-2">{can('orders.read') && (can('orders.update') || can('orders.delete')) && <Button type="button" variant="outline" disabled={busy} onClick={() => void manageTableOrders(mesa)}>Gerir pedidos</Button>}<Button type="button" disabled={!caixaAberto || busy} onClick={() => void beginProductEntry(mesa)}><Plus className="mr-2 h-4 w-4" />Adicionar pedido</Button><Button type="button" variant="outline" disabled={busy} onClick={() => onPrintConsumption(mesa.number)}><Printer className="mr-2 h-4 w-4" />Consultar consumo</Button><Button type="button" variant="outline" className="sm:col-span-2 border-destructive/25 bg-destructive/5 text-destructive hover:bg-destructive/10 hover:text-destructive" disabled={!caixaAberto || busy} onClick={() => void closeMesa(mesa)}><CreditCard className="mr-2 h-4 w-4" />Fechar mesa</Button>{['SUPER ADMIN', 'ADMIN'].includes(access?.role || '') && can('invoices.delete') && !isWaiter && mesa.sessaoAtiva?.id && <Button type="button" variant="outline" className="sm:col-span-2 min-h-11 whitespace-normal" style={{ backgroundColor: "#fff1f2", color: "#991b1b", borderColor: "#fda4af" }} disabled={busy} onClick={() => { setCancelReason(''); setReturnStock(false); setCancelMesa(mesa); }}>Cancelar abertura sem pagar</Button>}</div>
              : <Button type="button" className="w-full" disabled={!caixaAberto || busy} onClick={() => void beginProductEntry(mesa)}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Armchair className="mr-2 h-4 w-4" />}Abrir mesa</Button>}
          </article>)}</div>
          : <div className="rounded-xl border border-dashed p-8 text-center"><p className="font-medium">{tableTab === 'ocupadas' ? 'Não há mesas ocupadas.' : 'Não há mesas livres.'}</p>{mesaSearch && <p className="mt-1 text-sm text-muted-foreground">Tente outra pesquisa.</p>}</div>)}
      </section>

      {productEntryOpen && selectedMesa && <>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-background px-4 py-3">
          <div><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Novo pedido</p><h2 className="text-lg font-bold">Mesa {selectedMesa.number}</h2></div>
          <Button type="button" variant="outline" disabled={busy} onClick={() => setProductEntryOpen(false)}><ArrowLeft className="mr-2 h-4 w-4" />Voltar às mesas</Button>
        </div>
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_380px]">
          <section className="min-w-0 rounded-2xl border bg-background p-3 shadow-sm sm:p-4">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-lg font-semibold">Selecionar produtos</h2><p className="text-xs text-muted-foreground">Toque num produto para o adicionar ao pedido.</p></div><div className="relative w-full sm:max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input autoComplete="off" value={productSearch} onChange={event => { setProductSearch(event.target.value); setCategory('Todas'); }} placeholder="Pesquisar produto" className="pl-9" /></div></div>
            <div className="mb-4 flex gap-2 overflow-x-auto pb-1">{categories.map(option => <Button key={option} type="button" size="sm" variant={category === option ? 'default' : 'outline'} onClick={() => { setCategory(option); setProductSearch(''); }} className="shrink-0">{option}</Button>)}</div>
            {productsLoading ? <div className="pos-product-grid">{Array.from({ length: 8 }, (_, index) => <div key={index} className="h-60 animate-pulse rounded-xl bg-muted" />)}</div>
              : visibleProducts.length ? <div className="pos-product-grid">{visibleProducts.map(product => <button key={product.id} type="button" disabled={!caixaAberto || busy} onClick={() => addProduct(product)} className="group overflow-hidden rounded-xl border bg-card text-left transition-all hover:border-primary hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"><ProductImage banner={product.banner} name={product.name} className="aspect-[4/3] w-full bg-muted object-cover" /><span className="block p-2.5"><span className="block truncate text-[11px] text-muted-foreground">{product.Category?.name || 'Sem categoria'}</span><span className="mt-1 block line-clamp-2 min-h-9 text-sm font-semibold">{product.name}</span><span className="mt-1.5 flex items-center justify-between gap-2"><span className="text-sm font-bold text-primary">{product.requiresFishSelection ? 'Preço definido no pedido' : `${money.format(amountOf(product))} Kz`}</span><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Plus className="h-4 w-4" /></span></span></span></button>)}</div>
              : <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{productSearch ? 'Nenhum produto corresponde à pesquisa.' : 'Não há produtos disponíveis.'}</div>}
          </section>

          <aside className="flex min-w-0 flex-col rounded-2xl border bg-background shadow-sm lg:sticky lg:top-4 lg:max-h-[calc(100dvh-7rem)]">
            <div className="border-b p-4"><h2 className="font-semibold">Pedido da Mesa {selectedMesa.number}</h2><p className="text-xs text-muted-foreground">{cart.reduce((sum, line) => sum + line.quantity, 0)} artigo(s) no novo pedido</p></div>
            {isWaiter && <div className="border-b p-4"><div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold">Pedidos enviados</h3><Button type="button" variant="ghost" size="sm" onClick={() => void loadMesaOrders(selectedMesa.id)}>Atualizar</Button></div>{can('orders.finish') && mesaOrders.filter(order => !order.draft && order.items.some(item => !item.canceled && !item.deliveredAt)).map(order => <div key={order.id} className="mb-2 rounded-lg border p-2"><p className="text-xs">Pedido #{order.id.slice(0,8)}</p><Button type="button" size="sm" className="mt-1 w-full" disabled={busy || order.items.some(item => !item.canceled && !item.deliveredAt && !item.prepared)} onClick={() => void deliverWholeOrder(order)}>Entregar pedido completo</Button>{order.items.some(item => !item.canceled && !item.deliveredAt && !item.prepared) && <p className="mt-1 text-xs text-muted-foreground">Aguarda preparação dos produtos.</p>}</div>)}<div className="max-h-40 space-y-2 overflow-y-auto">{mesaOrders.flatMap(order => order.items.filter(item => !item.canceled).map(item => {
              const status = item.deliveredAt ? 'Entregue' : item.status === 'em_preparacao' ? 'Em preparação' : item.prepared || item.status === 'pronto' ? 'Pronto' : order.draft ? 'Por enviar' : 'Pendente';
              const color = status === 'Entregue' ? 'bg-sky-100 text-sky-800' : status === 'Pronto' ? 'bg-emerald-100 text-emerald-800' : status === 'Em preparação' ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700';
              return <div key={item.id} className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-sm"><span className="min-w-0 truncate">{item.amount}× {item.Product?.name || 'Produto'}{item.selectedIngredient ? ` — ${item.selectedIngredient.name}` : ''}</span><Badge className={`shrink-0 ${color}`}>{status}</Badge></div>;
            }))}{mesaOrders.every(order => order.items.every(item => item.canceled)) && <p className="rounded-lg border border-dashed p-3 text-center text-xs text-muted-foreground">Ainda não há pedidos enviados.</p>}</div></div>}
            <div className="min-h-0 flex-1 overflow-y-auto p-4">{cart.length ? <div className="space-y-2">{cart.map(line => <div key={line.id} className="flex items-center gap-2 rounded-lg border p-2"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{line.product.name}{line.selectedIngredientName ? ` — ${line.selectedIngredientName}` : ''}</p><p className="text-xs text-muted-foreground">{money.format((line.unitPrice ?? amountOf(line.product)) * line.quantity)} Kz</p></div><Button type="button" variant="outline" size="icon" className="h-8 w-8" disabled={busy} onClick={() => adjustQuantity(line.id, -1)} aria-label={`Diminuir ${line.product.name}`}><Minus className="h-3 w-3" /></Button><span className="w-6 text-center text-sm">{line.quantity}</span><Button type="button" variant="outline" size="icon" className="h-8 w-8" disabled={busy} onClick={() => adjustQuantity(line.id, 1)} aria-label={`Aumentar ${line.product.name}`}><Plus className="h-3 w-3" /></Button></div>)}</div> : <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Selecione os produtos para montar o pedido.</p>}</div>
            <div className="border-t bg-muted/30 p-4"><div className="mb-3 flex items-center justify-between"><span className="font-semibold">Total</span><strong className="text-lg">{money.format(cartTotal)} Kz</strong></div><Button type="button" className="w-full" disabled={!caixaAberto || !cart.length || busy} onClick={sendOrder}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}{busy ? 'A enviar…' : 'Enviar pedido'}</Button></div>
          </aside>
        </div>
      </>}
    </div>
  </div>
  <Dialog open={!!emptyMesaToClose} onOpenChange={open => { if (!open && !busy) setEmptyMesaToClose(null); }}>
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Fechar Mesa {emptyMesaToClose?.number}</DialogTitle>
        <DialogDescription>Esta mesa foi aberta, mas ainda não tem pedidos. Pode encerrá-la sem registar cobrança.</DialogDescription>
      </DialogHeader>
      <div className="rounded-xl border border-dashed bg-muted/30 p-6 text-center text-sm text-muted-foreground">A lista de pedidos está vazia.</div>
      <DialogFooter>
        <Button type="button" variant="outline" style={{ backgroundColor: "#ffffff", color: "#0f172a", borderColor: "#94a3b8" }} disabled={busy} onClick={() => setEmptyMesaToClose(null)}>Voltar</Button>
        <Button type="button" style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }} disabled={busy} onClick={() => void confirmCloseEmptyMesa()}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Fechar sem cobrar</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
  <Dialog open={!!productToConfigure} onOpenChange={open => { if (!open) setProductToConfigure(null); }}>
    <DialogContent className="max-w-md">
      <DialogHeader><DialogTitle>Configurar {productToConfigure?.name}</DialogTitle><DialogDescription>Selecione o peixe escolhido pelo cliente. O preço cadastrado para esse peixe será aplicado ao prato.</DialogDescription></DialogHeader>
      <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
        {mufeteEntries.map((entry, index) => {
          return <section key={entry.id} className="space-y-3 rounded-xl border p-3">
            <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Mufete {index + 1}</h3>{mufeteEntries.length > 1 && <Button type="button" size="sm" variant="ghost" onClick={() => setMufeteEntries(entries => entries.filter(value => value.id !== entry.id))}>Remover</Button>}</div>
            <div className="space-y-2"><Label>Peixe escolhido *</Label><Select value={entry.fishId} onValueChange={fishId => updateMufeteEntry(entry.id, { fishId })}><SelectTrigger><SelectValue placeholder="Selecione o peixe" /></SelectTrigger><SelectContent>{productToConfigure?.fishOptions?.map(fish => { const unavailable = !productToConfigure?.allowSalesWithoutStock && fish.availableQuantity < 1; const missingPrice = fish.price <= 0; const priceLabel = missingPrice ? 'Preço por definir' : `${money.format(fish.price)} Kz`; const stockLabel = unavailable ? 'Sem stock' : `${money.format(fish.availableQuantity)} ${fish.unit} disponível`; return <SelectItem key={fish.id} value={fish.id} disabled={unavailable || missingPrice}>{fish.name} · {priceLabel} · {stockLabel}</SelectItem>; })}</SelectContent></Select><p className="text-xs text-muted-foreground">O valor apresentado será o preço total deste Mufete.</p></div>
          </section>;
        })}
        <Button type="button" variant="outline" className="w-full" onClick={() => setMufeteEntries(entries => [...entries, { id: crypto.randomUUID(), fishId: '' }])}><Plus className="mr-2 h-4 w-4" />Adicionar outro Mufete</Button>
      </div>
      <DialogFooter><Button type="button" variant="outline" onClick={() => setProductToConfigure(null)}>Cancelar</Button><Button type="button" onClick={addConfiguredDish}>Adicionar {mufeteEntries.length} {mufeteEntries.length === 1 ? 'prato' : 'pratos'} ao pedido</Button></DialogFooter>
    </DialogContent>
  </Dialog><Dialog open={Boolean(cancelMesa)} onOpenChange={open => { if (!open && !busy) setCancelMesa(null); }}><DialogContent className="max-h-[85vh] overflow-y-auto" style={{ backgroundColor: "#ffffff", color: "#0f172a" }}><DialogHeader><DialogTitle>Cancelar abertura da Mesa {cancelMesa?.number}</DialogTitle><DialogDescription>Encerra este atendimento e cancela os seus pedidos, sem registar pagamento. A mesa fica livre se não existir outro atendimento activo.</DialogDescription></DialogHeader><label className="space-y-2 text-sm">Motivo<textarea className="min-h-24 w-full rounded border p-3" value={cancelReason} maxLength={500} disabled={busy} onChange={event => setCancelReason(event.target.value)} /></label><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={returnStock} disabled={busy} onChange={event => setReturnStock(event.target.checked)} />Devolver os produtos ao stock. Marque apenas se podem voltar ao inventário. As reservas ainda não entregues são sempre libertadas.</label><DialogFooter className="sm:flex-wrap"><Button type="button" variant="outline" className="min-h-11" style={{ backgroundColor: "#ffffff", color: "#0f172a", borderColor: "#94a3b8" }} disabled={busy} onClick={() => setCancelMesa(null)}>Voltar</Button><Button type="button" variant="destructive" className="min-h-11 h-auto whitespace-normal px-4 py-3" style={{ backgroundColor: "#b91c1c", color: "#ffffff", borderColor: "#991b1b" }} disabled={busy || cancelReason.trim().length < 3} onClick={() => void cancelOpening()}>{busy ? "A cancelar..." : "Confirmar cancelamento sem pagamento"}</Button></DialogFooter></DialogContent></Dialog>{managedOrderIds.length > 0 && <OrderManagerModal isOpen onClose={() => setManagedOrderIds([])} orderIds={managedOrderIds} onOrderUpdated={() => {void onRefreshMesas();if(selectedMesaId)void loadMesaOrders(selectedMesaId);}} />}</>;
}
