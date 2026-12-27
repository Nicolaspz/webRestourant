'use client';
import { useRef, useState } from 'react';
import { useAccess } from '@/contexts/AccessContext';
import { api } from '@/services/api';
import { Mesa } from '@/types/product';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { usePosSettings } from '@/hooks/usePosSettings';
import { useReceiptPrinter } from '@/hooks/useReceiptPrinter';
import { toast } from 'react-toastify';

const dateToday = () => new Intl.DateTimeFormat('en-CA', {timeZone:'Africa/Luanda',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const money = (value: number) => Number(value || 0).toLocaleString('pt-AO', {minimumFractionDigits:2,maximumFractionDigits:2}) + ' Kz';
export function TableInvoiceHistory({mesas, organizationId}:{mesas:Mesa[];organizationId:string}) {
 const {can} = useAccess();
 const [open,setOpen] = useState(false), [mesaId,setMesaId] = useState('');
 const [from,setFrom] = useState(dateToday), [to,setTo] = useState(dateToday);
 const [rows,setRows] = useState<any[]>([]), [loading,setLoading] = useState(false), [printing,setPrinting] = useState(false);
 const [error,setError] = useState('');
 const request = useRef(0);
 const {settings} = usePosSettings(organizationId);
 const {printPaidReceipt} = useReceiptPrinter(settings);
 async function search() {
  if (!from || !to || from > to) {setError('Seleccione um intervalo de datas válido.');return;}
  const id = ++request.current; setLoading(true);setError('');setRows([]);
  try {
   const {data} = await api.get('/faturas',{params:{organizationId,dataInicio:from,dataFim:to,...(mesaId?{mesaId}:{})}});
   if(id === request.current) setRows(data.filter((row:any) => row.session?.status === false));
  } catch {if(id === request.current)setError('Não foi possível carregar o histórico.');}
  finally {if(id === request.current)setLoading(false);}
 }
 async function print(row:any) {
  if(printing || !can('invoices.print')) return;
  setPrinting(true);
  try {
   const {data} = await api.get('/factid/'+row.id,{params:{organizationId}});
   await printPaidReceipt({...data,fiscalStatus:row.fiscalSubmission?.status,agtDocumentNo:row.fiscalSubmission?.documentNo || row.numero},{metodo:data.metodoPagamento,valorPago:Number(data.valorPago),trocoPara:Number(data.trocoPara)||undefined},true);
  } catch(error:any) {toast.error(error.response?.data?.error || 'Não foi possível reimprimir a factura.');}
  finally {setPrinting(false);}
 }
 if(!can('invoices.read'))return null;
 return <>
  <Button type="button" variant="outline" onClick={() => {setOpen(true);void search();}}>Histórico de mesas fechadas</Button>
  <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Histórico de mesas fechadas</DialogTitle><DialogDescription>Consulte os atendimentos com factura e reimprima o documento original. A reimpressão não altera o NIF nem gera outra venda.</DialogDescription></DialogHeader>
   <div className="flex flex-wrap items-end gap-3">
    <label className="text-sm">Mesa<select className="block rounded border bg-background p-2" value={mesaId} onChange={event=>setMesaId(event.target.value)}><option value="">Todas</option>{mesas.filter(m=>m.number>0).map(m=><option key={m.id} value={m.id}>Mesa {m.number}</option>)}</select></label>
    <label className="text-sm">Desde<input className="block rounded border bg-background p-2" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
    <label className="text-sm">Até<input className="block rounded border bg-background p-2" type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
    <Button disabled={loading} onClick={()=>void search()}>Pesquisar</Button>
   </div>
   {error && <p role="alert" className="text-destructive">{error}</p>}
   {loading ? <p role="status">A carregar...</p> : rows.length === 0 ? <p>Nenhum atendimento com factura encontrado neste período.</p> : rows.map(row=><section key={row.id} className="space-y-3 rounded-xl border p-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><strong>Mesa {row.session.mesa.number} · {row.numero || row.id.slice(0,8)} · {row.status}</strong>{row.status === 'paga' && can('invoices.print') && <Button disabled={printing} variant="outline" onClick={()=>void print(row)}>Reimprimir factura</Button>}</div>
    <p className="text-sm">Abertura: {new Date(row.session.abertaEm).toLocaleString('pt-PT',{timeZone:'Africa/Luanda'})} · Fecho: {row.session.fechadaEm ? new Date(row.session.fechadaEm).toLocaleString('pt-PT',{timeZone:'Africa/Luanda'}) : '—'}</p>
    <p className="text-sm">Cliente: {row.clienteNome || 'Consumidor final'} · NIF: {row.clienteNif || 'Não indicado'}</p>
    <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-left text-xs"><thead><tr><th>Produto</th><th className="px-3">Quantidade</th><th>Preço</th></tr></thead><tbody>{row.itens.map((item:any)=><tr key={item.id} className="border-t"><td className="py-2">{item.nome}</td><td className="px-3">{item.quantidade}</td><td>{money(item.preco)}</td></tr>)}</tbody></table></div>
    <p className="font-bold">Total: {money(row.valorTotal)}</p>
    {!row.clienteNif && <p className="text-xs text-muted-foreground">A factura original não tem NIF. Reimprimir mantém os mesmos dados; a correcção de uma factura paga ou fiscalizada requer um fluxo de correcção próprio, ainda não disponível neste ecrã.</p>}
   </section>)}
  </DialogContent></Dialog>
 </>;
}
