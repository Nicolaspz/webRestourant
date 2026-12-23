type ScreenAccess = { role: string; permissions: string[] };

export const screenPermissions:Record<string,string>={
 '/dashboard/clientes':'invoices.read',
 '/dashboard/cobrancas':'invoices.read',
 '/dashboard/proformas':'proformas.read',
 '/dashboard/roles':'super','/dashboard/areas':'areaOrders.read','/dashboard/cozinha':'areaOrders.read','/dashboard/bar':'areaOrders.read',
 '/dashboard/pedidos':'orders.read','/dashboard/mesa':'tables.read','/dashboard/cardapio':'tables.read',
 '/dashboard/category':'categories.read','/dashboard/takeaway':'orders.read','/dashboard/products':'products.read',
 '/dashboard/igredient':'recipes.read','/dashboard/stock':'stock.read','/dashboard/economato/areas':'areas.read',
 '/dashboard/economato':'pickups.read','/dashboard/caixa':'cash.read','/dashboard/compra':'purchases.read',
 '/dashboard/economato/stock':'stock.read','/dashboard/economato/pedidos':'transfers.read','/dashboard/economato/consumo':'consumption.read',
 '/dashboard/fornecedores':'suppliers.read','/dashboard/advanced':'advanced.read','/dashboard/users':'users.read',
 '/dashboard/settings':'settings.read','/dashboard':'dashboard.read',
};

/** Shared by the sidebar and the page gate, so hidden screens cannot be opened directly. */
export function canAccessScreen(access: ScreenAccess | null, path: string): boolean {
  if (!access) return false;
  const can = (key: string) => access.role === 'SUPER ADMIN' || (key !== 'super' && access.permissions.includes(key));
  // The bar operator has a dedicated workspace, independent of shared area/economato permissions.
  if (access.role.trim().toUpperCase() === 'BAR') {
    return (path === '/dashboard/bar' || path.startsWith('/dashboard/bar/')) && can('areaOrders.read');
  }
  if (path === '/dashboard/economato') return ['pickups.read', 'stock.read', 'transfers.read', 'stock.entries.create', 'consumption.read', 'areas.read'].some(can);
  const route = Object.keys(screenPermissions).sort((a, b) => b.length - a.length)
    .find(route => path === route || (route !== '/dashboard' && path.startsWith(route + '/')));
  return !!route && can(screenPermissions[route]);
}
