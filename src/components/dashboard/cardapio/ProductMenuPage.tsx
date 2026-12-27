'use client';
import {ActionButton} from '@/components/ui/action-feedback';


import { useMemo, useState } from 'react';
import { useMenu } from '@/components/hooks/useMenu';
import { useCategoryNavigation } from '@/hooks/useCategoryNavigation';
import { Header } from './Header';
import { SessionConflictModal } from './SessionConflictModal';
import { FeaturedProducts } from './FeaturedProducts';
import { CategorySection } from './CategorySection';
import { CartDrawer } from './CartDrawer';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';

export function ProductMenuPage() {
  const menu = useMenu();
  const categories = useMemo(() => Object.keys(menu.groupedProducts), [menu.groupedProducts]);
  const cartItemCount = useMemo(() => menu.cart.reduce((total, item) => total + item.quantity, 0), [menu.cart]);
  const [selectedCategory, setSelectedCategory] = useState<string|null>(null);
  const [productSearch, setProductSearch] = useState('');
  const selectCategory = (category: string) => {
    setSelectedCategory(category || null);
    setProductSearch('');
    if (category) window.requestAnimationFrame(() => document.getElementById(category.replace(/\s+/g, '-'))?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  if (!menu.isReady) {
    return <div className="min-h-screen bg-[#f6f7f9] p-4 sm:p-8" aria-label="A preparar cardápio">
      <div className="mx-auto max-w-[1480px] space-y-8">
        <div className="flex items-center justify-between rounded-3xl bg-white p-6 shadow-sm"><div className="space-y-3"><Skeleton className="h-8 w-52" /><Skeleton className="h-4 w-32" /></div><Skeleton className="h-11 w-32 rounded-xl" /></div>
        <div className="rounded-3xl bg-white p-6 shadow-sm"><div className="mb-6 flex gap-3"><Skeleton className="h-10 w-28 rounded-full" /><Skeleton className="h-10 w-36 rounded-full" /><Skeleton className="h-10 w-24 rounded-full" /></div><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }, (_, index) => <Skeleton key={index} className="h-64 rounded-2xl" />)}</div></div>
      </div>
    </div>;
  }

  if (menu.loadError) {
    return <div className="flex min-h-[70vh] items-center justify-center p-6"><div className="max-w-md rounded-3xl border bg-card p-8 text-center shadow-sm"><h2 className="text-xl font-bold">Não foi possível abrir o cardápio</h2><p className="mt-2 text-sm text-muted-foreground">{menu.loadError}</p><Button className="mt-6" onClick={() => window.location.reload()}>Tentar novamente</Button></div></div>;
  }

  return (
    <div className="min-h-screen bg-[#f6f7f9]">
      <Header tableNumber={menu.tableNumber} cartItemCount={cartItemCount} activeCategory={selectedCategory}
        groupedProducts={menu.groupedProducts} onCartClick={() => menu.setShowCart(true)}
        onCategoryClick={selectCategory} searchValue={productSearch} onSearchChange={value => { setProductSearch(value); if (value) setSelectedCategory(null); }} isCheckingSession={menu.isCheckingSession}
        hasSessionConflict={Boolean(menu.sessionConflict?.isConflict)} />
      <SessionConflictModal isOpen={Boolean(menu.sessionConflict?.isConflict)} conflict={menu.sessionConflict}
        tableNumber={menu.tableNumber} onClose={() => menu.setSessionConflict(null)}
        onSync={menu.syncWithExistingSession} onCreateNew={menu.createNewSession} />
      {!selectedCategory && !productSearch.trim() && <FeaturedProducts products={menu.getFeaturedProductsByTab()} activeTab={menu.activeTab}
        onTabChange={menu.setActiveTab} onAddToCart={menu.addToCart} />}
      <main className="mx-auto max-w-[1480px] px-4 py-4 sm:px-6">
        {selectedCategory && <ActionButton className="mb-6 rounded-full border bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100" onClick={() => setSelectedCategory(null)}>Ver todas as secções</ActionButton>}
        {!selectedCategory && !productSearch.trim() && <div className="mb-8 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4"><p className="font-semibold text-slate-900">Menu completo</p><p className="mt-1 text-sm text-slate-600">Pesquise pelo nome do produto ou escolha uma categoria. Toque num produto para o adicionar ao pedido.</p></div>}
        {selectedCategory && !menu.groupedProducts[selectedCategory]?.length && <p className="text-slate-600">Selecione uma subcategoria acima para ver os produtos. Se não houver subcategorias, esta categoria ainda não tem produtos disponíveis.</p>}
        {Object.entries(menu.groupedProducts).filter(([category])=>productSearch.trim() || !selectedCategory || category===selectedCategory).map(([category, products]) => {
          const query = productSearch.trim().toLocaleLowerCase('pt');
          const matchingProducts = query ? products.filter(product => `${product.name} ${product.description || ''}`.toLocaleLowerCase('pt').includes(query)) : products;
          return matchingProducts.length ? <CategorySection key={category} category={category} products={matchingProducts} onAddToCart={menu.addToCart} /> : null;
        })}
        {productSearch.trim() && !Object.values(menu.groupedProducts).flat().some(product => `${product.name} ${product.description || ''}`.toLocaleLowerCase('pt').includes(productSearch.trim().toLocaleLowerCase('pt'))) && <p className="rounded-xl border bg-white p-6 text-center text-muted-foreground">Nenhum produto encontrado para “{productSearch}”.</p>}
      </main>
      <CartDrawer isOpen={menu.showCart} tableNumber={menu.tableNumber} cart={menu.cart}
        total={menu.calculateTotal()} isSubmitting={menu.isSubmitting} onClose={() => menu.setShowCart(false)}
        onUpdateNotes={menu.updateCartNotes} onUpdateQuantity={menu.updateCartItem} onSubmitOrder={menu.submitOrder} />
    </div>
  );
}
