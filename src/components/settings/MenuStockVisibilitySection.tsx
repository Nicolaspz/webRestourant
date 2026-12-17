'use client'
import { useEffect, useState } from 'react'
import { setupAPIClient } from '@/services/api'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { toast } from 'react-toastify'

export function MenuStockVisibilitySection() {
  const [settings, setSettings] = useState({ showUnavailableProductsInMenu: false, allowSalesWithoutStock: false })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    setupAPIClient().get('/organization/menu-stock-visibility')
      .then(({ data }) => setSettings(data))
      .catch(error => toast.error(error.response?.data?.error || 'Não foi possível carregar esta preferência.', { toastId: 'menu-stock-visibility-load' }))
      .finally(() => setLoading(false))
  }, [])
  async function update(field: keyof typeof settings, value: boolean) {
    setSaving(true)
    try {
      const { data } = await setupAPIClient().put('/organization/menu-stock-visibility', { [field]: value })
      setSettings(data)
      toast.success('Preferência actualizada.')
    } catch (error: any) { toast.error(error.response?.data?.error || 'Não foi possível guardar a preferência.') }
    finally { setSaving(false) }
  }
  return <div className="rounded-xl border bg-card p-5 space-y-3">
    <h3 className="text-lg font-semibold">Stock e disponibilidade nas vendas</h3>
    <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
      <div><Label htmlFor="allow-sales-without-stock">Permitir vendas com stock incompleto</Label>
        <p className="text-sm text-muted-foreground">Use temporariamente enquanto cadastra o stock e conclui as fichas técnicas. Desconta o disponível e permite vender mesmo quando falta stock. Os produtos continuam disponíveis no menu.</p>
        <p className="mt-2 text-xs text-muted-foreground">Desactive quando o cadastro estiver concluído para voltar a bloquear vendas sem stock suficiente. As vendas anteriores não serão descontadas novamente.</p>
      </div>
      <Switch id="allow-sales-without-stock" checked={settings.allowSalesWithoutStock} disabled={loading || saving} onCheckedChange={value => update('allowSalesWithoutStock', value)} />
    </div>
    <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
      <div><Label htmlFor="show-unavailable">Mostrar produtos sem stock</Label>
        <p className="text-xs text-muted-foreground">Com o modo temporário desactivado, estes produtos ficam visíveis mas não podem ser adicionados sem stock.</p>
      </div>
      <Switch id="show-unavailable" checked={settings.showUnavailableProductsInMenu} disabled={loading || saving} onCheckedChange={value => update('showUnavailableProductsInMenu', value)} />
    </div>
  </div>
}
