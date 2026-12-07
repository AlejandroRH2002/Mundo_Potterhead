import {SafeImage} from '@/shared/components/SafeImage';
import { adminLabels } from '../../../../shared/adminLabels';
import { Link } from 'react-router-dom';
import { useProductEditor } from '../hooks/useProductEditor';
import { categories, universes } from '@/features/catalog/services/productValidation';
import { taxonomy, categoryLabels, universeLabels } from '../../../../shared/catalogTaxonomy.ts';
export function ProductEditor({ editing = false }: { editing?: boolean }) {
  const editor = useProductEditor(editing);
  return <section className="shop-page admin-page"><Link className="shop-link" to="/admin">← {adminLabels.products}</Link>
    <h1 className="shop-title">{editing ? 'Editar producto' : 'Nuevo producto'}</h1>
    {editor.error && <p role="alert" className="shop-error">{editor.error}</p>}
    {editor.loading ? <p role="status">Cargando producto…</p> : <><p>Las existencias se administran por modelo en <Link className="shop-link" to="/admin/inventario">Inventario</Link>, sin modificar el saldo al guardar esta ficha.</p><form aria-busy={editor.saving || editor.uploading} className="shop-panel grid gap-5 md:grid-cols-2" onSubmit={event => { event.preventDefault(); void editor.save(); }}>
      <label>Nombre<input className="shop-input" name="name" required maxLength={150} value={editor.draft.name} onChange={editor.change} /></label>
      <label>Precio (MXN)<input className="shop-input" name="price" type="number" min="0.01" max="1000000" step="0.01" required value={editor.priceInput} onChange={editor.change} /></label>
      <label className="md:col-span-2">Descripción<textarea className="shop-input" name="description" required maxLength={5000} rows={4} value={editor.draft.description} onChange={editor.change} /></label>
      <label>Categoría<select className="shop-input" name="category" value={editor.draft.category} onChange={editor.change}>{categories.map(category => <option key={category} value={category}>{categoryLabels[category]}</option>)}</select></label>
      <label>Subcategoría<select className="shop-input" name="subcategory" required value={editor.draft.subcategory ?? ''} onChange={editor.change}><option value="">Selecciona una subcategoría</option>{taxonomy[editor.draft.category].map(item => <option key={item.slug} value={item.slug}>{item.label}</option>)}</select></label>
      <label>Universo<select className="shop-input" name="universe" value={editor.draft.universe} onChange={editor.change}>{universes.map(universe => <option key={universe} value={universe}>{universeLabels[universe]}</option>)}</select></label>
      <label>Precio anterior (opcional)<input className="shop-input" name="originalPrice" type="number" min="0.01" max="1000000" step="0.01" value={editor.originalPriceInput} onChange={editor.change} /></label>
      <label className="flex items-center gap-3"><input type="checkbox" name="isOnSale" checked={editor.draft.isOnSale ?? false} onChange={editor.change} /> Activar descuento</label>
      <label>Ruta o URL HTTPS de imagen (opcional)<input className="shop-input" name="image" value={editor.draft.image} onChange={editor.change} /></label>
      <label>Añadir imágenes (hasta 8)<input className="shop-input" type="file" multiple disabled={editor.uploading || editor.saving} accept="image/png,image/jpeg,image/webp,image/heic,image/heif,.heic,.heif" onChange={event => { const files = Array.from(event.target.files ?? []); event.target.value = ''; void editor.upload(files); }} /></label>
      <SafeImage src={editor.preview || '/images/product-placeholder.svg'} alt="Vista previa del producto" className="admin-preview rounded object-contain" />
      <div className="admin-gallery md:col-span-2" aria-label="Imágenes del producto">{editor.gallery.map((image, index) => <article key={image} className="admin-gallery-item"><SafeImage src={image} alt={'Imagen ' + (index + 1) + ' del producto'} width={160} height={160} loading="lazy" decoding="async"/><div className="admin-actions"><button type="button" className="shop-link" disabled={editor.uploading || editor.saving} aria-pressed={editor.draft.image === image} onClick={() => editor.setPrimary(image)}>{editor.draft.image === image ? 'Principal' : 'Hacer principal'}</button><button type="button" className="shop-link" disabled={editor.uploading || editor.saving} aria-label={'Quitar imagen ' + (index + 1)} onClick={() => editor.removeImage(image)}>Quitar</button></div></article>)}</div>
      <p className="md:col-span-2 text-sm" role="status">{editor.gallery.length} de 8 imágenes. Puedes mostrar distintos modelos en esta misma ficha; la imagen principal aparece en el catálogo.</p>
      <div className="admin-actions self-end"><button className="shop-button" aria-busy={editor.saving || editor.uploading} disabled={editor.saving || editor.uploading || !editor.ready}>{editor.uploading ? 'Cargando imagen…' : editor.saving ? 'Guardando…' : 'Guardar producto'}</button></div>
    </form></>}
  </section>;
}
