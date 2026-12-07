import {evaluateShipping,publicPromotions} from '../../shared/promotions.ts';
import type {PromotionsRepository} from '../repositories/promotions.ts';
import {applyGroupingSchema,adminCatalogQuerySchema} from '../../shared/productGrouping.ts';
import { skuInputSchema } from '../../shared/sizes.ts';
import { z } from 'zod';
import type { CatalogManagement } from '../repositories/catalogManagement.ts';
import { InventoryError, inventoryQuerySchema, movementSchema, modelSchema, quoteSchema } from '../../shared/inventory.ts';
import type { InventoryRepository } from '../repositories/inventory.ts';
import { catalogImage } from '../../shared/productImage.ts';
import { createUserSchema, changeUserSchema, userPageSchema } from '../../shared/userSchema.ts';
import { UserManagementError, type UserRepository } from '../repositories/users.ts';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { imageMime, MediaValidationError, type MediaStorage } from '../media.ts';
import { uploadInputSchema, completeUploadSchema } from '../../shared/mediaSchema.ts';
import { Prisma } from '@prisma/client';
import { isIP } from 'node:net';
import { loginSchema, registerSchema, profileSchema } from '../validation/auth.ts';
import { audit, type AuditEntry } from '../logger.ts';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { Auth } from '../security/auth.ts';
import { createLoginLimiter } from '../security/rateLimit.ts';
import type { ProductRepository } from './products.ts';
import { productDraftSchema, productPlaceholder } from '../../shared/productSchema.ts';
import { parseCatalogQuery, filterCatalog } from '../../shared/catalogQuery.ts';

class HttpError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }
function resourceId(value: string): string { try { const id=decodeURIComponent(value);if(!id || id.length>100)throw new Error();return id;}catch{throw new HttpError(400,'Identificador inválido.');} }
async function readBytes(request: IncomingMessage, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    size += buffer.length;
    if (size > limit) throw new HttpError(413, 'La solicitud es demasiado grande.');
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}
async function body(request: IncomingMessage, limit = 16 * 1024): Promise<Record<string, unknown>> {
  if (!request.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Se requiere JSON.');
  const bytes = await readBytes(request, limit);
  try {
    const value: unknown = JSON.parse(bytes.toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch { throw new HttpError(400, 'JSON inválido.'); }
}
function json(response: ServerResponse, status: number, value?: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(value === undefined ? undefined : JSON.stringify(value));
}
export function createApi({ auth, products, origin, secureCookies = false, sameSite = 'Strict', trustProxy = false,
  registrationEnabled = false, allowInlineImages = process.env.NODE_ENV !== 'production', limiter = createLoginLimiter(), ready = async () => {}, logger = audit, media, localMediaDir, users, inventory, adminProducts, catalogManagement,promotions,
}: { auth: Auth; products: ProductRepository; origin: string; secureCookies?: boolean;
  promotions?:PromotionsRepository; allowInlineImages?: boolean; catalogManagement?:CatalogManagement; inventory?: InventoryRepository; adminProducts?: ProductRepository; users?: UserRepository; media?: MediaStorage; localMediaDir?: string; sameSite?: 'Strict' | 'Lax' | 'None'; trustProxy?: boolean; registrationEnabled?: boolean;
  limiter?: (key: string) => boolean | Promise<boolean>; ready?: () => Promise<void>; logger?: (entry: AuditEntry) => void;
}) {
  if (sameSite === 'None' && !secureCookies) throw new Error('SameSite=None requires Secure.');
  const cookieName = secureCookies ? '__Host-mp_session' : 'mp_session';
  const cookie = (token: string, seconds: number) => `${cookieName}=${token}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${seconds}${secureCookies ? '; Secure' : ''}`;
  const tokenFrom = (request: IncomingMessage) => request.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1);

  return createServer((request, response) => {
    const started = Date.now();
    const requestId = randomUUID();
    let route = 'unknown';
    response.setHeader('X-Request-ID', requestId);
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    if (secureCookies) response.setHeader('Strict-Transport-Security', 'max-age=31536000');
    response.setHeader('Vary', 'Origin');
    response.on('finish', () => {
      if (route.startsWith('/health/') && response.statusCode === 200) return;
      logger({ event: 'request', requestId, route, method: request.method, status: response.statusCode, durationMs: Date.now() - started });
    });
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    const handle = async () => {
      const path = new URL(request.url ?? '/', 'http://localhost').pathname;
      const method = request.method ?? 'GET';
      route = /^\/api\/admin\/users(?:\/[^/]+)?$/.test(path) ? '/api/admin/users/:id?' : /^\/api\/products(?:\/[^/]+)?$/.test(path) ? '/api/products/:id?' :
        ['/api/quote', '/api/media/config', '/api/media/upload', '/api/media/complete', '/api/auth/session', '/api/auth/activity', '/api/auth/login', '/api/auth/logout', '/api/auth/register', '/api/users/me', '/health/live', '/health/ready'].includes(path) ? path : 'unknown';
      const requestOrigin = request.headers.origin;
      if (requestOrigin && requestOrigin !== origin) throw new HttpError(403, 'Origen no autorizado.');
      if (requestOrigin === origin) {
        response.setHeader('Access-Control-Allow-Origin', origin);
        response.setHeader('Access-Control-Allow-Credentials', 'true');
      }
      if (method === 'OPTIONS') {
        if (requestOrigin !== origin) throw new HttpError(403, 'Origen no autorizado.');
        const requestedMethod = request.headers['access-control-request-method'];
        const requestedHeaders = String(request.headers['access-control-request-headers'] ?? '').toLowerCase().split(',').map(value => value.trim()).filter(Boolean);
        if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(String(requestedMethod)) || requestedHeaders.some(value => !['content-type', 'x-requested-with'].includes(value))) throw new HttpError(403, 'Preflight no autorizado.');
        response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE');
        response.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Requested-With');
        response.setHeader('Access-Control-Max-Age', '600');
        json(response, 204); return;
      }
      if (path === '/health/live' && ['GET', 'HEAD'].includes(method)) { json(response, 200, { status: 'ok' }); return; }
      if (path === '/health/ready' && ['GET', 'HEAD'].includes(method)) {
        try { await ready(); } catch { throw new HttpError(503, 'Servicio no disponible.'); }
        json(response, 200, { status: 'ok' }); return;
      }
      const token = tokenFrom(request);
      const user = await auth.session(token,false);
      if (user && token && user.role!=='admin') response.setHeader('Set-Cookie', cookie(token,Math.floor((await auth.remainingMs?.(token)??auth.ttlMs)/1000)));
      if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
        if (request.headers.origin !== origin || request.headers['x-requested-with'] !== 'MundoPotterhead') throw new HttpError(403, 'Origen de solicitud no autorizado.');
      }
      if (path === '/api/quote' && method === 'POST') {
        if (!inventory) throw new HttpError(503, 'Validación de inventario no disponible.');
        const input=quoteSchema.safeParse(await body(request,2*1024*1024));
        if (!input.success) throw new HttpError(400, 'Cotización inválida.');
        const quote=await inventory.quote(input.data);json(response,200,{...quote,...(promotions?{shipping:evaluateShipping(quote.total,publicPromotions(await promotions.get()).shipping)}:{})});return;
      }
      if(path==='/api/promotions'&&method==='GET'){if(!promotions)throw new HttpError(503,'Promociones no disponibles.');json(response,200,publicPromotions(await promotions.get()));return;}
      if(path==='/api/admin/promotions'||path.startsWith('/api/admin/promotions/')){
       if(!user)throw new HttpError(401,'Inicia sesión para continuar.');if(user.role!=='admin')throw new HttpError(403,'Se requiere administrador.');if(!promotions)throw new HttpError(503,'Promociones no disponibles.');
       if(path==='/api/admin/promotions'&&method==='GET'){json(response,200,await promotions.get());return;}
       if(path==='/api/admin/promotions'&&method==='PUT'){json(response,200,await promotions.save(user.id,await body(request,8192)));return;}
       if(path==='/api/admin/promotions/products'&&method==='GET'){json(response,200,await promotions.products(Object.fromEntries(new URL(request.url??'/','http://localhost').searchParams)));return;}
       const match=path.match(/^\/api\/admin\/promotions\/products\/([^/]+)$/);if(match&&method==='GET'){json(response,200,await promotions.getProduct(resourceId(match[1])));return;}if(match&&method==='PATCH'){json(response,200,await promotions.product(user.id,resourceId(match[1]),await body(request,1024)));return;}
       throw new HttpError(405,'Operación de promociones no permitida.');
      }
      if (path==='/api/admin/catalog' || path.startsWith('/api/admin/catalog/')) {
        route='/api/admin/catalog';
        if(!user)throw new HttpError(401,'Inicia sesión para continuar.');
        if(user.role!=='admin')throw new HttpError(403,'Se requiere administrador.');
        if(!catalogManagement)throw new HttpError(503,'Gestión del catálogo no disponible.');
        const parts=path.split('/').filter(Boolean);
        if(path==='/api/admin/catalog'&&method==='GET'){const params=new URL(request.url??'/','http://localhost').searchParams;const query=adminCatalogQuerySchema.parse(Object.fromEntries(params));json(response,200,await catalogManagement.list(query));return;}
        if(path==='/api/admin/catalog/group/preview'&&method==='POST'){json(response,200,await catalogManagement.groupPreview(await body(request,256*1024)));return;}
        if(path==='/api/admin/catalog/group/apply'&&method==='POST'){const value=applyGroupingSchema.parse(await body(request,256*1024));json(response,200,await catalogManagement.groupApply(user.id,value.request,value.token));return;}
        if(path==='/api/admin/catalog/history'&&method==='GET'){const page=z.coerce.number().int().min(1).max(10000).parse(new URL(request.url??'/','http://localhost').searchParams.get('page')??1);json(response,200,await catalogManagement.history(page));return;}
        if(path==='/api/admin/catalog/preview'&&method==='POST'){json(response,200,await catalogManagement.preview(await body(request,2*1024*1024)));return;}
        if(path==='/api/admin/catalog/import'&&method==='POST'){const value=z.object({request:z.unknown(),token:z.string().max(200)}).strict().parse(await body(request,2*1024*1024));json(response,200,await catalogManagement.apply(user.id,value.request,value.token));return;}
        if(path==='/api/admin/catalog/bulk'&&method==='PATCH'){json(response,200,await catalogManagement.bulk(user.id,await body(request)));return;}
        if(path==='/api/admin/catalog'&&method==='POST'){json(response,201,await catalogManagement.save(user.id,await body(request,256*1024)));return;}
        if(parts.length===5&&parts[4]==='destination'&&method==='GET'){json(response,200,await catalogManagement.destination(resourceId(parts[3])));return;}
        if(parts.length===4&&method==='GET'){json(response,200,await catalogManagement.get(resourceId(parts[3])));return;}
        if(parts.length===4&&method==='DELETE'){
          const {revision}=z.object({revision:z.number().int().min(0).max(2147483647)}).strict().parse(await body(request));
          await catalogManagement.deleteArchived(user.id,resourceId(parts[3]),revision);json(response,204);return;
        }
        if(parts.length===5&&parts[4]==='duplicate'&&method==='POST'){json(response,201,await catalogManagement.duplicate(user.id,resourceId(parts[3])));return;}
        throw new HttpError(405,'Operación de catálogo no permitida.');
      }
      if (path.startsWith('/api/admin/inventory') || path.startsWith('/api/admin/products')) {
        route='/api/admin/inventory';
        if(!user)throw new HttpError(401,'Inicia sesión para continuar.');
        if(user.role!=='admin')throw new HttpError(403,'Se requiere administrador.');
        if(!inventory||!adminProducts)throw new HttpError(503,'Inventario no disponible.');
        const parts=path.split('/').filter(Boolean);
        if(parts[2]==='products' && method==='GET') {
          if(parts.length===4){const result=await adminProducts.get(resourceId(parts[3]));if(!result)throw new HttpError(404,'Producto no encontrado.');json(response,200,result);return;}
          if(parts.length===3){let query;try{query=parseCatalogQuery(new URL(request.url??'/','http://localhost').searchParams);}catch{throw new HttpError(400,'Filtros inválidos.');}json(response,200,await adminProducts.search!(query));return;}
        }
        if(parts[2]==='inventory') {
          const params=new URL(request.url??'/','http://localhost').searchParams;
          if(new Set(params.keys()).size!==Array.from(params.keys()).length)throw new HttpError(400,'Parámetros repetidos.');
          const query=inventoryQuerySchema.safeParse(Object.fromEntries(params));
          if(!query.success)throw new HttpError(400,'Filtros de inventario inválidos.');
          if(method==='GET'&&parts.length===4){json(response,200,await inventory.get(resourceId(parts[3])));return;}
          if(method==='GET'&&parts.length===3){json(response,200,await inventory.list(query.data));return;}
          if(method==='GET'&&parts.length===5&&parts[4]==='movements'){json(response,200,await inventory.history(resourceId(parts[3]),query.data));return;}
          if(method==='POST'&&parts.length===5&&parts[4]==='movements'){
            const parsed=movementSchema.safeParse(await body(request));if(!parsed.success)throw new HttpError(400,parsed.error.issues[0]?.message??'Movimiento inválido.');
            json(response,200,await inventory.move(user.id,resourceId(parts[3]),parsed.data));return;
          }
          if(method==='POST'&&parts.length===5&&parts[4]==='skus'){const input=skuInputSchema.safeParse(await body(request));if(!input.success)throw new HttpError(400,'Talla inválida.');json(response,201,await inventory.addSku(user.id,resourceId(parts[3]),input.data.size));return;}
          if(method==='POST'&&parts.length===5&&parts[3]==='models'){
            const parsed=modelSchema.safeParse(await body(request));if(!parsed.success)throw new HttpError(400,'Modelo inválido.');
            json(response,201,await inventory.model(user.id,resourceId(parts[4]),parsed.data));return;
          }
          if(method==='PATCH'&&parts.length===6&&parts[3]==='models'){
            const parsed=modelSchema.safeParse(await body(request));if(!parsed.success)throw new HttpError(400,'Modelo inválido.');
            json(response,200,await inventory.model(user.id,resourceId(parts[4]),parsed.data,resourceId(parts[5])));return;
          }
          if(method==='PATCH'&&parts.length===5&&parts[3]==='archive'){
            const value=await body(request);if(Object.keys(value).length!==1||typeof value.archived!=='boolean')throw new HttpError(400,'Indica archived.');
            await inventory.archive(user.id,resourceId(parts[4]),value.archived);json(response,204);return;
          }
        }
        throw new HttpError(405,'Operación de inventario no permitida.');
      }
      if (path === '/api/admin/users' || /^\/api\/admin\/users\/[^/]+$/.test(path)) {
        if (!user) throw new HttpError(401, 'Inicia sesión para continuar.');
        if (user.role !== 'admin') throw new HttpError(403, 'Se requiere administrador.');
        if (!users) throw new HttpError(503, 'Gestión de usuarios no disponible.');
        if (path === '/api/admin/users' && method === 'GET') {
          const params = new URL(request.url ?? '/', 'http://localhost').searchParams;
          if (new Set(params.keys()).size !== Array.from(params.keys()).length) throw new HttpError(400, 'Paginación inválida.');
          const parsed = userPageSchema.safeParse(Object.fromEntries(params));
          if (!parsed.success) throw new HttpError(400, 'Paginación inválida.');
          json(response, 200, await users.list(parsed.data)); return;
        }
        if (path === '/api/admin/users' && method === 'POST') {
          const parsed = createUserSchema.safeParse(await body(request));
          if (!parsed.success) throw new HttpError(400, 'Datos inválidos. La contraseña debe tener entre 20 y 256 caracteres.');
          json(response, 201, await users.create(user.id, parsed.data)); return;
        }
        if (path !== '/api/admin/users' && method === 'PATCH') {
          const parsed = changeUserSchema.safeParse(await body(request));
          if (!parsed.success) throw new HttpError(400, 'Cambio de usuario inválido.');
          let id: string;
          try { id = decodeURIComponent(path.slice('/api/admin/users/'.length)); } catch { throw new HttpError(400, 'Identificador inválido.'); }
          json(response, 200, await users.change(user.id, id, parsed.data)); return;
        }
        throw new HttpError(405, 'Operación no permitida.');
      }
      const localImage = /^\/api\/media\/local\/([a-f0-9]{64}\.(?:png|jpg|webp))$/.exec(path);
      if (localMediaDir && localImage && method === 'GET') {
        const bytes = await readFile(join(localMediaDir, localImage[1])).catch(error => {
          if (error.code === 'ENOENT') throw new HttpError(404, 'Fotografía no encontrada.');
          throw error;
        });
        response.writeHead(200, {'Content-Type': imageMime(bytes)});
        response.end(bytes);
        return;
      }
      if (localMediaDir && path === '/api/media/local' && method === 'POST') {
        if (!user) throw new HttpError(401, 'Inicia sesión para continuar.');
        if (user.role !== 'admin') throw new HttpError(403, 'Se requiere administrador.');
        const bytes = await readBytes(request, 10 * 1024 * 1024);
        const type = imageMime(bytes);
        if (type !== request.headers['content-type']) throw new HttpError(415, 'El tipo no coincide con la fotografía.');
        const extension = {'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[type];
        const name = createHash('sha256').update(bytes).digest('hex') + '.' + extension;
        await mkdir(localMediaDir,{recursive:true});
        await writeFile(join(localMediaDir,name),bytes,{flag:'wx'}).catch(error => {if(error.code!=='EEXIST')throw error;});
        json(response,201,{publicUrl:'/api/media/local/'+name});
        return;
      }
      if (path === '/api/media/config' || path === '/api/media/upload' || path === '/api/media/complete') {
        if (!user) throw new HttpError(401, 'Inicia sesion para continuar.');
        if (user.role !== 'admin') throw new HttpError(403, 'Se requiere administrador.');
        if (path.endsWith('/config') && method === 'GET') { json(response, 200, { enabled: !!(media || localMediaDir), maxBytes: media?.maxBytes ?? 10 * 1024 * 1024, ...(localMediaDir?{local:true}:{}) }); return; }
        if (path.endsWith('/complete') && method === 'POST') {
          if (!media) throw new HttpError(503, 'Carga de objetos no configurada.');
          const input = completeUploadSchema.safeParse(await body(request));
          if (!input.success) throw new HttpError(400, 'Carga inválida.');
          json(response, 200, { publicUrl: await media.complete(input.data.ticket) }); return;
        }
        if (path.endsWith('/upload') && method === 'POST') {
          if (!media) throw new HttpError(503, 'La carga de archivos no esta configurada.');
          const input = uploadInputSchema.safeParse(await body(request));
          if (!input.success) throw new HttpError(400, 'Selecciona una imagen PNG, JPEG o WebP de hasta 10 MB.');
          json(response, 200, await media.sign(input.data)); return;
        }
      }
      if(path==='/api/auth/activity'&&method==='POST'){
        if(!user||!token)throw new HttpError(401,'Tu sesión ha expirado. Inicia sesión nuevamente para continuar.');
        if(user.role!=='admin')throw new HttpError(403,'Se requiere administrador.');
        if(!z.object({}).strict().safeParse(await body(request,128)).success)throw new HttpError(400,'Solicitud de actividad inválida.');
        const active=await auth.session(token,true);if(!active)throw new HttpError(401,'Tu sesión ha expirado. Inicia sesión nuevamente para continuar.');
        response.setHeader('Set-Cookie',cookie(token,Math.floor((await auth.remainingMs?.(token)??auth.ttlMs)/1000)));json(response,200,{user:active});return;
      }
      if (path === '/api/auth/session' && method === 'GET') {
        json(response, 200, { user }); return;
      }
      if ((path === '/api/auth/login' || path === '/api/auth/register') && method === 'POST') {
        if (path.endsWith('/register') && (!registrationEnabled || !auth.register)) throw new HttpError(404, 'Ruta no encontrada.');
        let address = request.socket.remoteAddress ?? 'unknown';
        if (trustProxy) {
          // Only enable behind a proxy that overwrites X-Real-IP and blocks direct access.
          const forwarded = request.headers['x-real-ip'];
          if (typeof forwarded !== 'string' || !isIP(forwarded)) throw new HttpError(400, 'Proxy no configurado.');
          address = forwarded;
        }
        if (!await limiter(address)) {
          response.setHeader('Retry-After', '900');
          throw new HttpError(429, 'Demasiados intentos. Intenta más tarde.');
        }
        const value = await body(request);
        if (path.endsWith('/register')) {
          const input = registerSchema.safeParse(value);
          if (!input.success) throw new HttpError(400, 'Datos de registro no validos.');
          await auth.register!(input.data);
          json(response, 202, { message: 'Solicitud procesada. Si la cuenta es nueva, ya puedes iniciar sesion.' }); return;
        }
        const input = loginSchema.safeParse(value);
        if (!input.success) throw new HttpError(401, 'Credenciales incorrectas.');
        const session = await auth.authenticate(input.data.email, input.data.password);
        if (!session) throw new HttpError(401, 'Credenciales incorrectas.');
        await auth.revoke(token);
        response.setHeader('Set-Cookie', cookie(session.token,Math.floor((await auth.remainingMs?.(session.token)??auth.ttlMs)/1000)));
        json(response, 200, { user: session.user }); return;
      }
      if (path === '/api/auth/logout' && method === 'POST') {
        await auth.revoke(token);
        response.setHeader('Set-Cookie', cookie('', 0));
        json(response, 204); return;
      }
      if (path === '/api/users/me' && method === 'PATCH') {
        if (!user) throw new HttpError(401, 'Inicia sesión para continuar.');
        const value = await body(request);
        if (!profileSchema.safeParse(value).success) throw new HttpError(400, 'Perfil no valido.');
        // Identity and role are controlled by the server. No mass assignment.
        if (Object.keys(value).some(key => !['name', 'email'].includes(key))) throw new HttpError(400, 'Campo de perfil no permitido.');
        if (typeof value.name !== 'string' || !value.name.trim() || value.name.length > 150 || value.email !== user.email) throw new HttpError(400, 'Solo puedes cambiar el nombre. El correo de acceso se administra en el servidor.');
        json(response, 200, { user: await auth.updateName(user.id, value.name.trim()) }); return;
      }
      if (/^\/api\/products\/[^/]+\/image$/.test(path)) {
        route = '/api/products/:id/image';
        if (!['GET', 'HEAD'].includes(method)) throw new HttpError(405, 'Operación no permitida.');
        let id: string;
        try { id = decodeURIComponent(path.slice('/api/products/'.length, -'/image'.length)); }
        catch { throw new HttpError(400, 'Identificador inválido.'); }
        const product = await products.get(id);
        const match = product?.image.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
        if (!match || match[2].length > 2_800_000) throw new HttpError(404, 'Imagen no encontrada.');
        const bytes = Buffer.from(match[2], 'base64');
        let mime: string;
        try { mime = imageMime(bytes); } catch { throw new HttpError(404, 'Imagen no válida.'); }
        if (mime !== match[1]) throw new HttpError(404, 'Imagen no válida.');
        response.writeHead(200, { 'Content-Type': mime, 'Content-Length': bytes.length });
        response.end(method === 'HEAD' ? undefined : bytes);
        return;
      }
      if (path === '/api/products' || /^\/api\/products\/[^/]+$/.test(path)) {
        let id: string | undefined;
        try { id = path === '/api/products' ? undefined : decodeURIComponent(path.slice('/api/products/'.length)); }
        catch { throw new HttpError(400, 'Identificador inválido.'); }
        if (method === 'GET') {
          if (!id) {
            let query;
            try { query = parseCatalogQuery(new URL(request.url ?? '/', 'http://localhost').searchParams); }
            catch { throw new HttpError(400, 'Filtros de catálogo inválidos. Revisa categoría, subcategoría, precios y paginación.'); }
            const page = products.search ? await products.search(query) : filterCatalog(await products.list(), query);
            json(response, 200, { ...page, items: page.items.map(item => ({ ...item, image: catalogImage(item.id, item.image) })) }); return;
          }
          const resolution=products.resolvePublic?await products.resolvePublic(id):undefined;
          if(resolution?.kind==='unavailable'){json(response,404,{message:'Producto no disponible.',code:'PRODUCT_UNAVAILABLE'});return;}
          const result=resolution?(resolution.kind==='product'?resolution.product:null):await products.get(id);
          if (!result) throw new HttpError(404, 'Producto no encontrado.');
          json(response,200,{...result,...(resolution?.kind==='product'&&resolution.historical?{resolvedFrom:{id,...(resolution.modelId?{modelId:resolution.modelId}:{})}}:{})});return;
        }
        // Check authorization before parsing input or accessing mutation handlers.
        if (!user) throw new HttpError(401, 'Inicia sesión para continuar.');
        if (user.role !== 'admin') throw new HttpError(403, 'Esta operación requiere administrador.');
        if (method === 'DELETE' && id) {
          if (!await products.remove(id)) throw new HttpError(404, 'Producto no encontrado.');
          json(response, 204); return;
        }
        if ((method === 'POST' && !id) || (method === 'PUT' && id)) {
          const value = await body(request, 3 * 1024 * 1024);
          // Schema strips IDs/unknown fields and validates before persistence.
          const parsed = productDraftSchema.safeParse(value);
          if (!parsed.success) throw new HttpError(400, 'Datos de producto inválidos.');
          const draft = parsed.data;
          if (!allowInlineImages && draft.image !== productPlaceholder && !draft.image.startsWith('https://')) throw new HttpError(400, 'En producción se requiere una imagen alojada por HTTPS.');
          if (!allowInlineImages && draft.images?.some(image => !image.startsWith('https://'))) throw new HttpError(400, 'Las imágenes adicionales requieren HTTPS en producción.');
          const product = id ? await products.update(id, draft) : await products.create(draft);
          if (!product) throw new HttpError(404, 'Producto no encontrado.');
          json(response, id ? 200 : 201, product); return;
        }
      }
      throw new HttpError(404, 'Ruta no encontrada.');
    };
    void handle().catch((error: unknown) => {
      if(error instanceof z.ZodError){json(response,400,{message:error.issues[0]?.message??'Datos inválidos.'});return;}
      if (error instanceof InventoryError) { json(response,error.status,{message:error.message});return; }
      if (error instanceof MediaValidationError) { json(response, 400, { message: error.message }); return; }
      if (error instanceof UserManagementError) { json(response, error.status, { message: error.message }); return; }
      let status = error instanceof HttpError ? error.status : 500;
      let message = error instanceof HttpError ? error.message : 'No se pudo completar la solicitud.';
      if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2003'].includes(error.code)) {
        status = 409; message = 'La operación entra en conflicto con datos existentes.';
      }
      if (error instanceof Prisma.PrismaClientInitializationError ||
        (error instanceof Prisma.PrismaClientKnownRequestError && ['P1001', 'P1002', 'P2024'].includes(error.code))) {
        status = 503; message = 'Servicio temporalmente no disponible.';
      }
      const prismaCode = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : undefined;
      const missingColumn = prismaCode === 'P2022' || (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2010' && error.meta?.code === '42703');
      if (missingColumn) {
        status = 503;
        message = 'El esquema de la base de datos no está actualizado. El administrador debe aplicar las migraciones pendientes en la base de la API.';
      }
      if (!(error instanceof HttpError)) logger({ event: 'failure', requestId, route, status, code: missingColumn ? 'DATABASE_SCHEMA_OUTDATED' : prismaCode && /^P\d{4}$/.test(prismaCode) ? prismaCode : status === 503 ? 'DATABASE_UNAVAILABLE' : 'REQUEST_FAILED' });
      if (!response.headersSent) json(response, status, { message });
      else response.end();
    });
  });
}
