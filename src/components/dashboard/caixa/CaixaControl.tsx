'use client';
import {useAccess} from '@/contexts/AccessContext';
import { useState, useContext, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
    DropdownMenuSeparator,
    DropdownMenuLabel
} from "@/components/ui/dropdown-menu";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthContext } from '@/contexts/AuthContext';
import { setupAPIClient } from '@/services/api';
import { Wallet, LockKeyhole, LockOpen, Loader2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useSocket } from '@/contexts/SocketContext';
import { usePosSettings } from '@/hooks/usePosSettings';
import { createCashClosurePdf, saveCashClosurePdf } from './cashDeclarationPdf';
import { printPdf } from '@/utils/printPdf';

const parseKzInput = (value: string) => {
    const normalized = value.replace(/\./g, '').replace(',', '.').trim();
    return normalized ? Number(normalized) : NaN;
};

const formatKz = (value: number) => Number(value || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const formatKzDraft = (value: string) => {
    const cleaned = value.replace(/[^\d,]/g, '');
    const commaIndex = cleaned.indexOf(',');
    const integer = (commaIndex >= 0 ? cleaned.slice(0, commaIndex) : cleaned).replace(/\D/g, '');
    const cents = commaIndex >= 0 ? `,${cleaned.slice(commaIndex + 1).replace(/\D/g, '').slice(0, 2)}` : '';
    return `${integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${cents}`;
};

const formatMetodoPagamento = (method: string) => method === 'outro' ? 'Cash' : method;

export function CaixaControl() {
    const { user } = useContext(AuthContext);
    const { socket } = useSocket();
    const [caixaData, setCaixaData] = useState<any>(null);
    const [otherUserHasCaixaOpen, setOtherUserHasCaixaOpen] = useState(false);
    const [otherUserName, setOtherUserName] = useState('');
    const [loading, setLoading] = useState(true);
    const [statusError, setStatusError] = useState(false);
    const statusRequest = useRef(false);
    const [processing, setProcessing] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [amount, setAmount] = useState<string>('');
    const [closeError, setCloseError] = useState('');
    const [closureReport, setClosureReport] = useState<any>(null);
    const [isReportOpen, setIsReportOpen] = useState(false);

    const {can}=useAccess();
    const isManagement = can('cash.read') || user?.role === 'CAIXA';
    const { settings: posSettings } = usePosSettings(user?.organizationId);

    useEffect(() => {
        if (user?.organizationId && isManagement) {
            loadCaixaStatus();
        }
    }, [user?.id, user?.organizationId, isManagement]);

    // Listen for socket events to update caixa if others close/open it
    useEffect(() => {
        if (socket && user?.organizationId && isManagement) {
            const handleRefresh = (data: any) => {
                if (data.organizationId === user.organizationId) {
                    loadCaixaStatus();
                }
            };
            socket.on('orders_refresh', handleRefresh);
            return () => {
                socket.off('orders_refresh', handleRefresh);
            };
        }
    }, [socket, user, isManagement]);

    async function loadCaixaStatus() {
        if (statusRequest.current) return;
        statusRequest.current = true;
        try {
            const apiClient = setupAPIClient();
            const response = await apiClient.get('/caixa/current', {
                params: { organizationId: user?.organizationId },
                timeout: 15000,
            });
            setStatusError(false);

            if (response.data && !response.data.isClosed) {
                // Caixa do próprio usuário está aberto
                setCaixaData(response.data);
                setOtherUserHasCaixaOpen(false);
            } else if (response.data && response.data.hasOtherUserOpen) {
                // Outro usuário tem caixa aberto
                setCaixaData(null);
                setOtherUserHasCaixaOpen(true);
                setOtherUserName(response.data.otherUserName);
            } else {
                // Ninguém tem caixa aberto
                setCaixaData(null);
                setOtherUserHasCaixaOpen(false);
                setOtherUserName('');
            }
        } catch (err) {
            console.error(err);
            setStatusError(true);
        } finally {
            statusRequest.current = false;
            setLoading(false);
        }
    }

    async function handleOpenCaixa() {
        // Verificar se outro usuário já tem caixa aberto
        if (otherUserHasCaixaOpen) {
            toast.error(`O caixa já está aberto por ${otherUserName}. Apenas um caixa pode estar aberto por vez.`);
            return;
        }

        const val = parseKzInput(amount);
        if (isNaN(val) || val < 0) {
            toast.error('Informe um valor inicial válido.');
            return;
        }

        setProcessing(true);
        try {
            const apiClient = setupAPIClient();
            await apiClient.post('/caixa/open', {
                organizationId: user?.organizationId,
                initialAmount: val
            });
            toast.success('Caixa aberto com sucesso!');
            setIsModalOpen(false);
            setAmount('');
            loadCaixaStatus();
            emitRefresh();
        } catch (err: any) {
            toast.error(err.response?.data?.error || 'Erro ao abrir caixa');
        } finally {
            setProcessing(false);
        }
    }

    async function handleCloseCaixa() {
        if (!caixaData || processing) return;
        setProcessing(true);
        setCloseError('');
        try {
            const response = await setupAPIClient().post(`/caixa/close/${caixaData.id}`);
            setClosureReport(response.data.relatorio);
            setIsModalOpen(false);
            setIsReportOpen(true);
            await loadCaixaStatus();
            emitRefresh();
            toast.success('Caixa fechado com sucesso. Pode imprimir o resumo do fecho.');
        } catch (err: any) {
            const message = err.response?.data?.error || 'Não foi possível fechar o caixa.';
            setCloseError(message);
            toast.error(message);
        } finally { setProcessing(false); }
    }

    async function printClosure() {
        setProcessing(true);
        try { await printPdf(createCashClosurePdf(closureReport, posSettings.paperWidth)); }
        catch (error: any) { toast.error(error?.message || 'Não foi possível imprimir o resumo.'); }
        finally { setProcessing(false); }
    }

    function emitRefresh() {
        if (socket && user?.organizationId) {
            // Emitir evento para atualizar outros usuários
            socket.emit('caixa_refresh', {
                organizationId: user?.organizationId
            });
        }
    }

    const isMyCaixaOpen = !!caixaData;

    if (!isManagement) return null;

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        aria-label="Estado e opções do caixa"
                        aria-busy={loading}
                        variant={isMyCaixaOpen ? "outline" : otherUserHasCaixaOpen ? "secondary" : "destructive"}
                        className="gap-2 shrink-0"
                    >
                        <Wallet className="w-4 h-4" />
                        <span className="hidden sm:inline">
                            {loading ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : statusError ? (
                                'Caixa indisponível'
                            ) : isMyCaixaOpen ? (
                                'Meu Caixa: Aberto'
                            ) : otherUserHasCaixaOpen ? (
                                `Caixa: ${otherUserName}`
                            ) : (
                                'Caixa Fechado'
                            )}
                        </span>
                    </Button>
                </DropdownMenuTrigger>

                <DropdownMenuContent align="end" className="w-56 bg-white dark:bg-gray-800">
                    <DropdownMenuLabel>Controle de Caixa</DropdownMenuLabel>
                    <DropdownMenuSeparator />

                    {loading ? <div role="status" className="p-3 text-sm">A consultar o estado do caixa…</div> : statusError ? (
                        <div className="p-3 space-y-3 text-sm"><p>Não foi possível consultar o caixa. Tente novamente.</p><Button variant="outline" onClick={() => { setLoading(true); return loadCaixaStatus(); }}>Tentar novamente</Button></div>
                    ) : otherUserHasCaixaOpen && !isMyCaixaOpen ? (
                        // Mostrar mensagem de caixa ocupado por outro usuário
                        <>
                            <div className="px-2 py-4 text-sm text-center">
                                <AlertCircle className="w-8 h-8 mx-auto mb-2 text-amber-500" />
                                <p className="font-medium text-amber-600 dark:text-amber-400">
                                    Caixa ocupado
                                </p>
                                <p className="text-muted-foreground mt-1">
                                    Aberto por: <span className="font-semibold">{otherUserName}</span>
                                </p>
                                <p className="text-xs text-muted-foreground mt-2">
                                    Apenas um caixa pode estar aberto por vez
                                </p>
                            </div>
                        </>
                    ) : isMyCaixaOpen ? (
                        // Mostrar detalhes do caixa do usuário atual
                        <>
                            <div className="px-2 py-1.5 text-sm">
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Fundo inicial:</span>
                                    <span className="font-medium">{formatKz(caixaData.initialAmount)} Kz</span>
                                </div>
                                <div className="flex justify-between mt-1">
                                    <span className="text-muted-foreground">Aberto às:</span>
                                    <span className="font-medium">
                                        {new Date(caixaData.openedAt).toLocaleTimeString()}
                                    </span>
                                </div>
                            </div>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                onClick={() => { setAmount(''); setCloseError(''); setIsModalOpen(true); }}
                                className="text-red-600 focus:text-red-600 focus:bg-red-50 cursor-pointer"
                            >
                                <LockKeyhole className="w-4 h-4 mr-2" />
                                Fechar Meu Caixa
                            </DropdownMenuItem>
                        </>
                    ) : (
                        // Mostrar opção de abrir caixa (quando ninguém tem caixa aberto)
                        <DropdownMenuItem
                            onClick={() => {
                                if (!otherUserHasCaixaOpen) {
                                    setAmount('');
                                    setIsModalOpen(true);
                                }
                            }}
                            disabled={otherUserHasCaixaOpen}
                            className="text-green-600 focus:text-green-600 focus:bg-green-50 cursor-pointer"
                        >
                            <LockOpen className="w-4 h-4 mr-2" />
                            Abrir Caixa
                        </DropdownMenuItem>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>

            {isModalOpen && (
                <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 w-full max-w-lg rounded-xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
                        <div className="p-6 border-b dark:border-slate-800">
                            <h2 className="text-xl font-bold dark:text-white">
                                {isMyCaixaOpen ? 'Fechar Meu Caixa' : 'Abertura de Caixa'}
                            </h2>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
                                {isMyCaixaOpen
                                ? 'Deseja fechar o caixa? O fecho só será permitido se não existirem mesas abertas ou facturas pendentes.'
                                    : 'Informe o fundo de maneio inicial para iniciar o fluxo de faturação desta sessão.'}
                            </p>
                        </div>

                        <div className="p-6 space-y-4">
                            {!isMyCaixaOpen && <div className="space-y-2">
                                <Label htmlFor="amount" className="dark:text-slate-200">Valor Inicial (Kz)</Label>
                                <Input
                                    id="amount"
                                    type="text"
                                    inputMode="decimal"
                                    placeholder="0,00"
                                    value={amount}
                                    onChange={(e) => setAmount(formatKzDraft(e.target.value))}
                                    onBlur={() => { const value = parseKzInput(amount); if (Number.isFinite(value)) setAmount(formatKz(value)); }}
                                    autoFocus
                                    className="dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                                />
                            </div>}

                            {closeError && <p role="alert" className="text-red-700">{closeError}</p>}
                        </div>

                        <div className="p-4 border-t dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex justify-end gap-2">
                            <Button variant="outline" onClick={() => setIsModalOpen(false)} disabled={processing} className="dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700">
                                Cancelar
                            </Button>
                            <Button
                                onClick={isMyCaixaOpen ? handleCloseCaixa : handleOpenCaixa}
                                disabled={processing || (!isMyCaixaOpen && !amount) || (isMyCaixaOpen ? false : otherUserHasCaixaOpen)}
                                className={isMyCaixaOpen ? 'bg-red-600 hover:bg-red-700 text-white' : 'bg-green-600 hover:bg-green-700 text-white'}
                            >
                                {processing && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                                {isMyCaixaOpen ? 'Confirmar fecho' : 'Abrir Caixa'}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de Relatório de Fechamento */}
            {isReportOpen && closureReport && (
                <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 p-4">
                    <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 text-slate-900 shadow-2xl space-y-4">
                        <h2 className="text-xl font-bold">Caixa fechado com sucesso</h2>
                        <p>Operador: {closureReport.vendedor}</p>
                        <p>Abertura: {new Date(closureReport.abertoEm).toLocaleString('pt-PT')}</p>
                        <p>Fecho: {new Date(closureReport.fechadoEm).toLocaleString('pt-PT')}</p>
                        <p>Fundo inicial: {formatKz(Number(closureReport.valorInicial))} Kz</p>
                        <h3 className="font-bold">Produtos vendidos no turno</h3>
                        <p className="text-sm">Quantidade × preço unitário − desconto = subtotal</p>
                        {(closureReport.produtosVendidos || []).map((item: any, index: number) => <div key={index} className="border-b py-2"><strong>{item.produto}</strong><p>{item.quantidade} × {formatKz(item.precoUnitario)} Kz − {formatKz(item.desconto)} Kz = {formatKz(item.subtotal)} Kz</p></div>)}
                        <p className="font-bold">Total dos produtos: {formatKz(Number(closureReport.totalProdutos))} Kz</p>
                        {Number(closureReport.ajusteRecebimentos) !== 0 && <p>Ajuste entre produtos e recebimentos: {formatKz(Number(closureReport.ajusteRecebimentos))} Kz</p>}
                        {Object.entries(closureReport.totaisPorMetodo || {}).map(([method, value]) => <div key={method} className="flex justify-between border-b py-2"><span className="capitalize">{formatMetodoPagamento(method)}</span><strong>{formatKz(Number(value))} Kz</strong></div>)}
                        <p className="font-bold">Total de vendas: {formatKz(Number(closureReport.totalVendas))} Kz</p>
                        <p>Esperado em dinheiro com fundo inicial: {formatKz(Number(closureReport.totalEsperadoEmDinheiro))} Kz</p>
                        <div className="flex flex-wrap justify-end gap-2">
                            <Button variant="outline" disabled={processing} onClick={() => void printClosure()}>Imprimir resumo do fecho</Button>
                            <Button disabled={processing} onClick={() => {try{saveCashClosurePdf(closureReport, posSettings.paperWidth);}catch{toast.error('Não foi possível guardar o PDF.');}}}>Guardar PDF do fecho</Button>
                            <Button disabled={processing} onClick={() => setIsReportOpen(false)}>Concluir</Button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
