import {useAccess} from '@/contexts/AccessContext';
// components/caixa/FaturaCard.tsx
import React from 'react';
import { paymentSummary, paymentMethodLabel } from '@/utils/paymentDetails';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Fatura } from '@/types/product'; 

interface FaturaCardProps {
  fatura: Fatura;
  onPagamento: () => void;
  onCancel?: () => void;
  onPreConta?: () => void;
  onPrint?: () => void;
  onFiscalSync?: () => void;
  onFiscalQRCode?: () => void;
}

const FaturaCard = ({ fatura, onPagamento, onCancel, onPreConta, onPrint, onFiscalSync, onFiscalQRCode }: FaturaCardProps) => {
  const {can}=useAccess();
  const fiscalStatus = fatura.fiscalSubmission?.status;
  const fiscalFinal = fiscalStatus && !['PENDING_SUBMISSION', 'RECEIVED', 'SENT_TO_AGT', 'PROCESSING'].includes(fiscalStatus);
  const fiscalAccepted = fiscalStatus && ['VALID', 'VALID_PENALTY', 'SUCCESS', 'COMPLETED'].includes(fiscalStatus);
  const getStatusVariant = (status: string) => {
    const variants = {
      pendente: "destructive",
      paga: "default",
      cancelada: "secondary"
    } as const;
    return variants[status as keyof typeof variants] || "secondary";
  };

  const getStatusText = (status: string) => {
    const texts = {
      pendente: 'Pendente',
      paga: 'Paga',
      cancelada: 'Cancelada'
    };
    return texts[status as keyof typeof texts] || status;
  };

  const formatCurrency = (value: number) => {
    return value.toLocaleString('pt-AO', {
      style: 'currency',
      currency: 'AOA',
      minimumFractionDigits: 2
    });
  };

  return (
    <Card className="hover:shadow-lg transition-shadow border-2 m-4">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <span className="bg-primary text-primary-foreground rounded-full w-8 h-8 flex items-center justify-center text-sm font-bold">
              {fatura.session.mesa.number}
            </span>
            <span className="font-semibold">Mesa {fatura.session.mesa.number}</span>
          </CardTitle>
          <Badge variant={getStatusVariant(fatura.status)} className="text-xs">
            {getStatusText(fatura.status)}
          </Badge>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-4 ">
        <div className="space-y-2 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <svg className="h-4 w-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="truncate">Abertura: {new Date(fatura.criadaEm).toLocaleTimeString('pt-BR')}</span>
          </div>
          
          {fatura.pagaEm && (
            <div className="flex items-center gap-2">
              <svg className="h-4 w-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
              </svg>
              <span className="truncate">Pagamento: {new Date(fatura.pagaEm).toLocaleTimeString('pt-BR')}</span>
            </div>
          )}

          {fiscalStatus && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span>Estado fiscal:</span>
              <Badge variant={fiscalAccepted ? 'default' : fiscalFinal ? 'destructive' : 'secondary'}>
                {fiscalStatus.replaceAll('_', ' ')}
              </Badge>
              {fatura.fiscalSubmission?.documentNo && (
                <span className="font-medium">{fatura.fiscalSubmission.documentNo}</span>
              )}
            </div>
          )}

          <div className="flex items-center gap-2">
            <svg className="h-4 w-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
            </svg>
            <span>{fatura.session.Order.length} pedido(s)</span>
          </div>
        </div>

        {fatura.status === 'paga' && Boolean(fatura.pagamentos?.length) && (
          <details className="rounded border p-3 text-sm">
            <summary className="cursor-pointer font-medium">Como foi pago</summary>
            <ul className="mt-2 space-y-2">
              {fatura.pagamentos!.map((part, index) => <li key={index}>
                <div className="flex justify-between gap-3"><span>{paymentMethodLabel(part.metodo)}</span><span>{formatCurrency(Number(part.valor))}</span></div>
                {part.referencia && <p className="break-all text-muted-foreground">Referência: {part.referencia}</p>}
              </li>)}
            </ul>
          </details>
        )}
        <div className="flex items-center justify-between pt-3 border-t">
          <div className="text-xl font-bold text-primary">
            {formatCurrency(fatura.valorTotal)}
          </div>
          
          {fatura.status === 'pendente' && (
            <div className="flex items-center gap-2">
              {can("invoices.print") && onPreConta && (
                <Button onClick={onPreConta} variant="outline" className="gap-2" size="sm">
                  Pré-conta
                </Button>
              )}
              {can('invoices.delete') && onCancel && !fatura.fiscalSubmission && !fatura.pagamentos?.length && <Button variant="destructive" size="sm" style={{ backgroundColor: "#b91c1c", color: "#ffffff" }} onClick={onCancel}>Cancelar fatura</Button>}
              <Button disabled={!can("invoices.pay")} onClick={onPagamento} className="gap-2" size="sm">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
                </svg>
                Pagar
              </Button>
            </div>
          )}
          
          {fatura.status === 'paga' && (
            <div className="flex flex-wrap justify-end gap-2">
              <div className="text-sm text-muted-foreground capitalize bg-muted px-2 py-1 rounded">
                {paymentSummary(fatura.pagamentos, fatura.metodoPagamento || '')}
              </div>
              {can("invoices.print") && onPrint && <Button variant="outline" size="sm" onClick={onPrint}>Imprimir fatura</Button>}
              {can("invoices.submit") && fatura.fiscalSubmission && onFiscalSync && (
                <Button variant="outline" size="sm" onClick={onFiscalSync}>
                  {fatura.fiscalSubmission.requestId ? 'Atualizar estado fiscal' : 'Tentar submissão fiscal'}
                </Button>
              )}
              {can("invoices.print") && fiscalAccepted && fatura.fiscalSubmission?.agtRequestId && onFiscalQRCode && (
                <Button variant="outline" size="sm" onClick={onFiscalQRCode}>QR Code AGT</Button>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default FaturaCard;
