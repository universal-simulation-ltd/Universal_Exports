import { plainPrice } from './currency'
import { supabase } from './supabase'
import { accountReady } from './twoStepGate'

export interface CatalogueProduct {
  id: string
  code: string
  hsCode: string
  name: string
  description: string
  unitPrice: number
  vatPercent: number
}

const LOCAL_KEY = 'eboxy_catalogue'

function getLocal(): CatalogueProduct[] {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]')
  } catch {
    return []
  }
}

function setLocal(products: CatalogueProduct[]) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(products))
}

function rowToProduct(row: Record<string, string | number>): CatalogueProduct {
  return {
    id: row.id as string,
    code: (row.code as string) ?? '',
    hsCode: (row.hs_code as string) ?? '',
    name: (row.name as string) ?? '',
    description: (row.description as string) ?? '',
    unitPrice: Number(row.unit_price ?? 0),
    vatPercent: Number(row.vat_percent ?? 0),
  }
}

// Signed in, this also waits until the session owes no two-step code, before
// any read or write of exports_product_catalogue (twoStepGate.ts).
async function isAuthenticated(): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser()
  if (user) await accountReady(user.id)
  return !!user
}

export async function loadCatalogue(): Promise<CatalogueProduct[]> {
  if (!(await isAuthenticated())) return getLocal()
  // Products added signed out in this browser move into the account the
  // first time it is signed in (drafting needs no account, 2026-11-10).
  const local = getLocal()
  if (local.length) {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { error } = await supabase.from('exports_product_catalogue').upsert(
        local.map((p) => ({ id: p.id, user_id: user.id, code: p.code, hs_code: p.hsCode, name: p.name, description: p.description, unit_price: p.unitPrice, vat_percent: p.vatPercent })),
      )
      if (error) console.error('Error moving this browser\'s catalogue to the account:', error)
      else setLocal([])
    }
  }

  const { data, error } = await supabase
    .from('exports_product_catalogue')
    .select('*')
    .order('created_at', { ascending: true })

  if (error) {
    console.error('Error loading catalogue:', error)
    return getLocal()
  }

  return data.map(rowToProduct)
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10)

export async function addToCatalogue(product: Omit<CatalogueProduct, 'id'>): Promise<CatalogueProduct> {
  return (await addManyToCatalogue([product]))[0]
}

/** All of them, or (when it throws) none. In the order given. */
export async function addManyToCatalogue(products: Omit<CatalogueProduct, 'id'>[]): Promise<CatalogueProduct[]> {
  const added = products.map((p) => ({ ...p, id: newId() }))

  if (!(await isAuthenticated())) {
    setLocal([...getLocal(), ...added])
    return added
  }

  const { data: { user } } = await supabase.auth.getUser()
  const { error } = await supabase.from('exports_product_catalogue').insert(added.map((p) => ({
    id: p.id,
    user_id: user!.id,
    code: p.code,
    hs_code: p.hsCode,
    name: p.name,
    description: p.description,
    unit_price: p.unitPrice,
    vat_percent: p.vatPercent,
  })))

  if (error) {
    console.error('Error adding products:', error)
    throw error
  }
  return added
}

export async function removeFromCatalogue(id: string): Promise<void> {
  if (!(await isAuthenticated())) {
    setLocal(getLocal().filter((p) => p.id !== id))
    return
  }

  const { error } = await supabase.from('exports_product_catalogue').delete().eq('id', id)
  if (error) console.error('Error removing product:', error)
}

export async function updateCatalogueProduct(updated: CatalogueProduct): Promise<void> {
  if (!(await isAuthenticated())) {
    setLocal(getLocal().map((p) => p.id === updated.id ? updated : p))
    return
  }

  const { error } = await supabase
    .from('exports_product_catalogue')
    .update({
      code: updated.code,
      hs_code: updated.hsCode,
      name: updated.name,
      description: updated.description,
      unit_price: updated.unitPrice,
      vat_percent: updated.vatPercent,
    })
    .eq('id', updated.id)

  if (error) {
    console.error('Error updating product:', error)
    throw error
  }
}

/** The catalogue has no currency of its own: its prices are in the deal's. */
export function catalogueDisplayTitle(p: CatalogueProduct, currency?: string): string {
  return `${p.name} (${plainPrice(p.unitPrice, currency)})`
}
