type ManagedItemIdentity = {
  product?: {name?:string}; Product?: {name?:string};
  selectedIngredient?: {name:string} | null;
  unitPrice?: number | string | null;
};
export function managedItemPrice(item: ManagedItemIdentity): string {
  if (item.unitPrice === undefined || item.unitPrice === null || !Number.isFinite(Number(item.unitPrice))) return 'Preço não registado';
  return Number(item.unitPrice).toLocaleString('pt-AO', {minimumFractionDigits:2,maximumFractionDigits:2}) + ' Kz';
}
export function managedItemLabel(item: ManagedItemIdentity): string {
  const name = item.product?.name || item.Product?.name || 'Produto';
  return [name, item.selectedIngredient?.name, managedItemPrice(item)].filter(Boolean).join(' — ');
}
