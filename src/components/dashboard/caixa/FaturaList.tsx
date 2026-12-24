import { useAccess } from '@/contexts/AccessContext';
import { api } from '@/services/api';
import { toast } from 'react-toastify';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
// components/caixa/FaturaList.tsx
import React, { useState } from 'react';
import FaturaCard from './FaturaCard'; 
import PagamentoModal from './PagamentoModal'; 
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle, Loader2 } from 'lucide-react';
import { Fatura } from '@/types/product';  // 🔥 Importar do arquivo compartilhado

interface FaturaListProps {
  faturas: Fatura[];
  loading: boolean;
  error?: string | null;
  onPagamentoSuccess: () => void;
  onPreConta?: (fatura: Fatura) => void;
  onPrint?: (fatura: Fatura) => void;
  onFiscalSync?: (fatura: Fatura) => void;
  onFiscalQRCode?: (fatura: Fatura) => void;
}

const FaturaList = ({ faturas, loading, error, onPagamentoSuccess, onPreConta, onPrint, onFiscalSync, onFiscalQRCode }: FaturaListProps) => {
  const { can } = useAccess();
  const [cancelTarget, setCancelTarget] = useState<Fatura | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [returnStock, setReturnStock] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  async function cancelInvoice() {
    if (!cancelTarget || !can('invoices.delete') || cancelling || cancelReason.trim().length < 3) return;
    setCancelling(true);
    try {
      const { data } = await api.post('/faturas/' + cancelTarget.id + '/cancelar', { motivo: cancelReason.trim(), devolverStock: returnStock });
      toast.success(data.mesaLivre ? 'Fatura cancelada e mesa disponível.' : 'Fatura cancelada. A mesa mantém outro atendimento activo.');
      setCancelTarget(null);
      onPagamentoSuccess();
    } catch (error: any) { toast.error(error.response?.data?.error || 'Não foi possível cancelar a fatura.'); }
    finally { setCancelling(false); }
  }
  const [faturaSelecionada, setFaturaSelecionada] = useState<Fatura | null>(null);
  const [showPagamentoModal, setShowPagamentoModal] = useState(false);

  const handlePagamento = (fatura: Fatura) => {
    setFaturaSelecionada(fatura);
    setShowPagamentoModal(true);
  };

  const handlePagamentoConcluido = () => {
    setShowPagamentoModal(false);
    setFaturaSelecionada(null);
    onPagamentoSuccess();
  };

  if (loading) {
    return (
      <Card className="min-h-[320px]">
        <CardHeader className="bg-muted/50">
          <CardTitle className="flex items-center gap-2">
            Faturas do Dia
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="A carregar" />
          </CardTitle>
        </CardHeader>
        <CardContent className="min-h-[240px] space-y-4 py-6" aria-live="polite">
          <p className="text-sm text-muted-foreground">A carregar faturas…</p>
          {[...Array(3)].map((_, i) => (
            <div key={i} className="flex items-center space-x-4">
              <Skeleton className="h-12 w-12 rounded-full" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-[250px]" />
                <Skeleton className="h-4 w-[200px]" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  if (faturas.length === 0) {
    return (
      <Card>
        <CardContent className="min-h-[240px] p-8 text-center flex items-center justify-center">
          {error ? (
            <div className="flex max-w-2xl items-start gap-3 text-destructive" role="alert">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <p>{error}</p>
            </div>
          ) : (
            <div className="text-muted-foreground">
              <svg className="mx-auto h-12 w-12 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
              </svg>
              <p>Nenhuma fatura encontrada para esta data</p>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader className="bg-muted/50">
          <CardTitle className="flex items-center gap-2">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
            </svg>
            Faturas do Dia
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y">
            {faturas.map((fatura) => (
              <FaturaCard 
                key={fatura.id}
                fatura={fatura}
                onPagamento={() => handlePagamento(fatura)}
                onCancel={can('invoices.delete') ? () => { setCancelReason(''); setReturnStock(false); setCancelTarget(fatura); } : undefined}
                onPreConta={onPreConta ? () => onPreConta(fatura) : undefined}
                onPrint={onPrint ? () => onPrint(fatura) : undefined}
                onFiscalSync={onFiscalSync ? () => onFiscalSync(fatura) : undefined}
                onFiscalQRCode={onFiscalQRCode ? () => onFiscalQRCode(fatura) : undefined}
              />
            ))}
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(cancelTarget)} onOpenChange={open => { if (!open && !cancelling) setCancelTarget(null); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto" style={{ backgroundColor: "#ffffff", color: "#0f172a" }}>
          <DialogHeader><DialogTitle>Cancelar fatura da Mesa {cancelTarget?.session.mesa.number}</DialogTitle><DialogDescription>Os pedidos deste atendimento serão cancelados e a mesa ficará disponível, se não existir outro atendimento activo. Esta acção não regista pagamento.</DialogDescription></DialogHeader>
          <label className="space-y-2 text-sm font-medium">Motivo<textarea className="min-h-24 w-full rounded border p-3" maxLength={500} value={cancelReason} onChange={event => setCancelReason(event.target.value)} disabled={cancelling} /></label>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={returnStock} disabled={cancelling} onChange={event => setReturnStock(event.target.checked)} /><span>Devolver os produtos ao stock. Marque apenas se os produtos ou ingredientes podem voltar ao inventário. Sem esta opção, o consumo já realizado é mantido; as reservas não entregues são sempre libertadas.</span></label>
          <DialogFooter className="sm:flex-wrap"><Button type="button" variant="outline" className="min-h-11" style={{ backgroundColor: "#ffffff", color: "#0f172a", borderColor: "#94a3b8" }} disabled={cancelling} onClick={() => setCancelTarget(null)}>Voltar</Button><Button type="button" variant="destructive" className="min-h-11 h-auto whitespace-normal px-4 py-3" style={{ backgroundColor: "#b91c1c", color: "#ffffff", borderColor: "#991b1b" }} disabled={cancelling || cancelReason.trim().length < 3} onClick={() => void cancelInvoice()}>{cancelling ? 'A cancelar...' : 'Cancelar fatura e fechar atendimento'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      {showPagamentoModal &&  faturaSelecionada && (
        <PagamentoModal
          fatura={faturaSelecionada}
          onClose={() => setShowPagamentoModal(false)}
          onSuccess={handlePagamentoConcluido}
        />
      )}
    </>
  );
};

export default FaturaList;
