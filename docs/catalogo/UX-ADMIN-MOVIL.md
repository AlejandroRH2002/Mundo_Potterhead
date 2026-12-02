# Usabilidad del catálogo administrativo

## Recorridos y métricas

Perfil de referencia: persona que usa aplicaciones web habitualmente y abre el catálogo administrativo por primera vez. Las métricas cuentan acciones de interfaz, excluyen la escritura y parten del punto indicado.

| Tarea | Punto de partida | Antes | Ahora |
| --- | --- | ---: | ---: |
| Guardar un cambio de precio | Información general de una ficha existente | 4 acciones (Continuar, Continuar, Revisar y Guardar) | 1 (Guardar cambios) |
| Abrir los conteos de una ficha | Tarjeta en el listado de Productos | 2 acciones (Ver diseños y Existencias) | 1 (Existencias) |
| Consultar movimientos de la ficha | Existencias de la ficha | Abrir Inventario, localizar la ficha y seleccionar Historial | 2 acciones (Entradas, ventas e historial e Historial) |
| Cancelar un movimiento | Diálogo de inventario | 2 botones con el mismo texto | 1 botón Cancelar |
| Leer el progreso del alta en celular | Asistente de alta | 4 tarjetas de pasos visibles | 1 tarjeta visible, con el número de paso y el total |

Son mediciones del flujo y del diseño, no tiempos de una sesión con participantes.

## Cambios de interfaz

- **Alta.** El asistente conserva sus cuatro etapas. La sección de diseños explica cuándo crear una versión con fotos propias y cuándo añadir tallas o colores al diseño actual. Agregar un diseño enfoca su nombre y le asigna un nombre provisional disponible. La acción Un solo diseño aparece mientras la ficha no tenga diseños.
- **Edición.** Guardar cambios desde Información general usa el guardado habitual, mantiene el estado seleccionado y muestra los errores de validación del formulario. La edición de diseños y fotografías sigue disponible desde la ficha.
- **Publicación.** El aviso muestra cuántos diseños están listos y cuántos quedarán pendientes. Sin diseños listos, se deshabilita la publicación y se describe cómo avanzar. Las comprobaciones y la confirmación del servidor siguen en el flujo.
- **Existencias.** La ficha indica que se debe introducir la cantidad física total y distingue un cero contado de un conteo pendiente. El enlace a movimientos filtra por producto y permite volver al inventario completo. Los borradores se identifican como tales, incluso cuando el indicador interno de visibilidad está apagado.
- **Responsive.** En celular se muestra el paso actual y las acciones principales usan el ancho disponible. Las acciones de navegación, listado y pie del asistente tienen un objetivo mínimo de 44 px. En tablet se ajusta el ancho de la tabla de inventario. La confirmación de movimientos indica si se debe introducir el total físico, una entrada o una salida.

## Verificación

- El navegador automatizado cubre 320, 375, 390, 480, 768, 1024 y 1440 px para listado, navegación administrativa, asistente y diálogo de inventario. Verifica ausencia de desbordamiento horizontal de página y el alto mínimo de los botones medidos. El conjunto también comprueba teclado, foco, cancelación, movimientos, reintentos y publicación con datos simulados.
- La instancia local se verificó con Playera de prueba UX. Cambiar el precio a $220 MXN y recargar conservó el valor. Después se restauró $219 MXN. El acceso directo abrió la talla M con ocho piezas y la etiqueta Producto en borrador. El historial filtrado mostró conteo inicial, entrada y venta.
- El script de navegador genera capturas de listado, asistente e inventario a 390 y 1440 px en `.tools/admin-responsive-evidence`. Los anchos emulan pantallas y no representan una prueba con teléfonos físicos.
- Prisma conserva su esquema e historial de migraciones. El backend devuelve a la interfaz el estado que ya existe en el registro del producto. La integración usa PostgreSQL desechable.
- Las fotos del flujo automatizado son simuladas. La prueba de almacenamiento real y el incidente de importación observado en desarrollo se mantienen fuera del alcance de este rediseño.

Los cambios se preparan en `codex/admin-mobile-ux`. La promoción a `main` requiere autorización de producción.


## Resultados de la ejecución

- Lint, TypeScript, 173 pruebas unitarias y compilación web aprobados.
- 47 pruebas de integración aprobadas, en dos suites (42 y 5).
- En la instancia local a 390 px, el ancho del documento pasó de 410 a 375 px con el selector de archivo visible. El borde del selector quedó en 342 px.
- Matriz de navegador aprobada, incluida la comprobación del borde del selector de archivo en los siete anchos.

## Validación interactiva de la rama

- En escritorio, se creó «Playera QA final» con el diseño Castillo, talla M. La revisión identificó la fotografía pendiente y permitió guardar el borrador. A 390 px se registró el conteo inicial de seis piezas, se consultó el historial y se archivó y restauró la ficha.
- En el importador del producto se simuló y confirmó una fila CSV con un segundo diseño, talla L azul y cuatro piezas. Inventario mostró ambas tallas con saldos independientes.
- En el escaparate, se buscó un producto, se eligió su presentación y se añadió al carrito en escritorio. En móvil se cambió la cantidad a dos, se verificaron $899.98 MXN y se retiró la línea. La API local confirmó el mismo total. WhatsApp se cubre con datos simulados en la suite de navegador.
- Promociones, Usuarios y Perfil se recorrieron a 390 y 1440 px sin desbordamiento de página. Se repitió la matriz automatizada de siete anchos, además de 173 pruebas unitarias, 47 de integración, lint y TypeScript.
- La prueba de navegador tiene una caché Vite exclusiva para que no invalide los módulos del desarrollo abierto. El seed crea un diseño y un SKU de talla única junto con cada nuevo producto de ejemplo. En la base de prueba ya existente se completaron las opciones de las fichas de ejemplo que carecían de ellas.
- La carga real de fotografías queda pendiente de una prueba con almacenamiento S3/R2 de desarrollo habilitado. La simulación de navegador cubre las fotos, publicación y cotización sin terceros. La rama no modifica el esquema ni las migraciones.
