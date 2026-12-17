# MINEX | Gestión de Relaciones Laborales

## Versión actual: V27.66 — 17/12/2026

## V27.64 — Indicadores visuales disciplinarios
- Se reorganiza el panel con tarjetas KPI y gráficas de barras para decisiones, áreas y tipos de falta.
- Se incorpora comparativo anual visual de procesos iniciados y decisiones emitidas.
- Los gráficos responden al filtro de año y muestran cifras junto a cada barra.

## V27.64 — Formulario disciplinario simplificado
- Para «Proceso disciplinario», se reemplaza el bloque genérico de gestión por un control específico del proceso.
- Se conservan fecha de seguimiento, fecha de cierre, estado, mes de cierre, días acumulados e historial de seguimientos.
- Se retiran de la vista disciplinaria los campos genéricos redundantes (detalle de solicitud, desarrollo del caso, observaciones y próximo paso); los datos históricos existentes no se eliminan.

## V27.64 — Indicadores disciplinarios ampliados
- Se agregan las decisiones «Suspensión hasta por 2 meses» y «Cierre de caso sin sanción».
- Se incorpora el campo «Tipo de falta» en la ficha del proceso disciplinario.
- El tablero muestra indicadores por área, decisión y tipo de falta para el año seleccionado, además de un comparativo anual de procesos iniciados y decisiones emitidas.
- El cierre sin sanción se reporta como resultado independiente de las sanciones disciplinarias.

## V27.43 — Gestión de conflictos y disciplina
- Se incorpora una pestaña independiente que consulta los casos existentes cuyo requerimiento es «Gestión de conflictos y disciplina», sin duplicar registros.
- El formulario de Casos permite clasificar estos registros como «Proceso disciplinario» u «Otra».
- Los procesos disciplinarios incorporan motivo de citación, desarrollo, decisión, fundamento y fecha de decisión.
- Las decisiones se organizan por gravedad: conversación de valor, llamado de atención escrito, suspensión hasta por 8 días, suspensión hasta por 1 mes y terminación del contrato.
- La nueva pestaña presenta procesos iniciados, decisiones emitidas por año, casos en trámite y distribución de decisiones.
- Los datos se guardan en el registro de caso existente y mantienen la sincronización actual con Supabase.

## Versión anterior: V27.32 — 15/10/2026

## V27.32 — Alertas por periodos superpuestos
- Se detectan periodos de incapacidad que coinciden para la misma persona y se muestran en un panel de alerta y en las filas afectadas.
- La alerta muestra ambas clasificaciones, los tramos coincidentes y el número de días que se deben revisar.
- El acumulado sigue contando los días calendario coincidentes una sola vez; los informes PDF y Excel incluyen el detalle de coincidencias.

## V27.31 — Control interno de eventos de empleado
- Se agregan diagnóstico y código CIE-10 opcionales, origen reportado o calificado, estado de calificación, entidad, fecha de decisión y radicado.
- El informe individual en PDF incluye los datos del evento registrados.
- Se agrega descarga Excel individual o consolidada con resumen por persona, detalle de eventos y revisiones pendientes.
- Se puede filtrar el historial por origen y estado de calificación; la búsqueda también incluye diagnóstico y radicado.
- Todos los campos se sincronizan en la tabla JSONB existente y quedan visibles para usuarios autenticados de MINEX.

## V27.30 — Informes y alertas individuales
- La clase Licencia queda separada de fuero, incapacidad y otros eventos; los registros antiguos clasificados como “Otro · Licencia” se muestran como licencia.
- El tablero señala revisiones vencidas, las del día y las próximas dentro de 7 días.
- Desde el historial de una persona se puede imprimir o guardar en PDF una ficha cronológica, con días de incapacidad acumulados y alerta configurada.
- Las licencias y fueros no se suman al acumulado de incapacidad.

## V27.29 — Reparación de inicio de sesión
- Se corrige un error de sintaxis en el historial cronológico de empleados que impedía iniciar el JavaScript de la aplicación y dejaba el formulario de acceso sin funcionamiento.
- Se renueva la caché del navegador para distribuir el archivo corregido.
- Se incluyen licencias y clasificaciones EG, AT y accidente de tránsito como sugerencias en el registro de eventos.

## V27.28 — Seguimiento de fueros e incapacidades
- Nueva sección para asociar eventos de fuero, incapacidades y otros tipos configurables a empleados existentes.
- Presenta el historial cronológico individual, duración por evento y días de incapacidad acumulados en una ventana móvil.
- Permite configurar umbrales internos de alerta preventiva y prioritaria; las alertas son operativas y no determinan consecuencias legales.
- La información se sincroniza en Supabase y está disponible a todos los usuarios autenticados de MINEX.
- Para habilitar la sección, ejecutar una vez `supabase-schema.sql` en Supabase > SQL Editor y recargar la aplicación.
- Registrar solo información necesaria para gestión; la ficha no sustituye una calificación formal.

## V27.27 — Rendimiento del menú
- Se reutilizan métricas, agrupaciones de informes, detección de duplicados y categorías de seguimientos hasta que cambian los datos.
- Las búsquedas globales reutilizan el texto normalizado de cada registro.
- Empleados carga 100 filas por vez y ofrece un botón para mostrar más.
- Al abrir Casos, Seguimientos o Empleados se inicia con una cantidad de filas acotada.
- La sincronización con Supabase se mantiene sin cambios.

## V27.26 — Menú más ágil
- Se reutilizan resultados de indicadores, seguimientos, reportes y detección de duplicados mientras los datos no cambien.
- Las búsquedas reutilizan índices de texto por registro para evitar normalizar todos los campos en cada actualización.
- Las métricas se calculan en un recorrido de los casos y se conservan para las pantallas que las comparten.
- Se actualiza la versión de caché de la aplicación.

## V27.25 — Navegación de seguimientos más ágil
- Las secciones reutilizan los datos cargados y no vuelven a descargarlos al navegar.
- Seguimientos muestra inicialmente hasta 50 registros por categoría y permite cargar más.
- La búsqueda de empleados actualiza solo los resultados y conserva el foco en el campo.
- Se renueva la versión de caché para que los navegadores reciban los archivos publicados más recientes.

## V27.24 — Centros de trabajo unificados y mejor fluidez
- Se agrupan variantes claras de centros de trabajo para evitar opciones duplicadas en los filtros.
- Se normalizan variantes de Dinastía, Edificio Calle 13, Gran Estación, Alto Viento, Lajas, Patio Centro, Patio La Lejía, La Unión y Esmeralda.
- El campo Centro de trabajo permite seleccionar una sugerencia existente o escribir un centro nuevo.
- Se conservan separadas las opciones que pueden representar ubicaciones distintas, como Patio Centro, Patio Centro 1 y Patio Centro 2.
- La tabla de Casos carga 100 filas por vez y permite mostrar más cuando se necesite.
- La búsqueda de Casos espera brevemente a que termine la escritura antes de filtrar y reconstruir la lista.
- Se reutilizan opciones y cálculos de días hábiles ya procesados mientras no cambien sus datos.

## V27.22 — Fecha límite legal y priorización simple
- Se agrega una fecha límite legal independiente, resaltada en negrilla en el formulario y en la lista de Casos.
- La fecha límite legal no modifica días acumulados, promedios ni otros contadores.
- Se agregan prioridad y responsable asignado para organizar los casos.
- La lista permite filtrar por prioridad y responsable y ordenar primero los casos urgentes.
- Las nuevas propiedades se conservan al cargar y exportar los informes de detalle.
- El cálculo de días de gestión sigue siendo independiente de los vencimientos legales.

## V27.21 — Días hábiles de gestión en Casos
- Los días acumulados se cuentan desde el día siguiente a la radicación, de lunes a viernes, excluyendo festivos nacionales de Colombia.
- Los casos abiertos se cuentan hasta hoy y los cerrados hasta su fecha de cierre.
- El cálculo se aplica al abrir Casos, en el formulario, en los informes y en la exportación oficial.
- La cifra es un indicador interno de gestión; los vencimientos legales deben controlarse según la norma aplicable a cada trámite.

## V26.4 — Corrección de desbordamiento de filtros
- Se corrige el ancho mínimo de los campos de fecha nativos.
- Los grupos de filtros usan columnas flexibles con `minmax(0, 1fr)`.
- En resoluciones intermedias los filtros pasan a dos columnas para conservar legibilidad.
- Se evita el desbordamiento horizontal de filtros sin ocultar información.

## V26.3 — Experiencia responsive y filtros de Casos
- Se optimiza la pestaña **Casos** con grupos de filtros visualmente diferenciados.
- Se agregan indicadores de filtros activos y chips para retirar criterios individualmente.
- Los rangos de fechas muestran claramente los campos Desde y Hasta.
- Se mejora la búsqueda global, el contador de resultados y la jerarquía visual.
- Se incorpora una adaptación responsive global para navegación, paneles, formularios, tablas y acciones en móviles y tabletas.
- Se mantiene la operación en GitHub Pages sin introducir backend ni dependencia de autenticación ficticia.

Sistema web estático para la gestión de casos de Relaciones Laborales. GitHub es únicamente el medio de publicación del proyecto; MINEX mantiene su operación local mediante IndexedDB.

## V26.1 — Corrección estructural de descargas
- Se reconstruye la base sobre la versión V25.8, restaurando las funciones internas que habían quedado incompletas.
- Se elimina la dependencia de ExcelJS/CDN para la descarga de casos.
- Se incorpora **JSZip local** dentro del proyecto para generar el archivo directamente en el navegador.
- La plantilla oficial utilizada es exactamente el archivo `Libro3.xlsx` suministrado, conservando la hoja `VOLUMETRIAS`, formatos, fórmulas, tabla `Tabla1`, columnas ocultas y estructura del libro.
- La descarga de casos modifica únicamente el XML de datos necesario dentro del XLSX; el resto del libro se conserva sin reconstruirlo desde cero.
- Se actualiza automáticamente el rango de `Tabla1` al número real de casos exportados.
- Las fórmulas de columnas calculadas se conservan y se ajustan a cada fila.
- Se fuerza el recálculo al abrir el archivo en Excel.
- Se incorpora una copia embebida de la plantilla como respaldo si GitHub Pages no logra cargar el archivo desde `assets`.
- La detección y revisión de duplicados se conserva.
- Se mantiene un único `README.md`; no se crean READMEs por versión.

## V26.2 — Descarga de casos en el formato oficial (corrección)
- La descarga ya no depende de rutas que no existían en el repositorio (`./jszip.min.js` y `./data/case_template_base64.js`). `index.html` solo carga `app.js`; JSZip y la plantilla se cargan desde `app.js` con respaldos (`jszip.min.js` → `jszip_min.js` → CDN).
- Nueva plantilla embebida `case_template_base64.js` (hoja `VOLUMETRIAS`, `Tabla1`, estilos, anchos y columnas T:U ocultas, tomados de `CARGA0610.xlsx`). Contiene solo encabezados y una fila modelo.
- Las fórmulas se escriben con las fórmulas de columna calculada de `Tabla1` (antes se copiaba la fila 2, cuyas columnas VISIBLE_DASH y MATERNIDAD_DASH tenían fórmulas incorrectas). Además se guardan valores calculados para que el archivo se vea bien en cualquier visor.
- Se elimina `calcChain.xml` al exportar (quedaba desactualizado y Excel podía marcar el archivo como dañado).
- Se ajusta el alto de fila al texto, se limpian caracteres inválidos en XML y se aceptan fechas ISO o DD/MM/AAAA.
- «Exportar», «Seleccionados» y «Duplicados en revisión» descargan ahora en el mismo formato oficial.
- La detección y revisión de duplicados no se modificó.

## Carga incremental de datos
- Las nuevas cargas de casos y empleados comparan cada fila con la base existente.
- Las coincidencias se actualizan conservando su identificador y los registros nuevos se agregan.
- La información existente que no aparezca en el archivo no se elimina.
- Los duplicados dentro del mismo archivo continúan en revisión antes de incorporarse.

## Trabajo multiusuario con Supabase
- Los casos y empleados se almacenan en Supabase cuando el usuario inicia sesión.
- La bandeja de duplicados compartida usa `public.duplicate_reviews`.
- Los cambios remotos de casos, empleados y duplicados se actualizan mediante Supabase Realtime.
- Ejecuta una vez [`supabase-schema.sql`](./supabase-schema.sql) en Supabase > SQL Editor antes de usar la bandeja de duplicados compartida.
- La migración inicial compara los datos locales con los remotos; no borra información ni detiene la integración porque Supabase ya tenga registros.

## Funcionalidades conservadas
- Dashboard.
- Casos: creación, consulta, edición, cierre y seguimiento.
- Seguimientos y pendientes.
- Informes e indicadores.
- Base de empleados.
- Importación y exportación.
- Filtros y consultas.
- Detección de posibles duplicados.
- Revisión de duplicados antes de incorporar registros al maestro.
- Detalle de la solicitud.
- IndexedDB como almacenamiento operativo.
- Scroll y filtros de texto mejorados.

## Plantilla oficial de Casos
Archivo fuente: `Libro3.xlsx`.

Archivo incluido en el proyecto: `assets/FORMATO_CARGA_CASOS_RELACIONES_LABORALES.xlsx`.

La exportación no crea una hoja plana nueva: parte de la plantilla corporativa y conserva su estructura.

## Regla crítica: duplicados
La detección de posibles duplicados y la cola de **Revisión de duplicados** son funcionalidades críticas y no deben eliminarse ni simplificarse.

## Principio de desarrollo
Cada nueva versión parte de la anterior y conserva los avances existentes. Este `README.md` es el único README oficial y se actualiza en cada edición.

## Historial

### V26.2
- Corrección de la descarga de casos en el formato oficial (ver arriba).

### V26.1
- Corrección de la arquitectura de descarga de casos.
- Exportación XLSX mediante edición directa del paquete XLSX con JSZip.
- Uso exacto de `Libro3.xlsx` como plantilla oficial.
- Respaldo embebido de la plantilla.
- Restauración de funciones internas de la aplicación que habían quedado incompletas en V25.8.

### V25.8
- Corrección de carga de plantilla para GitHub Pages.
- Separación conceptual entre GitHub (publicación) y MINEX (aplicación/datos).

### V25.7
- Plantilla oficial integrada en el proyecto.

### V25.6
- Descarga de casos con estructura corporativa de `VOLUMETRIAS`.

### V25.5
- Ajustes de exportación para evitar descargas planas.

### V25.4
- Uso de plantilla Excel corporativa.

### V25.3
- Consolidación de documentación en un único README.

### V25.2
- Mejora de filtros de texto.

### V25.1
- Corrección del desplazamiento vertical.

### V25.0
- Preparación del proyecto para GitHub Pages.

### V24
- Base funcional anterior: casos, seguimientos, empleados, informes, importación/exportación y revisión de duplicados.


## V26.1 — corrección de arranque
- Se restauró la función `openDB()` de IndexedDB que faltaba en V26.
- Se conserva el almacenamiento local con los almacenes `cases`, `employees`, `volumetries`, `config` y `duplicateReviews`.
- No se modifica la lógica de revisión de duplicados ni la exportación XLSX.


## V27.64 — Corrección de distribución del formulario disciplinario
- El bloque de datos disciplinarios ahora ocupa las dos columnas disponibles del formulario.
- Motivo de citación y desarrollo se mantienen en columnas equilibradas; tipo de falta y fundamento ocupan el ancho completo.
- El panel de seguimiento aprovecha el ancho disponible y adapta su distribución a pantallas pequeñas.


## V27.64 — Trazabilidad de seguimientos disciplinarios
- Al registrar un nuevo seguimiento en un proceso disciplinario, el anterior último seguimiento se incorpora a `DISCIPLINA_DESARROLLO` con fecha y responsable.
- El nuevo comentario pasa a ser el último seguimiento y se conserva el historial completo.
- En procesos disciplinarios no se envía el seguimiento anterior al campo genérico `DESARROLLO DEL CASO`.


## V27.64 — Aislamiento de secciones disciplinarias
- Las secciones de conflictos y disciplina se muestran y habilitan solo cuando el requerimiento corresponde a Gestión de conflictos y disciplina.
- El bloque de control disciplinario solo se muestra y habilita al seleccionar Proceso disciplinario.
- En requerimientos distintos, los campos disciplinarios no se envían ni se sobrescriben al guardar; se preservan los datos históricos existentes.
- Se evita que controles ocultos con nombres repetidos interfieran con fechas de seguimiento y cierre.


## V27.64 — Corrección de visibilidad disciplinaria
- Se refuerza el ocultamiento del bloque de control y seguimiento disciplinario con atributo `hidden`, estado accesible y regla CSS `!important`.
- La condición se evalúa normalizando requerimiento y tipo de gestión; solo aparece en Gestión de conflictos y disciplina + Proceso disciplinario.
- Los controles ocultos permanecen deshabilitados y no participan en el guardado.


## V27.64 — Corrección de botones del modal de casos
- Los botones Cancelar y Guardar cambios permanecen dentro del ancho del formulario.
- Se corrige el modelo de caja del modal y se neutralizan posicionamientos/transformaciones flotantes que pudieran desplazar las acciones fuera del recuadro.


## V27.64 — Reorganización segura del formulario de casos
- Modal amplio y adaptable al espacio disponible; campos en columnas equilibradas y una columna en pantallas pequeñas.
- Secciones condicionales con visibilidad consistente desde apertura y al cambiar requerimiento/tipo.
- Procesos disciplinarios históricos muestran en sus campos específicos, como respaldo de lectura, el detalle de solicitud y desarrollo general cuando los campos disciplinares están vacíos. Los valores originales permanecen intactos.
- Se conservan historial, último seguimiento, fechas de cierre, estado y cálculos derivados. No se ejecutó migración masiva ni modificación directa de registros.


## V27.64 — Corrección estructural del modal de casos
- Se fija el ancho del modal al 96% del viewport (máximo 1600px) mediante estilos en el propio contenedor y reglas específicas de alta prioridad.
- Las acciones Cancelar/Guardar quedan en flujo normal dentro del formulario, no flotantes ni posicionadas fuera del panel.
- Se conserva el formulario, sus datos y la lógica condicional; este cambio es exclusivamente de presentación.


## V27.64 — Modal de casos anclado al viewport
- Se elimina la dependencia del cálculo flex y de los límites heredados del modal genérico.
- El panel de edición se ancla directamente a los cuatro bordes del viewport con margen uniforme de 12 px (6 px en pantallas estrechas), ancho y alto automáticos.
- El formulario interior usa el ancho completo disponible y conserva las secciones a dos columnas en escritorio y una en móvil.
- Las acciones permanecen en flujo normal al final del formulario. Cambio de presentación; no modifica ni elimina datos.


## V27.64 — Corrección de estructura HTML del formulario
- Se corrigió un cierre de contenedor prematuro: la sección de seguimiento disciplinario quedaba fuera del contenedor principal del formulario.
- El seguimiento disciplinario vuelve a quedar dentro del mismo panel que el resto de secciones, antes de las acciones Guardar/Cancelar.
- Esta corrección estructural evita que el navegador reubique las acciones y separe el panel visualmente.
- No modifica ni elimina datos, campos o registros.


## V27.64 — Ajuste fino del tamaño del modal
- Se reduce ligeramente el panel en escritorio dejando 28 px de margen por cada lado y ajustando el relleno interior a 20 px.
- Se mantiene el diseño adaptable y el tamaño compacto para móviles.
- No se modifican campos ni datos.


## V27.64 — Margen perimetral del formulario
- Se establece un margen uniforme de 40 px por cada lado en escritorio, acorde con la referencia visual compartida.
- En pantallas estrechas se conservan márgenes compactos de 8 px.
- No se modifican campos ni datos.


## V27.64 — Contraste visual del formulario
- Fondo general gris azulado muy claro para separar el panel del contenido.
- Secciones blancas con borde suave, esquinas redondeadas y sombra discreta.
- Campos con fondo gris tenue y foco visible al editar.
- Tarjetas de seguimiento diferenciadas sin cambiar la estructura ni los datos.


## V27.64 — Margen lateral de escritorio
- Se establece margen izquierdo y derecho de 100 px en escritorio.
- Se conserva margen vertical de 40 px y el ajuste compacto para pantallas estrechas.
- No se modifican datos ni campos.


## V27.64 — Criterios de indicadores disciplinarios
- Procesos por área: cuenta procesos disciplinarios iniciados en el año seleccionado, independientemente de que ya tengan decisión.
- Procesos por tipo de falta: usa el mismo universo de procesos iniciados en el año seleccionado; los registros sin dato se muestran como «Sin registrar».
- Decisiones adoptadas: cuenta únicamente decisiones con fecha de decisión dentro del año seleccionado.
- Evaluación anual: mantiene series independientes por año de fecha de inicio y año de fecha de decisión.


## V27.64 — Plazo disciplinario e indicadores adicionales
- Campo DISCIPLINA_FECHA_CONSIGNACION para procesos disciplinarios; se prioriza esta fecha y se usa FECHA como respaldo histórico.
- Plazo de 30 días hábiles, lunes a viernes, excluyendo festivos nacionales colombianos mediante calendario de festivos y traslados.
- Panel de procesos activos con fecha límite, días hábiles transcurridos y alertas de vencido, por vencer (cinco días hábiles o menos) y en plazo.
- Indicadores adicionales: antigüedad de pendientes, promedio de resolución en días hábiles y porcentaje de procesos con decisión en la cohorte anual de inicio.
- No se eliminan registros ni seguimientos existentes.


## V27.64 — Ajustes de consistencia del control disciplinario
- La fecha de consignación y la fecha de decisión se limpian si el caso deja de ser un proceso disciplinario, evitando mezclar campos con otras gestiones.
- El porcentaje de procesos con decisión cuenta decisiones registradas aunque falte su fecha; el promedio de resolución solo usa registros con fecha de decisión válida.
- Se añaden estilos diferenciados para alertas vencidas, próximas a vencer y en plazo.


## V27.64 — Consulta de reincidencia disciplinaria por persona
- Buscador por nombre dentro de los procesos disciplinarios de Gestión de conflictos y disciplina.
- Presenta los procesos encontrados y las sanciones con decisión y fecha registradas.
- Ventana móvil de 12 meses anclada en la sanción más reciente; sanciones dentro del periodo en verde y las anteriores en rojo.
- El conteo computable suma únicamente decisiones con fecha dentro de la ventana y advierte si supera el umbral de más de tres sanciones.
- No se alteran ni eliminan registros históricos.


## V27.65 — Catálogo reutilizable de tipos de falta
- El campo Tipo de falta conserva la escritura libre y ofrece sugerencias desplegables con los tipos registrados en procesos disciplinarios anteriores.
- Al guardar un proceso con un tipo nuevo, este queda disponible automáticamente para próximos registros.
- Las opciones se construyen a partir de los registros existentes; no se elimina ni modifica el histórico.


## V27.66 — Promedio de resolución en días calendario y hábiles
- El indicador de promedio de resolución presenta ambos valores: días calendario y días hábiles.
- El cálculo incluye únicamente procesos iniciados en el año seleccionado que tengan decisión y fechas de inicio y decisión válidas; excluye procesos abiertos.
- Se conserva el cálculo de días hábiles con exclusión de fines de semana y festivos nacionales configurados.


## V27.67 — Abreviaturas del promedio de resolución
- El indicador presenta el promedio en días calendario y días hábiles mediante las abreviaturas **DC** y **DH**.
- Se conserva el cálculo y los criterios de inclusión de la versión anterior; únicamente cambia el texto mostrado.


## V27.68 — Informe disciplinario independiente en Excel
- Se incorpora una exportación propia desde el módulo Gestión de conflictos y disciplina, independiente del informe general de Relaciones Laborales.
- El libro respeta el año seleccionado e incluye resumen ejecutivo, procesos por área, tipo de falta, decisiones, evolución anual, antigüedad de pendientes, control de plazos y detalle de procesos de la cohorte.
- El detalle permite consultar los registros que respaldan los indicadores. El control de plazos conserva los procesos activos y sus días hábiles transcurridos, restantes y fecha límite.
- Se mantiene la lógica de indicadores del panel: procesos por fecha de inicio, decisiones por fecha de decisión y promedios DC/DH únicamente para procesos con decisión y fechas válidas.


## V27.70 — Filtros por categoría en el panel disciplinario
- Filtros combinables por periodo, área, tipo de falta y decisión.
- Actualizan indicadores, gráficas, antigüedad, control de plazos y detalle de procesos.
- Acción para limpiar filtros. Cambiar el periodo reinicia área y tipo de falta para evitar selecciones incompatibles. No se modifican registros.


## V27.71 — Corrección de filtros dinámicos
- Se corrige la interpolación de las opciones de periodo, área, tipo de falta y decisión para mostrar los valores reales y no las expresiones de plantilla.
- Se renueva la versión de caché para forzar la carga de la interfaz corregida.
