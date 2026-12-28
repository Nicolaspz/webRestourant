'use client';
import {useEffect} from 'react';
import {Button} from '@/components/ui/button';
import {useAreaOrderAlerts} from '@/hooks/useAreaOrderAlerts';
import type {GroupedOrder} from '@/types/orders';
export function AreaOrderAlerts({scope,orders,ready,onDelayChange}:{scope:string;orders:GroupedOrder[];ready:boolean;onDelayChange?:(value:number)=>void}){
 const alerts=useAreaOrderAlerts(scope,orders,ready);
 useEffect(()=>{onDelayChange?.(alerts.settings.delay);},[alerts.settings.delay,onDelayChange]);
 return <section aria-label="Alertas dos pedidos" className="rounded-xl border bg-card p-3 text-card-foreground space-y-2">
  <div className="flex flex-wrap items-center gap-3"><Button type="button" variant={alerts.enabled?'outline':'default'} onClick={()=>alerts.enabled?alerts.mute():void alerts.activate()}>{alerts.enabled?'Silenciar alertas':'Activar som'}</Button>
   {alerts.enabled&&<Button type="button" variant="outline" onClick={()=>void alerts.activate()}>Testar som</Button>}
   <span className="text-sm">{alerts.enabled?'Som activo neste painel':'Som desactivado neste painel'}</span>
   {alerts.overdueCount>0&&<strong role="status" className="rounded-lg border border-amber-500 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">{alerts.overdueCount} item(ns) sem acção há {alerts.settings.delay} min ou mais</strong>}
  </div>
  <p className="text-xs text-muted-foreground">Mantenha este painel aberto e o equipamento acordado. Clique em Activar som e confirme que ouve o teste. O lembrete pára ao iniciar a preparação.</p>
  <details><summary className="cursor-pointer text-sm font-medium">Configurar lembretes neste equipamento</summary><div className="flex flex-wrap gap-4 py-2 text-sm">
   <label>Sem acção durante <select aria-label="Minutos até ao primeiro lembrete" className="rounded border bg-background p-2 text-foreground" value={alerts.settings.delay} onChange={e=>alerts.changeSettings({...alerts.settings,delay:Number(e.target.value)})}>{Array.from({length:60},(_,i)=><option key={i+1} value={i+1}>{i+1} min</option>)}</select></label>
   <label>Repetir a cada <select aria-label="Intervalo dos lembretes" className="rounded border bg-background p-2 text-foreground" value={alerts.settings.repeat} onChange={e=>alerts.changeSettings({...alerts.settings,repeat:Number(e.target.value)})}>{Array.from({length:30},(_,i)=><option key={i+1} value={i+1}>{i+1} min</option>)}</select></label>
  </div><p className="text-xs text-muted-foreground">Tempos guardados por área e organização neste navegador.</p></details>
  {alerts.message&&<p aria-live="polite" className="text-sm">Último alerta: {alerts.message}</p>}
  {alerts.error&&<p role="alert" className="text-sm text-destructive">{alerts.error}</p>}
 </section>;
}
