'use client';

import { useState } from 'react';
import { useAccess } from '@/contexts/AccessContext';
import { setupAPIClient } from '@/services/api';
import { Mesa } from '@/types/product';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'react-toastify';

export function CancelTableAttendanceButton({ mesa, onCancelled }: { mesa: Mesa; onCancelled: () => Promise<void> | void }) {
  const { can, access } = useAccess();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [returnStock, setReturnStock] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!['SUPER ADMIN', 'ADMIN'].includes(access?.role || '') || !can('invoices.delete') || !mesa.sessaoAtiva?.id) return null;

  async function cancel() {
    if (busy || reason.trim().length < 3 || !mesa.sessaoAtiva?.id) return;
    setBusy(true);
    try {
      const { data } = await setupAPIClient().post(`/mesas/${mesa.id}/cancel-attendance`, {
        sessionId: mesa.sessaoAtiva.id, motivo: reason.trim(), devolverStock: returnStock,
      });
      toast.success(data.mesaLivre ? 'Abertura cancelada. Mesa disponível, sem pagamento.' : 'Atendimento cancelado. Existe outro atendimento activo na mesa.');
      setOpen(false);
      await onCancelled();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Não foi possível cancelar a abertura.');
    } finally { setBusy(false); }
  }

  return <>
    <Button type="button" variant="outline" className="col-span-2 min-h-11 h-auto whitespace-normal" style={{ backgroundColor: '#fff1f2', color: '#991b1b', borderColor: '#fda4af' }} onClick={() => { setReason(''); setReturnStock(false); setOpen(true); }}>
      Cancelar abertura sem pagar
    </Button>
    <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto" style={{ backgroundColor: '#ffffff', color: '#0f172a' }}>
        <DialogHeader>
          <DialogTitle>Cancelar abertura da Mesa {mesa.number}</DialogTitle>
          <DialogDescription>Encerra este atendimento e cancela os seus pedidos, sem registar pagamento. A mesa fica livre se não existir outro atendimento activo.</DialogDescription>
        </DialogHeader>
        <label className="space-y-2 text-sm">Motivo<textarea className="min-h-24 w-full rounded border p-3" value={reason} maxLength={500} disabled={busy} onChange={event => setReason(event.target.value)} /></label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={returnStock} disabled={busy} onChange={event => setReturnStock(event.target.checked)} />Devolver os produtos ao stock. Marque apenas se podem voltar ao inventário. As reservas ainda não entregues são sempre libertadas.</label>
        <DialogFooter className="sm:flex-wrap">
          <Button type="button" variant="outline" className="min-h-11" style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#94a3b8' }} disabled={busy} onClick={() => setOpen(false)}>Voltar</Button>
          <Button type="button" className="min-h-11 h-auto whitespace-normal px-4 py-3" style={{ backgroundColor: '#b91c1c', color: '#ffffff' }} disabled={busy || reason.trim().length < 3} onClick={() => void cancel()}>{busy ? 'A cancelar...' : 'Confirmar cancelamento sem pagamento'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
