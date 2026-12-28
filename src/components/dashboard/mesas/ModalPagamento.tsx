'use client';
import {ActionButton} from '@/components/ui/action-feedback';


import { GpayReferencePanel } from './GpayReferencePanel';
import {useAccess} from '@/contexts/AccessContext';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Banknote, CreditCard, ArrowLeftRight, Loader2, CheckCircle2, ChevronRight, ChevronLeft, X, Building2, User, Minus, Send, Copy, MessageCircle, ExternalLink } from 'lucide-react';
import { setupAPIClient } from '@/services/api';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { Label } from '@/components/ui/label';
import { toast } from 'react-toastify';
import { tableCheckoutService } from '@/services/table-checkout';
import { useCheckoutForm } from '@/hooks/useCheckoutForm';
import type { AccountPreview, PaymentMethod } from '@/types/checkout';

interface ModalPagamentoProps {
    open: boolean;
    mesaId: string;
    mesaNumber: number;
    organizationId: string;
    onClose: () => void;
    onMinimize?: () => void;
    visible?: boolean;
    onSuccess: (dadosFechamento: any) => void | boolean | Promise<void | boolean>;
}

const shortcutButtonStyle = { backgroundColor: 'var(--secondary)', color: 'var(--secondary-foreground)', borderColor: 'var(--border)' };

const METODOS: { value: PaymentMethod; label: string; icon: React.ReactNode }[] = [
    { value: 'dinheiro', label: 'Dinheiro', icon: <Banknote className="h-5 w-5" /> },
    { value: 'cartao', label: 'Cartão', icon: <CreditCard className="h-5 w-5" /> },
    { value: 'transferencia', label: 'Transferência', icon: <ArrowLeftRight className="h-5 w-5" /> },
];

export default function ModalPagamento({
    open,
    mesaNumber,
    organizationId,
    onClose,
    onMinimize,
    visible = true,
    onSuccess,
}: ModalPagamentoProps) {
    const [referencePending, setReferencePending] = useState(false);
    const {can}=useAccess();
    const [step, setStep] = useState<1 | 2>(1);
    const [conta, setConta] = useState<AccountPreview | null>(null);
    const [loadingPreview, setLoadingPreview] = useState(false);
    const [loadingConfirm, setLoadingConfirm] = useState(false);
    const [phoneNumber, setPhoneNumber] = useState('');
    const [sendingLink, setSendingLink] = useState(false);
    const [onlinePaymentEnabled, setOnlinePaymentEnabled] = useState(false);
    const [checkoutLink, setCheckoutLink] = useState('');
    const form = useCheckoutForm(conta?.totalGeral ?? 0);
    const {
        method: metodo, setMethod: setMetodo, cashReceived: trocoPara, setCashReceived: setTrocoPara,
        customerType: tipoCliente, setCustomerType: setTipoCliente, customerName: clienteNome,
        setCustomerName: setClienteNome, customerNif: clienteNif, setCustomerNif: setClienteNif,
        isSplit, payments: pagamentos, paymentInput: valorInput, setPaymentInput: setValorInput,
        remaining: restante,
    } = form;

    // Verificação de itens preparados
    const temItensPendentes = conta?.pedidos?.some(p => p.items.some(i => !i.preparado)) ?? false;

    // Carregar preview da conta quando o modal abre
    const handleOnOpen = async () => {
        if (!organizationId || !mesaNumber) {
            console.error('❌ OrganizationId ou MesaNumber não fornecidos');
            onClose();
            return;
        }

        setReferencePending(false);
        setStep(1);
        form.reset();
        setConta(null);
        setCheckoutLink('');
        setLoadingPreview(true);
        try {
            setConta(await tableCheckoutService.preview(mesaNumber, organizationId));
        } catch (error: any) {
            console.error('❌ Erro ao buscar preview:', error);
            toast.error(error?.response?.data?.error || 'Erro ao carregar conta');
            onClose();
        } finally {
            setLoadingPreview(false);
        }
    };

    // Trigger de abertura
    useEffect(() => {
        if (open) {
            handleOnOpen();
            setupAPIClient().get('/payment-provider/availability')
                .then(({ data }) => setOnlinePaymentEnabled(data.enabled === true))
                .catch(() => setOnlinePaymentEnabled(false));
        } else {
            setOnlinePaymentEnabled(false);
        }
    }, [open, mesaNumber, organizationId]);

    // Mantém a conta aberta sincronizada enquanto chegam novos pedidos.
    useEffect(() => {
        if (!open || !organizationId || !mesaNumber || loadingConfirm) return;
        let refreshing = false;
        const refreshPreview = async () => {
            if (refreshing || document.hidden || !visible || referencePending) return;
            refreshing = true;
            try {
                setConta(await tableCheckoutService.preview(mesaNumber, organizationId));
            } catch {
                // A leitura inicial já apresenta o erro; atualizações silenciosas
                // não devem interromper o preenchimento do pagamento.
            } finally { refreshing = false; }
        };
        const timer = window.setInterval(refreshPreview, 15_000);
        window.addEventListener('focus', refreshPreview);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener('focus', refreshPreview);
        };
    }, [loadingConfirm, mesaNumber, open, organizationId, visible, referencePending]);

    const podeConfirmar = Boolean(!referencePending && conta && form.canConfirm(temItensPendentes));

    const addPagamento = () => {
        const error = form.addPayment();
        if (error) toast.error(error);
    };

    const removerPagamento = (index: number) => {
        form.removePayment(index);
    };

    const handleConfirmar = async () => {
        if (!conta) return;
        setLoadingConfirm(true);
        try {
            const body = form.buildPayload();
            if (!body) return;
            const result = await tableCheckoutService.closeAndPay(mesaNumber, organizationId, body);

            // Preserva os dados digitados mesmo se uma versão antiga da API não os
            // devolver no payload do fecho; o PDF nunca volta a "Consumidor Final".
            const invoiceReady = await onSuccess({ ...result, isEmpresa: body.isEmpresa, clienteNome: body.clienteNome, clienteNif: body.clienteNif });
            const fiscalReady = ['VALID', 'VALID_PENALTY', 'SUCCESS', 'COMPLETED', 'PROCESSED_SUCCESS'].includes(String(result.fiscalStatus || '').toUpperCase());
            toast.success(result.fiscalStatus && !fiscalReady
                ? `Mesa ${mesaNumber} paga. Comprovativo provisório entregue; fatura fiscal pendente.`
                : invoiceReady
                    ? `Mesa ${mesaNumber} paga e fatura fiscal gerada com sucesso!`
                    : `Mesa ${mesaNumber} paga com sucesso!`);
            onClose();
        } catch (error: any) {
            toast.error(error?.response?.data?.error || 'Erro ao processar pagamento');
        } finally {
            setLoadingConfirm(false);
        }
    };

    const handleSendPaymentLink = async () => {
        if (!phoneNumber.trim()) return toast.error('Informe o telefone do cliente');
        setSendingLink(true);
        try {
            const { data } = await setupAPIClient().post(`/tables/${mesaNumber}/online-payment`, { phoneNumber });
            setCheckoutLink(data.sessionUrl || '');
            if (data.smsSent) toast.success('Link de pagamento enviado por SMS');
            else toast.warning('Checkout criado. Use Copiar link ou WhatsApp para enviar ao cliente.');
        } catch (error: any) {
            toast.error(error.response?.data?.error || 'Não foi possível criar o checkout');
        } finally {
            setSendingLink(false);
        }
    };

    const copyCheckoutLink = async () => {
        if (!checkoutLink) return;
        try {
            await navigator.clipboard.writeText(checkoutLink);
            toast.success('Link copiado');
        } catch {
            toast.error('Não foi possível copiar automaticamente');
        }
    };

    const sendCheckoutByWhatsApp = () => {
        if (!checkoutLink) return;
        const phone = phoneNumber.replace(/\D/g, '');
        const message = encodeURIComponent(`Pagamento da Mesa ${mesaNumber}: ${checkoutLink}`);
        window.open(`https://wa.me/${phone}?text=${message}`, '_blank', 'noopener,noreferrer');
    };

    if (!open) return null;

    return (
        <div className={`${visible ? 'flex' : 'hidden'} fixed inset-0 z-[100] items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200`}>
            <div className="bg-background border border-border shadow-2xl rounded-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200">
                {/* Header Custom */}
                <div className="flex items-center justify-between p-6 border-b bg-muted/30">
                    <div className="flex flex-col">
                        <h2 className="text-xl font-bold flex items-center gap-2">
                            {step === 1 ? <>🧾 Conta — Mesa {mesaNumber}</> : <>💳 Pagamento — Mesa {mesaNumber}</>}
                        </h2>
                        {step === 2 && (
                            <ActionButton
                                onClick={form.toggleSplit}
                                className="text-xs font-semibold text-primary hover:underline text-left mt-1"
                            >
                                {isSplit ? '🔄 Pagamento Único' : '➕ Dividir Conta'}
                            </ActionButton>
                        )}
                    </div>
                    <div className="flex items-center gap-1">
                        {onMinimize && <ActionButton type="button" onClick={onMinimize} title="Pausar este fecho" className="p-2 hover:bg-muted rounded-full transition-colors text-muted-foreground"><Minus size={20} /></ActionButton>}
                        <ActionButton type="button" onClick={onClose} title="Cancelar este fecho" className="p-2 hover:bg-muted rounded-full transition-colors text-muted-foreground"><X size={20} /></ActionButton>
                    </div>
                </div>

                <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                    <GpayReferencePanel key={mesaNumber} organizationId={organizationId} number={mesaNumber} onPending={setReferencePending} onSuccess={async data => { await onSuccess(data); toast.success('Pagamento por referência confirmado e mesa fechada'); onClose(); }} />
                    {/* PASSO 1 — Resumo da conta */}
                    {step === 1 && (
                        <div className="space-y-4">
                            {loadingPreview ? (
                                <div className="flex flex-col items-center justify-center py-10 gap-3">
                                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                                    <p className="text-sm text-muted-foreground font-medium">A carregar consumos...</p>
                                </div>
                            ) : conta ? (
                                <>
                                    <div className="text-xs text-muted-foreground font-medium">
                                        Sessão iniciada às {new Date(conta.abertaEm).toLocaleTimeString('pt-PT')}
                                    </div>

                                    {/* Lista de itens */}
                                    <div className="space-y-1 border rounded-xl p-4 bg-muted/20">
                                        {conta.pedidos?.flatMap(p => p.items).map((item, i) => (
                                            <div key={i} className="flex justify-between items-center text-sm py-2 border-b last:border-0 border-border/50">
                                                <div className="flex items-center gap-3">
                                                    {!item.preparado && (
                                                        <Badge variant="outline" className="text-[10px] py-0 px-1.5 h-5 bg-amber-500/10 border-amber-500/20 text-amber-600">PENDENTE</Badge>
                                                    )}
                                                    <div className="flex flex-col">
                                                        <span className="font-semibold text-foreground">{item.produto}</span>
                                                        <span className="text-[11px] text-muted-foreground">
                                                            {item.precoUnitario.toLocaleString()} Kz × {item.quantidade}
                                                        </span>
                                                    </div>
                                                </div>
                                                <span className="font-bold text-foreground">{(item.subtotal).toLocaleString()} Kz</span>
                                            </div>
                                        ))}
                                    </div>

                                    {temItensPendentes && (
                                        <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-[11px] text-amber-700 dark:text-amber-400 flex items-start gap-3">
                                            <div className="mt-0.5 p-1 bg-amber-500 rounded-full shrink-0">
                                                <Loader2 className="h-3 w-3 animate-spin text-white" />
                                            </div>
                                            <div>
                                                <p className="font-bold mb-0.5">Pedidos ainda na cozinha</p>
                                                <p className="opacity-80">Ao fechar a mesa, estes itens serão concluídos e marcados como entregues automaticamente.</p>
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex justify-between items-center pt-4 border-t border-dashed text-xl font-extrabold uppercase tracking-tight">
                                        <span>Total Geral</span>
                                        <span className="text-primary">{conta.totalGeral.toLocaleString()} Kz</span>
                                    </div>
                                </>
                            ) : (
                                <div className="text-center py-10 opacity-50">Não foi possível carregar os dados.</div>
                            )}
                        </div>
                    )}

                    {/* PASSO 2 — Pagamento */}
                    {step === 2 && conta && (
                        <div className="space-y-5 animate-in slide-in-from-right-4 duration-300">
                            <div className="grid grid-cols-2 gap-3">
                                <div className="p-3 bg-muted rounded-xl border border-border/50 shadow-sm">
                                    <p className="text-[10px] uppercase font-bold text-muted-foreground mb-1 tracking-wider">Total Final</p>
                                    <p className="text-lg font-black text-foreground">{conta.totalGeral.toLocaleString()} Kz</p>
                                </div>
                                <div className={`p-3 rounded-xl border-2 transition-colors shadow-sm ${restante <= 0.01 ? 'bg-green-500/10 text-green-700 border-green-500/30' : 'bg-primary/5 text-primary border-primary/20'}`}>
                                    <p className="text-[10px] uppercase font-bold mb-1 tracking-wider">Falta Pagar</p>
                                    <p className="text-lg font-black">{Math.max(0, restante).toLocaleString()} Kz</p>
                                </div>
                            </div>

                            {isSplit ? (
                                <div className="space-y-4">
                                    {pagamentos.length > 0 && (
                                        <div className="space-y-2 border rounded-xl p-3 max-h-40 overflow-y-auto bg-muted/10">
                                            {pagamentos.map((p, i) => (
                                                <div key={i} className="flex justify-between items-center p-3 bg-background rounded-lg border border-border text-xs shadow-sm group">
                                                    <span className="flex items-center gap-2">
                                                        <div className="p-1.5 bg-primary/10 rounded-md text-primary">
                                                            {METODOS.find(m => m.value === p.metodo)?.icon}
                                                        </div>
                                                        <span className="font-bold text-muted-foreground">{METODOS.find(m => m.value === p.metodo)?.label}</span>
                                                    </span>
                                                    <div className="flex items-center gap-4">
                                                        <span className="font-black text-foreground">{p.valor.toLocaleString()} Kz</span>
                                                        <ActionButton
                                                            onClick={() => removerPagamento(i)}
                                                            className="text-muted-foreground hover:text-destructive p-1.5 hover:bg-destructive/10 rounded-full transition-all"
                                                        >
                                                            <X size={14} />
                                                        </ActionButton>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {restante > 0.01 && (
                                        <div className="p-4 border rounded-2xl bg-primary/5 border-primary/20 space-y-4 shadow-inner">
                                            <div className="grid grid-cols-4 gap-2">
                                                {METODOS.map(m => (
                                                    <ActionButton
                                                        key={m.value}
                                                        onClick={() => setMetodo(m.value)}
                                                        className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border-2 transition-all ${metodo === m.value ? 'bg-primary text-primary-foreground border-primary shadow-lg scale-105' : 'bg-background hover:border-primary/40 border-border/50'}`}
                                                    >
                                                        {m.icon}
                                                        <span className="text-[10px] font-bold uppercase tracking-tighter">{m.label}</span>
                                                    </ActionButton>
                                                ))}
                                            </div>
                                            <div className="flex gap-2">
                                                <div className="relative flex-1">
                                                    <MoneyInput
                                                        value={valorInput}
                                                        onValueChange={value => setValorInput(value === undefined ? '' : String(value))}
                                                        placeholder="Valor a adicionar"
                                                        className="w-full bg-background border-2 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary focus:outline-none transition-all"
                                                    />
                                                    <span className="absolute right-4 top-3 text-[10px] font-black text-muted-foreground">Kz</span>
                                                </div>
                                                <Button type="button" size="sm" onClick={addPagamento} disabled={!metodo || !valorInput || Number(valorInput) <= 0} style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-foreground)' }} className="px-6 rounded-xl shadow-md h-auto">Adicionar</Button>
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                <Button type="button" variant="outline" size="sm" style={shortcutButtonStyle} className="h-auto min-h-9 whitespace-normal text-left" onClick={() => setValorInput(String(Math.round(restante * 100) / 100))}>Preencher restante: {Math.max(0, restante).toLocaleString('pt-AO')} Kz</Button>
                                                <Button type="button" variant="outline" size="sm" style={shortcutButtonStyle} className="h-auto min-h-9 whitespace-normal text-left" onClick={() => setValorInput(String(Math.round(restante * 50) / 100))}>Metade do restante</Button>
                                            </div>
                                            {valorInput && Number(valorInput) > 0 && <div aria-live="polite" className="rounded-xl border bg-background p-3 text-sm">
                                                <p>Após adicionar: <strong>{Math.max(0, restante - Number(valorInput)).toLocaleString('pt-AO', {maximumFractionDigits: 2})} Kz por pagar</strong></p>
                                                {metodo === 'dinheiro' && Number(valorInput) > restante && <p>Troco: <strong>{(Number(valorInput) - restante).toLocaleString('pt-AO', {maximumFractionDigits: 2})} Kz</strong></p>}
                                            </div>}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    <div className="grid grid-cols-2 gap-3">
                                        {METODOS.map(m => (
                                            <ActionButton
                                                key={m.value}
                                                onClick={() => { setMetodo(m.value); setTrocoPara(''); }}
                                                className={`flex items-center gap-3 p-4 rounded-2xl border-2 transition-all text-sm font-bold ${metodo === m.value ? 'border-primary bg-primary/10 text-primary shadow-md scale-[1.02]' : 'border-border/50 hover:border-primary/40 hover:bg-muted/50'}`}
                                            >
                                                <div className={`p-2 rounded-xl ${metodo === m.value ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                                                    {m.icon}
                                                </div>
                                                {m.label}
                                                {metodo === m.value && <div className="ml-auto bg-primary rounded-full p-1"><CheckCircle2 className="h-3 w-3 text-white" /></div>}
                                            </ActionButton>
                                        ))}
                                    </div>

                                    {metodo === 'dinheiro' && (
                                        <div className="space-y-3 p-4 border-2 rounded-2xl bg-muted/10 border-border/40 animate-in slide-in-from-top-2">
                                            <label className="text-[11px] font-black uppercase text-muted-foreground flex justify-between tracking-widest">
                                                Valor entregue
                                                <span className="text-[9px] lowercase font-normal italic opacity-60">Troco automático</span>
                                            </label>
                                            <div className="relative">
                                                <MoneyInput
                                                    value={trocoPara}
                                                    onValueChange={value => setTrocoPara(value === undefined ? '' : String(value))}
                                                    placeholder={`${conta.totalGeral.toLocaleString()}`}
                                                    className="w-full bg-background border-2 rounded-xl px-4 py-3 text-lg font-black focus:ring-2 focus:ring-primary/20 focus:border-primary focus:outline-none shadow-sm transition-all"
                                                />
                                                <span className="absolute right-4 top-4 text-xs font-black text-muted-foreground/60">Kz</span>
                                            </div>
                                            <Button type="button" variant="outline" size="sm" style={shortcutButtonStyle} className="h-auto min-h-9 whitespace-normal text-left" onClick={() => setTrocoPara(String(conta.totalGeral))}>Valor exacto: {conta.totalGeral.toLocaleString('pt-AO')} Kz</Button>
                                            {trocoPara && Number(trocoPara) >= conta.totalGeral && (
                                                <div className="flex justify-between items-center bg-green-500/20 p-3 rounded-xl border border-green-500/30">
                                                    <span className="text-xs font-bold text-green-700 dark:text-green-400">Troco Disponível:</span>
                                                    <span className="text-lg font-black text-green-700 dark:text-green-400">{(Number(trocoPara) - conta.totalGeral).toLocaleString()} Kz</span>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Seção Tipo de Cliente */}
                            {onlinePaymentEnabled && !isSplit && (
                                <div className="space-y-3 rounded-2xl border-2 border-primary/20 bg-primary/5 p-4">
                                    <div><p className="text-sm font-bold">Pagamento por link</p><p className="text-xs text-muted-foreground">O cliente paga no checkout seguro; a mesa permanece aberta até ao webhook confirmar.</p></div>
                                    <div className="flex gap-2">
                                        <Input value={phoneNumber} onChange={event => setPhoneNumber(event.target.value)} placeholder="Telefone do cliente" inputMode="tel" />
                                        <Button type="button" onClick={handleSendPaymentLink} disabled={referencePending || sendingLink} className="shrink-0">
                                            {sendingLink ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}<span className="ml-2 hidden sm:inline">Enviar link</span>
                                        </Button>
                                    </div>
                                    {checkoutLink && (
                                        <div className="space-y-3 rounded-xl border border-green-300 bg-green-50 p-3 text-green-950 animate-in fade-in slide-in-from-top-2">
                                            <div className="flex items-center gap-2 text-sm font-bold"><CheckCircle2 className="h-4 w-4 text-green-600" />Checkout pronto</div>
                                            <Input value={checkoutLink} readOnly onFocus={event => event.currentTarget.select()} className="bg-white text-xs" aria-label="Link do checkout" />
                                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                                <Button type="button" size="sm" variant="outline" onClick={copyCheckoutLink}><Copy className="mr-2 h-4 w-4" />Copiar</Button>
                                                <Button type="button" size="sm" variant="outline" onClick={sendCheckoutByWhatsApp}><MessageCircle className="mr-2 h-4 w-4" />WhatsApp</Button>
                                                <Button type="button" size="sm" variant="outline" onClick={() => window.open(checkoutLink, '_blank', 'noopener,noreferrer')}><ExternalLink className="mr-2 h-4 w-4" />Abrir</Button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className="p-4 border-2 rounded-2xl bg-muted/5 border-border/40 space-y-4">
                                <div className="space-y-2">
                                    <Label className="text-sm font-bold block mb-1">Tipo de Cliente (Fatura)</Label>
                                    <div className="grid grid-cols-3 gap-2">
                                        <ActionButton
                                            type="button"
                                            onClick={() => {
                                                setTipoCliente('final');
                                                setClienteNome('');
                                                setClienteNif('');
                                            }}
                                            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border-2 transition-all text-xs font-bold ${tipoCliente === 'final' ? 'bg-primary text-primary-foreground border-primary shadow-md' : 'bg-background hover:border-primary/40 border-border/50'}`}
                                        >
                                            <User className="h-4 w-4" />
                                            <span>Cons. Final</span>
                                        </ActionButton>
                                        <ActionButton
                                            type="button"
                                            onClick={() => {
                                                setTipoCliente('singular');
                                            }}
                                            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border-2 transition-all text-xs font-bold ${tipoCliente === 'singular' ? 'bg-primary text-primary-foreground border-primary shadow-md' : 'bg-background hover:border-primary/40 border-border/50'}`}
                                        >
                                            <User className="h-4 w-4" />
                                            <span>Particular</span>
                                        </ActionButton>
                                        <ActionButton
                                            type="button"
                                            onClick={() => {
                                                setTipoCliente('empresa');
                                            }}
                                            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border-2 transition-all text-xs font-bold ${tipoCliente === 'empresa' ? 'bg-primary text-primary-foreground border-primary shadow-md' : 'bg-background hover:border-primary/40 border-border/50'}`}
                                        >
                                            <Building2 className="h-4 w-4" />
                                            <span>Empresa</span>
                                        </ActionButton>
                                    </div>
                                </div>

                                {tipoCliente !== 'final' && (
                                    <div className="space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
                                        <div className="space-y-1.5">
                                            <Label className="text-[11px] font-bold text-muted-foreground uppercase">
                                                {tipoCliente === 'empresa' ? 'Nome da Empresa' : 'Nome do Cliente'}
                                            </Label>
                                            <div className="relative">
                                                <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground/50" />
                                                <Input
                                                    placeholder={tipoCliente === 'empresa' ? 'Razão Social' : 'Nome Completo'}
                                                    value={clienteNome}
                                                    onChange={e => setClienteNome(e.target.value)}
                                                    className="pl-10 h-11 rounded-xl border-2 focus:ring-primary/20"
                                                />
                                            </div>
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-[11px] font-bold text-muted-foreground uppercase">
                                                {tipoCliente === 'empresa' ? 'NIF da Empresa' : 'NIF do Cliente'}
                                            </Label>
                                            <Input
                                                placeholder="NIF (9 a 12 dígitos)"
                                                value={clienteNif}
                                                onChange={e => setClienteNif(e.target.value.replace(/\D/g, '').slice(0, 12))}
                                                inputMode="numeric"
                                                maxLength={12}
                                                className="h-11 rounded-xl border-2 focus:ring-primary/20"
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>

                            {temItensPendentes && (
                                <div className="p-3 border border-destructive/20 bg-destructive/5 rounded-xl text-center animate-pulse">
                                    <p className="text-[10px] text-destructive font-black uppercase tracking-wider flex items-center justify-center gap-2">
                                        Ao fechar, os itens pendentes serão concluídos e marcados como entregues.
                                    </p>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer Custom */}
                {/* Aviso de cobrança temporariamente desativado no fecho da mesa. */}
                <div className="p-6 border-t bg-muted/30 flex gap-3">
                    {step === 1 ? (
                        <>
                            <Button variant="outline" onClick={onClose} className="flex-1 rounded-xl h-12 font-bold text-muted-foreground border-2">CANCELAR</Button>
                            <Button
                                onClick={() => setStep(2)}
                                disabled={loadingPreview || !conta}
                                className="flex-[2] rounded-xl h-12 font-black gap-2 shadow-lg"
                            >
                                CONTINUAR <ChevronRight className="h-4 w-4" />
                            </Button>
                        </>
                    ) : (
                        <>
                            <Button variant="outline" onClick={() => setStep(1)} className="flex-1 rounded-xl h-12 font-bold text-muted-foreground border-2 flex gap-1">
                                <ChevronLeft className="h-4 w-4" /> VOLTAR
                            </Button>
                            <Button
                                onClick={handleConfirmar}
                                disabled={!podeConfirmar || loadingConfirm}
                                className="flex-[2] rounded-xl h-12 font-black gap-2 shadow-lg transition-all disabled:cursor-not-allowed disabled:opacity-60"
                                style={{ backgroundColor: podeConfirmar ? 'var(--primary)' : 'var(--muted)', color: podeConfirmar ? 'var(--primary-foreground)' : 'var(--muted-foreground)' }}
                            >
                                {loadingConfirm ? (
                                    <><Loader2 className="h-5 w-5 animate-spin" /> PROCESSANDO...</>
                                ) : (
                                    <><CheckCircle2 className="h-5 w-5" /> CONCLUIR E PAGAR</>
                                )}
                            </Button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
