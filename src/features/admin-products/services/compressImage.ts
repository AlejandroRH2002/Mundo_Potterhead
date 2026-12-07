export function validatePhoto(file:File) {
  const supported=/^image\/(?:png|jpeg|webp|hei[cf](?:-sequence)?)$/i;
  if (!file.size || !(supported.test(file.type) ||
    (!file.type || file.type==='application/octet-stream') && /\.(?:png|jpe?g|webp|hei[cf])$/i.test(file.name))) {
    throw new Error('Selecciona una fotografía PNG, JPEG o WebP. También puedes intentar con HEIC en navegadores compatibles.');
  }
  if (file.size > 20 * 1024 * 1024) throw new Error('El archivo original no puede superar 20 MB.');
}

export async function compressImage(file: File, maxSide = 1200): Promise<File> {
  validatePhoto(file);
  const url=URL.createObjectURL(file);
  let bitmap:ImageBitmap|undefined;
  try {
    let source:CanvasImageSource;
    let width:number,height:number;
    try {
      bitmap=await createImageBitmap(file);
      [source,width,height]=[bitmap,bitmap.width,bitmap.height];
    } catch {
      const image=new Image();
      image.src=url;
      try { await image.decode(); }
      catch { throw new Error('Tu navegador no pudo decodificar esta foto. Si está en HEIC, expórtala como JPEG y vuelve a seleccionarla.'); }
      [source,width,height]=[image,image.naturalWidth,image.naturalHeight];
    }
    if (!width || !height) throw new Error('Dimensiones inválidas.');
    const scale = Math.min(1, maxSide / Math.max(width,height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Este navegador no permite procesar imágenes.');
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const encode=(type:string)=>new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,type,0.8));
    const webp=await encode('image/webp');
    const blob=webp?.type==='image/webp'?webp:await encode('image/jpeg');
    if(!blob || !['image/webp','image/jpeg'].includes(blob.type))throw new Error('No se pudo comprimir la imagen. Prueba con una fotografía JPEG más pequeña.');
    return new File([blob],blob.type==='image/webp'?'product.webp':'product.jpg',{type:blob.type});
  } finally { bitmap?.close();URL.revokeObjectURL(url); }
}
