import type {GroupedOrder} from '@/types/orders';
export type PendingAreaItem={key:string;createdAt:number;table:string;product:string};
export function pendingAreaItems(orders:GroupedOrder[]):PendingAreaItem[]{
 const seen=new Set<string>();const result:PendingAreaItem[]=[];
 for(const order of orders)for(const item of order.items){
  if(item.canceled||item.deliveredAt||item.prepared||(item.status&&item.status!=='pendente'))continue;
  const key=(item.sourceOrderId||order.orderIds[0]||order.id)+':'+item.id;
  if(seen.has(key))continue;seen.add(key);
  const createdAt=Date.parse(item.orderedAt||order.created_at);
  if(Number.isFinite(createdAt))result.push({key,createdAt,table:order.name,product:item.Product.name});
 }
 return result;
}
export class AreaAlertTracker{
 private initialized=false;
 private seen=new Set<string>();
 private reminded=new Map<string,number>();
 evaluate(items:PendingAreaItem[],now:number,delayMinutes:number,repeatMinutes:number){
  const first=!this.initialized;this.initialized=true;
  const newcomers=first?[]:items.filter(item=>!this.seen.has(item.key));
  items.forEach(item=>this.seen.add(item.key));
  const active=new Set(items.map(item=>item.key));
  for(const key of this.reminded.keys())if(!active.has(key))this.reminded.delete(key);
  const overdue=items.filter(item=>now-item.createdAt>=delayMinutes*60000);
  const due=overdue.filter(item=>!newcomers.some(fresh=>fresh.key===item.key)&&now-(this.reminded.get(item.key)??0)>=repeatMinutes*60000);
  return {newcomers,overdue,due};
 }
 acknowledge(items:PendingAreaItem[],now:number){items.forEach(item=>this.reminded.set(item.key,now));}
}
