import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { errorMessage } from '@/shared/lib/money';
import { catalogService, type CatalogRow } from '../services/catalogService';
import type { ManagedProduct } from '../../../../shared/catalogManagement';
import {publicationSummary} from '../services/publication';
import { managedProductSchema } from '../../../../shared/catalogManagement';

function fieldLabel(path:PropertyKey[]):string {
 const names:Record<string,string>={name:'nombre',description:'descripción',price:'precio',category:'categoría',subcategory:'subcategoría',universe:'universo',code:'código',images:'imágenes',size:'talla',color:'color'};
 if(path[0]==='models')return `Diseño ${Number(path[1]??0)+1}${path[2]==='variants'?', opción '+(Number(path[3]??0)+1):''}`;
 return names[String(path[path[0]==='product'?1:0])]??'Datos del producto';
}

export function newManagedProduct():ManagedProduct {
 const id=crypto.randomUUID();return {code:'P-'+id,status:'draft',product:{name:'',description:'',price:0,category:'clothing',subcategory:null,universe:'harry-potter',images:[]},models:[]};
}
export function useCatalogManagement(){
 const [items,setItems]=useState<CatalogRow[]>([]),[total,setTotal]=useState(0),[page,setPage]=useState(1),[q,setQ]=useState(''),[category,setCategory]=useState(''),[subcategory,setSubcategory]=useState(''),[status,setStatus]=useState('');
 const [draft,setDraft]=useState<ManagedProduct>(),[selected,setSelected]=useState<string[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [baseline,setBaseline]=useState('');
 const [savedValue,setSavedValue]=useState<ManagedProduct>();
 const [loading,setLoading]=useState(true);
 const inFlight=useRef(false);
 const dirty=!!draft&&JSON.stringify(draft)!==baseline;
 const begin=(value:ManagedProduct)=>{setDraft(value);setSavedValue(value.id?structuredClone(value):undefined);setBaseline(JSON.stringify(value));setError('');setMessage('');};
 const close=()=>{if(dirty&&!window.confirm('Tienes cambios sin guardar. ¿Descartarlos y volver al listado?'))return false;setDraft(undefined);setSavedValue(undefined);setBaseline('');setError('');return true;};
 useEffect(()=>{if(!dirty)return;const beforeUnload=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};window.addEventListener('beforeunload',beforeUnload);return()=>window.removeEventListener('beforeunload',beforeUnload);},[dirty]);
 const query=useMemo(()=>new URLSearchParams({page:String(page),...(q?{q}:{}),...(category?{category}:{}),...(subcategory?{subcategory}:{}),...(status?{status}:{})}),[page,q,category,subcategory,status]);
 const refresh=useCallback(async()=>{const result=await catalogService.list(query);setItems(result.items);setTotal(result.total);},[query]);
 const run=useCallback(async<T>(operation:()=>Promise<T>,throwErrors=false):Promise<T|undefined>=>{if(inFlight.current)return;inFlight.current=true;setBusy(true);setError('');setMessage('');try{return await operation();}catch(error){setError(errorMessage(error));if(throwErrors)throw error;}finally{inFlight.current=false;setBusy(false);}},[]);
 useEffect(()=>{let ignore=false;setLoading(true);void catalogService.list(query).then(value=>{if(!ignore){setItems(value.items);setTotal(value.total);setSelected([]);}}).catch(error=>{if(!ignore)setError(errorMessage(error));}).finally(()=>{if(!ignore)setLoading(false);});return()=>{ignore=true;};},[query]);
 return {items,total,page,setPage,q,setQ,category,setCategory,subcategory,setSubcategory,status,setStatus,draft,savedValue,setDraft,begin,close,dirty,selected,setSelected,busy,loading,error,message,run,refresh:()=>run(refresh),
  open:(id:string)=>run(async()=>{const target=await catalogService.destination(id);const value=await catalogService.get(target.id);begin(value);return value;}),
  save:(override?:ManagedProduct,throwErrors=false)=>run(async()=>{const value=override??draft;if(value){const parsed=managedProductSchema.safeParse(value);if(!parsed.success)throw new Error('Revisa '+parsed.error.issues.map(issue=>fieldLabel(issue.path)+': '+issue.message).slice(0,3).join(' · '));const removed=value.removedVariantIds??[];const saved=await catalogService.save(parsed.data);begin(saved);const remaining=new Set(saved.models.flatMap(model=>model.variants.map(sku=>sku.id)));const deactivated=removed.filter(id=>remaining.has(id)).length;setMessage(removed.length?`Guardado: ${removed.length-deactivated} opciones eliminadas y ${deactivated} desactivadas para conservar sus referencias.`:publicationSummary(saved));try{await refresh();}catch{setMessage(publicationSummary(saved)+' El listado no pudo actualizarse; vuelve a cargarlo.');}return saved;}},throwErrors),
  deleteArchived:(item:CatalogRow)=>run(async()=>{
   await catalogService.deleteArchived(item.id,item.revision);
   setItems(current=>current.filter(row=>row.id!==item.id));
   setSelected(current=>current.filter(id=>id!==item.id));
   setTotal(current=>Math.max(0,current-1));
   setMessage('Producto eliminado definitivamente.');
   try{await refresh();}catch{setMessage('Producto eliminado definitivamente. Recarga para actualizar el listado.');}
  }),
  duplicate:(id:string)=>run(async()=>{const saved=await catalogService.duplicate(id);begin(saved);setMessage('Copia creada como borrador, sin existencias.');await refresh();return saved;}),
  state:(item:CatalogRow,status:ManagedProduct['status'])=>run(async()=>{await catalogService.bulk([{id:item.id,revision:item.revision}],{status});await refresh();setMessage(status==='archived'?'Producto archivado. Conservamos fotografías, existencias e historial.':'Producto restaurado como borrador. Revisa y publica cuando esté listo.');}),
  bulk:(changes:{status?:ManagedProduct['status'];category?:string})=>run(async()=>{await catalogService.bulk(items.filter(item=>selected.includes(item.id)).map(({id,revision})=>({id,revision})),changes);setSelected([]);await refresh();setMessage('Cambios aplicados a la selección.');}),
 };
}
