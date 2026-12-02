import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Upload } from 'lucide-react';
import { productInputSchema, UNITS, type Category, type Paged, type Product } from '@felah/shared';
import { api, ApiError, qs } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useMe } from '../lib/auth';
import { useToast } from '../lib/toast';
import { CheckInput, ErrorState, LoadingButton, Modal, PageTitle, SelectInput, Skeleton, TextArea, TextInput } from '../components/ui';
import { ProductImage } from '../components/ProductImage';
import { Pager, Table, Td, Th } from './common';

const numOrNull = (v: any) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));

function ProductForm({ product, categories, onClose }: { product?: Product; categories: Category[]; onClose: () => void }) {
  const { t, pick, err } = useI18n(); const toast = useToast(); const qc = useQueryClient();
  const { register, handleSubmit, setValue, watch, setError, formState: { errors } } = useForm<any>({
    resolver: zodResolver(productInputSchema) as any,
    defaultValues: product ?? { sku: '', nameEn: '', nameAm: '', descEn: '', descAm: '', categoryId: categories[0]?.id ?? '', price: '', salePrice: null, unit: 'piece', stock: 0, available: true, featured: false, images: [] },
  });
  const images: { url: string; publicId?: string }[] = watch('images') ?? [];
  const [uploading, setUploading] = useState(false);
  const save = useMutation({
    mutationFn: (v: any) => (product ? api.put<Product>(`/admin/products/${product.id}`, v) : api.post<Product>('/admin/products', v)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'products'] }); toast(t('common.saved')); onClose(); },
    onError: (e) => { if (e instanceof ApiError && typeof e.details === 'object' && e.details) Object.entries(e.details as any).forEach(([k, v]) => setError(k, { message: String(v) })); toast(err(e), 'err'); },
  });
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try { for (const f of Array.from(files).slice(0, 8 - images.length)) { const fd = new FormData(); fd.append('image', f); const r = await api.upload<{ url: string; publicId: string }>('/admin/uploads', fd); setValue('images', [...(watch('images') ?? []), r]); } }
    catch (e) { toast(err(e), 'err'); } finally { setUploading(false); }
  };
  const e = (k: string) => (errors[k]?.message ? t(String(errors[k]!.message)) : undefined);
  return (
    <form className="grid gap-3" noValidate onSubmit={handleSubmit((v) => save.mutate(v))}>
      <div className="grid gap-3 md:grid-cols-2">
        <TextInput label={t('product.name_en')} error={e('nameEn')} {...register('nameEn')} />
        <TextInput label={t('product.name_am')} lang="am" error={e('nameAm')} {...register('nameAm')} />
        <TextArea label={t('product.desc_en')} {...register('descEn')} /><TextArea label={t('product.desc_am')} lang="am" {...register('descAm')} />
        <TextInput label="SKU" error={e('sku')} {...register('sku')} />
        <SelectInput label={t('product.category')} error={e('categoryId')} {...register('categoryId')}>{categories.map((c) => <option key={c.id} value={c.id}>{pick(c, 'name')}</option>)}</SelectInput>
        <TextInput label={t('product.price')} type="number" step="0.01" min="0" inputMode="decimal" error={e('price')} {...register('price', { setValueAs: numOrNull })} />
        <TextInput label={t('product.sale_price')} type="number" step="0.01" min="0" inputMode="decimal" error={e('salePrice')} {...register('salePrice', { setValueAs: numOrNull })} />
        <SelectInput label={t('product.unit')} {...register('unit')}>{UNITS.map((u) => <option key={u} value={u}>{t(`unit.${u}`)}</option>)}</SelectInput>
        <TextInput label={t('product.stock')} type="number" min="0" step="1" inputMode="numeric" error={e('stock')} {...register('stock', { setValueAs: (v) => (v === '' ? NaN : Number(v)) })} />
      </div>
      <div className="flex flex-wrap gap-4"><CheckInput label={t('product.available')} {...register('available')} /><CheckInput label={t('product.featured')} {...register('featured')} /></div>
      <div>
        <span className="label">{t('product.images')}</span>
        <ul className="mb-2 flex flex-wrap gap-2">{images.map((im, i) => <li key={im.url} className="relative w-20"><ProductImage url={im.url} alt="" width={160} className="rounded-xl" /><button type="button" className="absolute -right-1 -top-1 rounded-full bg-red-600 p-1 text-white" aria-label={t('common.delete')} onClick={() => setValue('images', images.filter((_, j) => j !== i))}><Trash2 size={12} /></button></li>)}</ul>
        <label className="btn btn-outline cursor-pointer"><Upload size={16} aria-hidden />{uploading ? t('common.loading') : t('product.upload')}<input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={uploading || images.length >= 8} onChange={(ev) => { upload(ev.target.files); ev.target.value = ''; }} /></label>
        <p className="mt-1 text-xs text-ink-soft">{t('product.upload_hint')}</p>
      </div>
      <LoadingButton className="btn btn-primary" loading={save.isPending}>{t('common.save')}</LoadingButton>
    </form>
  );
}

export default function Products() {
  const { t, pick, money, err } = useI18n(); const { user } = useMe(); const toast = useToast(); const qc = useQueryClient();
  const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [page, setPage] = useState(1); const [low, setLow] = useState(false);
  const [edit, setEdit] = useState<Product | 'new' | null>(null);
  const cats = useQuery({ queryKey: ['admin', 'categories'], queryFn: () => api.get<Category[]>('/admin/categories') });
  const list = useQuery({ queryKey: ['admin', 'products', q, cat, page, low], queryFn: () => api.get<Paged<Product>>(`/admin/products${qs({ q, category: cat, page, pageSize: 20, lowStock: low ? 'true' : undefined })}`), placeholderData: (p) => p });
  const del = useMutation({
    mutationFn: (p: Product) => api.del(`/admin/products/${p.id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'products'] }); toast(t('common.deleted')); },
    onError: (e, p) => { if (e instanceof ApiError && e.code === 'product_has_orders' && confirm(t('admin.product_has_orders'))) { const { id, createdAt, updatedAt, soldCount, ...rest } = p as any; api.put(`/admin/products/${p.id}`, { ...rest, available: false }).then(() => qc.invalidateQueries({ queryKey: ['admin', 'products'] })); } else toast(err(e), 'err'); },
  });
  return (
    <div>
      <PageTitle right={<button className="btn btn-primary" onClick={() => setEdit('new')} disabled={!cats.data?.length}><Plus size={16} aria-hidden />{t('admin.add_product')}</button>}>{t('admin.products')}</PageTitle>
      <div className="mb-3 grid gap-2 md:grid-cols-[1fr_220px_auto]">
        <input className="input" type="search" placeholder={t('admin.search_products')} aria-label={t('admin.search_products')} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select className="input" aria-label={t('product.category')} value={cat} onChange={(e) => { setCat(e.target.value); setPage(1); }}><option value="">{t('shop.all')}</option>{cats.data?.map((c) => <option key={c.id} value={c.id}>{pick(c, 'name')}</option>)}</select>
        <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-5 w-5 accent-brand-600" checked={low} onChange={(e) => { setLow(e.target.checked); setPage(1); }} />{t('admin.low_stock_only')}</label>
      </div>
      {list.isLoading && <Skeleton className="h-48" />}
      {list.isError && <ErrorState error={list.error} onRetry={() => list.refetch()} />}
      {list.data && (
        <>
          <Table><thead><tr><Th /><Th>{t('product.name')}</Th><Th>SKU</Th><Th>{t('product.price')}</Th><Th>{t('product.stock')}</Th><Th>{t('orders.status')}</Th><Th /></tr></thead>
            <tbody>{list.data.items.map((p) => (
              <tr key={p.id}><Td><div className="w-12"><ProductImage url={p.images[0]?.url} alt="" width={96} className="rounded-lg" /></div></Td>
                <Td><strong>{pick(p, 'name')}</strong>{p.featured && <span className="chip ml-2 bg-accent-light text-accent-dark">★</span>}</Td><Td>{p.sku}</Td>
                <Td>{money(p.salePrice ?? p.price)}{p.salePrice != null && <span className="ml-1 text-xs text-ink-soft line-through">{money(p.price)}</span>}</Td>
                <Td className={p.stock <= 5 ? 'font-bold text-red-700' : ''}>{p.stock} {t(`unit.${p.unit}`)}</Td>
                <Td><span className={`chip ${p.available ? 'bg-brand-100 text-brand-800' : 'bg-gray-200 text-gray-800'}`}>{p.available ? t('product.available') : t('product.unavailable')}</span></Td>
                <Td className="whitespace-nowrap"><button className="btn btn-ghost !min-h-[36px]" onClick={() => setEdit(p)}>{t('common.edit')}</button>{user?.role === 'admin' && <button className="btn btn-ghost !min-h-[36px] text-red-700" onClick={() => confirm(t('common.confirm_delete')) && del.mutate(p)}>{t('common.delete')}</button>}</Td></tr>))}</tbody></Table>
          {list.data.items.length === 0 && <p className="mt-3 text-center text-sm text-ink-soft">{t('shop.empty_title')}</p>}
          <Pager data={list.data} page={page} setPage={setPage} />
        </>
      )}
      {edit && cats.data && <Modal wide title={edit === 'new' ? t('admin.add_product') : t('common.edit')} onClose={() => setEdit(null)}><ProductForm product={edit === 'new' ? undefined : edit} categories={cats.data} onClose={() => setEdit(null)} /></Modal>}
    </div>
  );
}
