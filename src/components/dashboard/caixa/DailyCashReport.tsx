'use client';
import {useEffect,useState} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {useAccess} from '@/contexts/AccessContext';
import {setupAPIClient} from '@/services/api';
import {printPdf} from '@/utils/printPdf';
import {createCashClosurePdf,saveCashClosurePdf} from './cashDeclarationPdf';

const money=(value:number)=>Number(value||0).toLocaleString('pt-AO',{minimumFractionDigits:2,maximumFractionDigits:2})+' Kz';
export default function DailyCashReport({organizationId}:{organizationId:string}) {
 const {access,can}=useAccess();
 const [day,setDay]=useState(()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Luanda',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()));
 const [closures,setClosures]=useState<any[]>([]);
 const [closureId,setClosureId]=useState('');
 const permitted=['ADMIN','SUPER ADMIN'].includes(access?.role||'')&&can('cash.read');
 useEffect(()=>{if(!permitted)return;let active=true;setupAPIClient().get('/caixas',{params:{organizationId}}).then(({data})=>{if(active)setClosures(data.filter((c:any)=>c.status==='fechado'));}).catch(()=>{if(active)setError('Não foi possível carregar os fechos anteriores.');});return()=>{active=false;};},[organizationId,permitted]);
 const [report,setReport]=useState<any>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 if(!['ADMIN','SUPER ADMIN'].includes(access?.role||'')||!can('cash.read'))return null;
 async function search(){setBusy(true);setError('');setReport(null);try{const {data}=await setupAPIClient().get('/caixas',{params:{organizationId,...(closureId?{reportCaixaId:closureId}:{day})}});setReport(data);}catch(e:any){setError(e.response?.data?.error||'Não foi possível consultar o resumo.');}finally{setBusy(false);}}
 async function print(){setBusy(true);setError('');try{await printPdf(createCashClosurePdf(report,'a4'));}catch(e:any){setError(e.message||'Não foi possível imprimir.');}finally{setBusy(false);}}
 return <section className="rounded-xl border bg-card p-4 text-card-foreground space-y-4">
  <h2 className="text-lg font-semibold">Fechos e resumo diário de vendas</h2>
  <p className="text-sm text-muted-foreground">Consulte cada dia separadamente, mesmo que o caixa tenha ficado aberto vários dias. Dia das 00h às 24h, hora de Luanda. Os produtos seguem a data do pagamento da factura; os recebimentos seguem a data de cada pagamento.</p>
  <div className="flex flex-wrap items-end gap-3"><label className="space-y-1 text-sm">Relatório<select className="block rounded-md border bg-background p-2 text-foreground" value={closureId} disabled={busy} onChange={e=>{setClosureId(e.target.value);setReport(null);}}><option value="">Vendas por dia</option>{closures.map(c=><option key={c.id} value={c.id}>Fecho · {c.user?.name} · {new Date(c.openedAt).toLocaleString('pt-PT',{timeZone:'Africa/Luanda'})} a {new Date(c.closedAt).toLocaleString('pt-PT',{timeZone:'Africa/Luanda'})}</option>)}</select></label><label className="space-y-1 text-sm">Dia<Input type="date" hidden={!!closureId} value={day} onChange={e=>{setDay(e.target.value);setReport(null);}} disabled={busy}/></label><Button type="button" disabled={busy||!day} onClick={()=>void search()}>{busy?'A consultar…':'Consultar'}</Button></div>
  {error&&<p role="alert" className="text-destructive">{error}</p>}
  {report&&<div className="space-y-3"><p className="font-semibold">{report.dia ? 'Dia '+report.dia.split('-').reverse().join('/') : 'Fecho de '+report.vendedor} · {report.quantidadeFaturas} factura(s) paga(s)</p>
   <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th className="p-2">Produto</th><th className="p-2">Quantidade</th><th className="p-2">Preço unitário</th><th className="p-2">Subtotal</th></tr></thead><tbody>{report.produtosVendidos.map((item:any,i:number)=><tr key={i} className="border-b"><td className="p-2">{item.produto}</td><td className="p-2">{item.quantidade}</td><td className="p-2 whitespace-nowrap">{money(item.precoUnitario)}</td><td className="p-2 whitespace-nowrap">{money(item.subtotal)}</td></tr>)}</tbody></table></div>
   <p>Total dos produtos: <strong>{money(report.totalProdutos)}</strong></p>
   {Object.entries(report.totaisPorMetodo).map(([method,value])=><p key={method} className="capitalize">{method}: <strong>{money(Number(value))}</strong></p>)}
   <p>Total recebido: <strong>{money(report.totalVendas)}</strong></p>
   {!!report.ajusteRecebimentos&&<p className="text-sm">Diferença entre recebimentos e produtos do dia: {money(report.ajusteRecebimentos)}</p>}
   <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy} onClick={()=>void print()}>Imprimir resumo</Button><Button type="button" disabled={busy} onClick={()=>{try{saveCashClosurePdf(report,'a4');}catch{setError('Não foi possível guardar o PDF.');}}}>Guardar PDF</Button></div>
  </div>}
 </section>;
}
