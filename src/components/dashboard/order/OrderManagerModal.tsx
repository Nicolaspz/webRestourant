import { managedItemLabel, managedItemPrice } from '@/utils/managedItemLabel';
import { useAccess } from '@/contexts/AccessContext';
import { useState, useEffect } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

import { setupAPIClient } from '@/services/api';
import { toast } from 'sonner';
import { Loader2, Trash2, Minus, Plus, RefreshCw } from 'lucide-react';
import { useContext } from 'react';
import { loadManagedOrderItems } from '@/utils/loadManagedOrderItems';
import { CancelItemModal } from './CancelItemModal';
import { SubstituteItemModal } from './SubstituteItemModal';

interface RecipeItem {
    id: string;
    ingredient: {
        name: string;
    };
}

interface Product {
    id: string;
    name: string;
    price: string;
    isDerived: boolean;
    recipeItems: RecipeItem[];
}

interface OrderItem {
    selectedIngredient?: {name:string} | null;
    unitPrice?: number | string | null;
    id: string;
    amount: number;
    product: Product;
    Product?: Product;
    prepared: boolean;
    status?: string;
    canceled?: boolean;
    deliveredAt?: string | null;
    sourceOrderId?: string;
}

interface OrderDetails {
    id: string;
    table?: number;
    name?: string;
    status: boolean;
    draft: boolean;
    items: OrderItem[];
}

interface OrderManagerModalProps {
    isOpen: boolean;
    onClose: () => void;
    orderIds: string[];
    onOrderUpdated?: () => void;
}

export function OrderManagerModal({ isOpen, onClose, orderIds, onOrderUpdated }: OrderManagerModalProps) {
    const { can, access } = useAccess();
    const canRemovePreparedItem = can('orders.delete') && can('orders.cancelPrepared');
    const [order, setOrder] = useState<OrderDetails | null>(null);
    const [loading, setLoading] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [processingItemId, setProcessingItemId] = useState<string | null>(null);

    // Modal States
    const [cancelModalItem, setCancelModalItem] = useState<{ id: string, name: string } | null>(null);
    const [substituteModalItem, setSubstituteModalItem] = useState<{ id: string, name: string } | null>(null);

    const canUpdate = can('orders.update');
    const canRemove = can('orders.delete');

    useEffect(() => {
        if (isOpen && orderIds.length) {
            loadOrderDetails();
        }
    }, [isOpen, orderIds]);

    async function loadOrderDetails() {
        setLoading(true);
        try {
            const apiClient = setupAPIClient();
            const items = await loadManagedOrderItems<OrderItem>(orderIds, async id => {
                const response = await apiClient.get(`/orders/${encodeURIComponent(id)}/management-details`);
                return response.data;
            });
            setOrder({ id: orderIds[0], items } as OrderDetails);
        } catch (err) {
            toast.error("Erro ao carregar detalhes do pedido.");
        } finally {
            setLoading(false);
        }
    }

    /* ======================================================
       AÇÕES
    ====================================================== */

    // 1. Cancelar Item Individual
    async function handleCancelItem(itemId: string, reason: string) {
        setProcessing(true);
        setProcessingItemId(itemId);
        try {
            const apiClient = setupAPIClient();
            await apiClient.delete(`/orders/items/${itemId}`, {
                data: { reason }
            });
            toast.success("Item cancelado!");
            setCancelModalItem(null);
            loadOrderDetails();
            onOrderUpdated?.();
        } catch (err: any) {
            const msg = err.response?.data?.error || "Erro ao cancelar item.";
            toast.error(msg);
        } finally {
            setProcessing(false);
            setProcessingItemId(null);
        }
    }

    // Ação Extra: Substituir Item
    async function handleSubstituteItem(itemId: string, newProductId: string) {
        setProcessing(true);
        setProcessingItemId(itemId);
        try {
            const apiClient = setupAPIClient();
            await apiClient.post(`/orders/items/${itemId}/substitute`, {
                newProductId
            });
            toast.success("Item substituído com sucesso!");
            setSubstituteModalItem(null);
            loadOrderDetails();
            onOrderUpdated?.();
        } catch (err: any) {
            const msg = err.response?.data?.error || "Erro ao substituir item.";
            toast.error(msg);
        } finally {
            setProcessing(false);
            setProcessingItemId(null);
        }
    }

    // 2. Atualizar Quantidade (Apenas Diminuir)
    async function handleDecreaseQuantity(item: OrderItem) {
        if (item.amount <= 1) {
            // Se for 1, a ação deve ser cancelar o item (Abre Modal de Motivo)
            setCancelModalItem({ id: item.id, name: managedItemLabel(item) });
            return;
        }

        setProcessing(true);
        setProcessingItemId(item.id);

        try {
            const newQuantity = item.amount - 1;
            const apiClient = setupAPIClient();
            await apiClient.put(`/orders/items/${item.id}/quantity`, {
                quantity: newQuantity
            });
            toast.success("Quantidade reduzida e stock estornado.");
            loadOrderDetails();
        } catch (err: any) {
            const msg = err.response?.data?.error || "Erro ao atualizar quantidade.";
            toast.error(msg);
        } finally {
            setProcessing(false);
            setProcessingItemId(null);
        }
    }

    /* ======================================================
       RENDER
    ====================================================== */

    if (!isOpen) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-6">
                <DialogHeader>
                    <DialogTitle className="text-xl">Gestão dos pedidos da mesa</DialogTitle>
                    <DialogDescription>
                        Todos os produtos deste atendimento, incluindo preparados e entregues. Use o caixote ao lado do produto que pretende remover.
                    </DialogDescription>
                </DialogHeader>

                {loading ? (
                    <div className="flex justify-center p-8">
                        <Loader2 className="h-8 w-8 animate-spin" />
                    </div>
                ) : (
                    <>
                        <div className="min-h-0 flex-1 overflow-y-auto pr-2" role="region" aria-label="Todos os produtos do atendimento">
                            {order?.items && order.items.length > 0 ? (
                                <div className="space-y-3 pt-2">
                                    {order.items.map((item) => {
                                        const product = item.product || item.Product;
                                        const isPrepared = item.prepared || item.status === 'pronto' || item.status === 'em_preparacao' || Boolean(item.deliveredAt);
                                        const isCanceled = item.canceled;
                                        const isProcessingThis = processingItemId === item.id;

                                        return (
                                            <div key={item.id} className={`flex flex-col sm:flex-row items-start sm:items-center justify-between p-3 border rounded-lg transition-colors ${isCanceled ? 'bg-red-50/50 border-red-100 opacity-70' : 'bg-white hover:bg-slate-50'
                                                }`}>

                                                {/* Info Produto */}
                                                <div className="flex-1 mb-2 sm:mb-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className={`font-medium ${isCanceled ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                                                            {product?.name || "Produto"}
                                                        </span>
                                                        {isCanceled && <Badge variant="destructive" className="text-[10px] h-5 px-1">Cancelado</Badge>}
                                                        {isPrepared && !isCanceled && <Badge variant="secondary" className="text-[10px] bg-green-100 text-green-800 hover:bg-green-100 h-5 px-1 border-green-200">{item.deliveredAt ? 'Entregue' : 'Preparado'}</Badge>}
                                                    </div>
                                                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                                                        {item.selectedIngredient && <span className="font-semibold text-sky-800 dark:text-sky-200">Peixe: {item.selectedIngredient.name}</span>}
                                                        <span className="font-medium">Preço unitário: {managedItemPrice(item)}</span>
                                                    </div>
                                                    <div className="text-xs text-muted-foreground mt-1">
                                                        Pedido #{item.sourceOrderId?.slice(0, 8)} ·{' '}
                                                        {isCanceled ? "Estorno realizado" : item.deliveredAt ? "Entregue ao cliente" : isPrepared ? "Já enviado à cozinha" : "Pendente de preparo"}
                                                    </div>
                                                </div>

                                                {/* Controles */}
                                                <div className="flex items-center gap-4">

                                                    {!isCanceled && isPrepared && canRemovePreparedItem && <Button
                                                        variant="ghost" size="icon" className="text-red-600" disabled={processing}
                                                        title="Cancelar item preparado ou entregue"
                                                        onClick={() => setCancelModalItem({ id: item.id, name: managedItemLabel(item) })}
                                                    ><Trash2 className="h-4 w-4" /></Button>}
                                                    {/* Quantidade Control */}
                                                    {!isCanceled && !isPrepared && canUpdate && (
                                                        <div className="flex items-center border rounded-md bg-white">
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-8 w-8 rounded-r-none text-red-600 hover:text-red-700 hover:bg-red-50"
                                                                disabled={processing || isProcessingThis}
                                                                onClick={() => handleDecreaseQuantity(item)}
                                                                title="Diminuir quantidade (estorna stock)"
                                                            >
                                                                <Minus className="w-3 h-3" />
                                                            </Button>
                                                            <div className="w-8 text-center text-sm font-medium">
                                                                {isProcessingThis ? <Loader2 className="w-3 h-3 animate-spin mx-auto" /> : item.amount}
                                                            </div>
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-8 w-8 rounded-l-none text-muted-foreground cursor-not-allowed opacity-50"
                                                                title="Para aumentar, adicione um novo item ao pedido"
                                                                disabled
                                                            >
                                                                <Plus className="w-3 h-3" />
                                                            </Button>
                                                        </div>
                                                    )}

                                                    {/* Quantidade Display (se preparado ou cancelado) */}
                                                    {(isCanceled || isPrepared || !canUpdate) && (
                                                        <div className="font-semibold text-sm px-3">
                                                            Qt: {item.amount}
                                                        </div>
                                                    )}

                                                    {/* Botão Cancelar Item (Só se não cancelado e não preparado) */}
                                                    {!isCanceled && !isPrepared && (canUpdate || canRemove) && (
                                                        <>
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="text-muted-foreground hover:text-blue-600 hover:bg-blue-50 h-8 w-8 ml-2"
                                                                disabled={processing || isProcessingThis || !canUpdate}
                                                                onClick={() => setSubstituteModalItem({ id: item.id, name: managedItemLabel(item) })}
                                                                title="Substituir item por outro"
                                                            >
                                                                <RefreshCw className="w-4 h-4" />
                                                            </Button>
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="text-muted-foreground hover:text-red-600 hover:bg-red-50 h-8 w-8"
                                                                disabled={processing || isProcessingThis || !canRemove}
                                                                onClick={() => setCancelModalItem({ id: item.id, name: managedItemLabel(item) })}
                                                                title="Cancelar item"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </Button>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="text-center py-12 text-muted-foreground">
                                    Nenhum item encontrado.
                                </div>
                            )}
                        </div>

                        <DialogFooter className="mt-4 shrink-0 border-t pt-4">
                            <Button variant="outline" onClick={onClose} disabled={processing}>Fechar</Button>
                        </DialogFooter>
                    </>
                )}
            </DialogContent>

            {/* Sub-Modals */}
            {cancelModalItem && (
                <CancelItemModal
                    isOpen={!!cancelModalItem}
                    onClose={() => setCancelModalItem(null)}
                    onConfirm={(reason) => handleCancelItem(cancelModalItem.id, reason)}
                    isLoading={processing}
                    itemName={cancelModalItem.name}
                    preserveStock={Boolean(order?.items.some(item => item.id === cancelModalItem.id && (item.prepared || item.deliveredAt || item.status === 'pronto' || item.status === 'em_preparacao')))}
                />
            )}

            {substituteModalItem && (
                <SubstituteItemModal
                    isOpen={!!substituteModalItem}
                    onClose={() => setSubstituteModalItem(null)}
                    onConfirm={(newProductId) => handleSubstituteItem(substituteModalItem.id, newProductId)}
                    isLoading={processing}
                    originalItemName={substituteModalItem.name}
                />
            )}
        </Dialog>
    );
}
