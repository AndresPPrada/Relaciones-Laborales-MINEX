const DB='minex_rl_v9';
const APP_VERSION='27.70';
const SUPABASE_URL='https://mftwqghegbmjszamungd.supabase.co';
const SUPABASE_KEY='sb_publishable_Ppkb2JNNTNXbEn3eaXOx4A_q3g0of-n';
const supabaseClient=window.supabase?.createClient(SUPABASE_URL,SUPABASE_KEY);
let cloudSession=null,cloudMigrated=false,cloudChannel=null,cloudRefreshTimer=null,cloudRefreshInFlight=false,cloudRefreshQueued=false,cloudSyncInProgress=false,cloudDuplicateReviewsAvailable=false,cloudEmployeeEventsAvailable=false;
let chartLoader=null,xlsxLoader=null,bootstrapLoader=null,jszipLoader=null;
let cloudInsertIdPromise=Promise.resolve();
const STORES=['cases','employees','volumetries','config','duplicateReviews','employeeEvents','employeeEventSettings'];
const state={page:'dashboard',cases:[],employees:[],duplicateReviews:[],employeeEvents:[],employeeEventSettings:null,eventEmployeeDocument:'',eventTypeFilter:'',eventOriginFilter:'',eventOriginStatusFilter:'',eventSearch:'',eventVisible:100,catalogs:{},charts:{},filters:{},reportFilters:{},selectedCases:new Set(),selectedEmployees:new Set(),selectedDuplicates:new Set(),empSearch:'',employeesVisible:100,followMode:'all',followVisible:50,sort:'recent',casesVisible:100,importRows:[],importType:'cases',importMeta:null,importInProgress:false,currentEditor:'Usuario autenticado',conflictYear:String(new Date().getFullYear()),disciplineAreaFilter:'',disciplineFaultFilter:'',disciplineDecisionFilter:'',disciplinePersonSearch:''};
const metricsCache=new WeakMap(),duplicateCache=new WeakMap(),groupStatsCache=new WeakMap(),caseSearchCache=new WeakMap(),employeeSearchCache=new WeakMap();
let filteredReportCache={source:null,signature:null,rows:null},followCache={source:null,today:null,data:null},eventTotalsCache={source:null,today:null,period:null,data:null},eventOverlapCache={source:null,data:null};
const CASE_FIELDS=['ITEM','FECHA','DISCIPLINA_FECHA_CONSIGNACION','FECHA LÍMITE LEGAL','MES','REQUERIMIENTO','EMP','DETALLE DE LA SOLICITUD','CEDULA','EMPLEADO / EMPRESA','ÁREA','CENTRO DE TRABAJO','SOLICITANTE','RESPONSABLE','PRIORIDAD','DESARROLLO DEL CASO','ÚTLIMO SEGUIMIENTO','OBSERVACIONES','PENDIENTE POR','FECHA DE SEGUIMIENTO','FECHA DE CIERRE','MES CIERRE','DIAS ACUMULADOS DEL PROCESO','ESTADO','VISIBLE_DASH','MATERNIDAD_DASH','TIPO_GESTION_CONFLICTO','DISCIPLINA_FECHA_DECISION','DISCIPLINA_MOTIVO_CITACION','DISCIPLINA_DESARROLLO','DISCIPLINA_DECISION','DISCIPLINA_FUNDAMENTO_DECISION','CONFLICTO_OTRA_DESCRIPCION','DISCIPLINA_TIPO_FALTA'];
const EMP_FIELDS=['EMPRESA CONTRATO','TIPO DOCUMENTO','DOCUMENTO','NOMBRE DEL EMPLEADO','ESTADO DEL EMPLEADO','CARGO','NIVEL EN LA ESTRUCTURA','JEFE INMEDIATO','SUB AREA','AREA / UNIDAD ORGANIZACIONAL','DIRECCION','GERENCIA','CLASIFICACION COSTO / GASTO','UBICACION','CLASIFICACION GENERAL','FECHA ANTIGÜEDAD','ULTIMA FECHA INGRESO','TELEFONO','CORREO'];
const DATE_FIELDS=['FECHA','DISCIPLINA_FECHA_CONSIGNACION','FECHA LÍMITE LEGAL','FECHA DE SEGUIMIENTO','FECHA DE CIERRE','FECHA ANTIGÜEDAD','ULTIMA FECHA INGRESO','DISCIPLINA_FECHA_DECISION'];
const USER_DISPLAY_NAMES={
 'aprada@minex.com.co':'ANDRES PRADA',
 'cyanez@minex.com.co':'CLAUDIA YAÑEZ',
 'duribe@minex.com.co':'DIEGO URIBE'
};

// IndexedDB: inicialización centralizada del almacenamiento local de MINEX.
// La V26 estaba invocando openDB() sin declarar esta función, impidiendo el arranque en GitHub Pages.
let dbPromise=null;
function openDB(){
  if(dbPromise) return dbPromise;
  dbPromise=new Promise((resolve,reject)=>{
    if(!window.indexedDB){
      dbPromise=null;
      reject(new Error('IndexedDB no está disponible en este navegador'));
      return;
    }
    const request=indexedDB.open(DB,5);
    request.onupgradeneeded=()=>{
      const db=request.result;
      for(const store of STORES){
        if(!db.objectStoreNames.contains(store)){
          db.createObjectStore(store,{keyPath:'_id',autoIncrement:true});
        }
      }
    };
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>db.close();
      resolve(db);
    };
    request.onerror=()=>{
      dbPromise=null;
      reject(request.error||new Error('No fue posible abrir el almacenamiento local'));
    };
    request.onblocked=()=>{
      // No rechazamos aquí: una pestaña antigua puede liberar el bloqueo.
    };
  });
  return dbPromise;
}
const esc=v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
const fmt=n=>new Intl.NumberFormat('es-CO').format(Number(n)||0);
const todayISO=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
function pad(n){return String(n).padStart(2,'0')}
function excelSerialToDate(n){if(typeof n!=='number'||!isFinite(n))return '';const d=new Date(Math.round((n-25569)*86400000));return isNaN(d)?'':`${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`}
function parseDateValue(v){
 if(v===null||v===undefined||v==='')return '';
 if(v instanceof Date&&!isNaN(v))return `${v.getFullYear()}-${pad(v.getMonth()+1)}-${pad(v.getDate())}`;
 if(typeof v==='number')return excelSerialToDate(v)||String(v);
 const s=String(v).trim();if(!s)return '';
 if(/^(?:\d{1,2}[-/.]\d{4}|\d{4}[-/.]\d{1,2})$/.test(s))return '';
 let m=s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);if(m)return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
 m=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);if(m)return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
 const d=new Date(s);return isNaN(d)?s:`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
}
function formatDate(v){const x=parseDateValue(v),m=String(x).match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?`${m[3]}/${m[2]}/${m[1]}`:String(v??'')}
function monthName(v){const m={'ENE':'Enero','FEB':'Febrero','MAR':'Marzo','ABR':'Abril','MAY':'Mayo','JUN':'Junio','JUL':'Julio','AGO':'Agosto','SEP':'Septiembre','OCT':'Octubre','NOV':'Noviembre','DIC':'Diciembre'};return m[String(v||'').toUpperCase()]||String(v||'')}
function norm(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase()}
function normalizeWorkCenter(value){const raw=String(value??'').trim();if(!raw)return '';const n=norm(raw).replace(/[.,]/g,' ').replace(/\s+/g,' ').trim();if(/DINASTIA/.test(n))return 'DINASTIA 1';if(/(EDF|EDIF|EDIFICIO)/.test(n)&&(n.includes('CALLE 13')||n.includes('CALLE3')))return 'EDIFICIO CALLE 13';if(n.includes('GRAN ESTACION'))return 'EDIFICIO GRAN ESTACIÓN';if(n.includes('ALTO VIENTO'))return 'MINA ALTO VIENTO';if(n.includes('LAJAS'))return 'MINA LAJAS';if(/^PATIO ?CENTRO (I|1)$/.test(n))return 'PATIO CENTRO 1';if(/^PATIO ?CENTRO (II|2)$/.test(n))return 'PATIO CENTRO 2';if(n==='PATIO LEJIA'||n==='PATIO LA LEJIA')return 'PATIO LA LEJÍA';if(n==='MINA LA UNION')return 'MINA LA UNIÓN';if(n==='ESMERALDA'||n==='MINA ESMERALDA'||n==='MINA LA ESMERALDA')return 'MINA ESMERALDA';return raw.toLocaleUpperCase('es-CO')}
function canonicalField(k){const n=norm(k);const map={'CEDULA':'CEDULA','DOCUMENTO':'CEDULA','DOCUMENTO DE IDENTIDAD':'CEDULA','NUMERO DOCUMENTO':'CEDULA','NOMBRE DEL EMPLEADO':'NOMBRE DEL EMPLEADO','EMPLEADO':'EMPLEADO / EMPRESA','EMPLEADO / EMPRESA':'EMPLEADO / EMPRESA','AREA':'ÁREA','AREA / UNIDAD ORGANIZACIONAL':'AREA / UNIDAD ORGANIZACIONAL','EMPRESA':'EMP','EMPRESA CONTRATO':'EMPRESA CONTRATO','FECHA LIMITE LEGAL':'FECHA LÍMITE LEGAL','FECHA DE SEGUIMIENTO':'FECHA DE SEGUIMIENTO','FECHA SEGUIMIENTO':'FECHA DE SEGUIMIENTO','FECHA CIERRE':'FECHA DE CIERRE','DIAS ACUMULADOS':'DIAS ACUMULADOS DEL PROCESO','DIAS ACUMULADOS DEL PROCESO':'DIAS ACUMULADOS DEL PROCESO','ULTIMO SEGUIMIENTO':'ÚTLIMO SEGUIMIENTO','OBSERVACION':'OBSERVACIONES','OBSERVACIONES':'OBSERVACIONES','ESTADO':'ESTADO'};return map[n]||k}
function statusText(v){const n=norm(v);if(['1','TRUE','CERRADO','CERRADA','FINALIZADO','FINALIZADA'].includes(n))return 'CERRADO';if(['0','FALSE','ABIERTO','ABIERTA','EN SEGUIMIENTO','SEGUIMIENTO'].includes(n))return 'EN SEGUIMIENTO';return String(v??'').trim()||'SIN ESTADO'}
function badge(v){const s=statusText(v),c=s==='CERRADO'?'green':s==='EN SEGUIMIENTO'?'amber':'gray';return `<span class="badge ${c}">${esc(s)}</span>`}
function txDone(tx){return new Promise((r,j)=>{tx.oncomplete=r;tx.onerror=()=>j(tx.error||new Error('Error de almacenamiento'))})}
async function allLocal(store){const db=await openDB();return new Promise((r,j)=>{const q=db.transaction(store).objectStore(store).getAll();q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)})}
async function addLocal(store,obj){const db=await openDB();return new Promise((r,j)=>{const q=db.transaction(store,'readwrite').objectStore(store).add(obj);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)})}
async function bulkAddLocal(store,rows,{clear=false}={}){if(!rows.length&&!clear)return;const db=await openDB();const tx=db.transaction(store,'readwrite'),os=tx.objectStore(store);if(clear)os.clear();for(const row of rows)os.add(row);await txDone(tx)}
async function bulkDeleteLocal(store,ids){if(!ids.length)return;const db=await openDB();const tx=db.transaction(store,'readwrite'),os=tx.objectStore(store);for(const id of ids)os.delete(id);await txDone(tx)}
async function putLocal(store,obj){const db=await openDB();return new Promise((r,j)=>{const q=db.transaction(store,'readwrite').objectStore(store).put(obj);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)})}
async function delLocal(store,id){const db=await openDB();return new Promise((r,j)=>{const q=db.transaction(store,'readwrite').objectStore(store).delete(id);q.onsuccess=r;q.onerror=()=>j(q.error)})}
async function clearLocalStore(store){const db=await openDB();return new Promise((r,j)=>{const q=db.transaction(store,'readwrite').objectStore(store).clear();q.onsuccess=r;q.onerror=()=>j(q.error)})}
async function setCloudCleared(store){
 const key=`cloudCleared:${store}`;
 await putLocal('config',{key,value:true});
}
async function cloudWasCleared(store){
 const rows=await allLocal('config');
 return rows.some(row=>row.key===`cloudCleared:${store}`&&row.value===true);
}
async function all(store){return cloudSession&&cloudTable(store)?cloudAll(store):allLocal(store)}
async function add(store,obj){return cloudSession&&cloudTable(store)?remoteAdd(store,obj):addLocal(store,obj)}
async function bulkAdd(store,rows,{clear=false}={}){return cloudSession&&cloudTable(store)?remoteBulkAdd(store,rows,{clear}):bulkAddLocal(store,rows,{clear})}
async function bulkDelete(store,ids){return cloudSession&&cloudTable(store)?remoteBulkDelete(store,ids):bulkDeleteLocal(store,ids)}
async function put(store,obj){return cloudSession&&cloudTable(store)?remotePut(store,obj):putLocal(store,obj)}
async function del(store,id){return cloudSession&&cloudTable(store)?remoteDelete(store,id):delLocal(store,id)}
async function clearStore(store){
 if(cloudSession&&cloudTable(store))await remoteClearTable(store);
 await clearLocalStore(store);
 if(cloudSession&&cloudTable(store))await setCloudCleared(store);
}
// MINEX usa IndexedDB como almacenamiento operativo local. GitHub es únicamente el medio de publicación del proyecto; no es una base de datos de MINEX.

function cloudTable(store){return store==='cases'?'cases':store==='employees'?'employees':store==='duplicateReviews'&&cloudDuplicateReviewsAvailable?'duplicate_reviews':store==='employeeEvents'&&cloudEmployeeEventsAvailable?'employee_events':store==='employeeEventSettings'&&cloudEmployeeEventsAvailable?'employee_event_settings':null}
function cloudRecord(store,row){
 if(store==='cases')return {id:row._id??undefined,item:row.ITEM??null,data:row,seguimientos_historial:Array.isArray(row.SEGUIMIENTOS_HISTORIAL)?row.SEGUIMIENTOS_HISTORIAL:[],updated_by:cloudSession?.user?.id||null};
 if(store==='employees')return {id:row._id??undefined,documento:String(row.DOCUMENTO||''),data:row,updated_by:cloudSession?.user?.id||null};
 if(store==='duplicateReviews')return {id:row._id??undefined,item:row.ITEM??null,data:row,review_status:row.reviewStatus||'PENDIENTE',detected_at:row.detectedAt||null,detected_by:row.detectedBy||null,updated_by:cloudSession?.user?.id||null};
 if(store==='employeeEvents')return {id:row._id??undefined,employee_document:String(row.employeeDocument||''),data:row,updated_by:cloudSession?.user?.id||null};
 if(store==='employeeEventSettings')return {id:row._id??undefined,data:row,updated_by:cloudSession?.user?.id||null};
 return row;
}
function localRecord(store,row){
 const data=row.data&&typeof row.data==='object'?{...row.data}:{};data._id=row.id;
 if(store==='cases'&&Array.isArray(row.seguimientos_historial))data.SEGUIMIENTOS_HISTORIAL=row.seguimientos_historial;
 if(store==='employees'&&row.documento&&!data.DOCUMENTO)data.DOCUMENTO=row.documento;
 if(store==='duplicateReviews'){data.reviewStatus=row.review_status||data.reviewStatus||'PENDIENTE';if(row.detected_at)data.detectedAt=row.detected_at;if(row.detected_by)data.detectedBy=row.detected_by}
 if(store==='employeeEvents'&&row.employee_document&&!data.employeeDocument)data.employeeDocument=row.employee_document;
 return data;
}
async function cloudAll(store){
 const table=cloudTable(store);if(!table)return allLocal(store);
 const {data,error}=await supabaseClient.from(table).select('*').order('id');
 if(error)throw error;return (data||[]).map(row=>localRecord(store,row));
}
async function allData(store){return cloudSession&&cloudTable(store)?cloudAll(store):allLocal(store)}
async function nextCloudId(table){
 const {data,error}=await supabaseClient.from(table).select('id').order('id',{ascending:false}).limit(1);
 if(error)throw error;
 return Number(data?.[0]?.id||0)+1;
}
async function insertCloudRecord(store,obj){
 const table=cloudTable(store);if(!table)return addLocal(store,obj);
 const base=cloudRecord(store,obj);delete base.id;
 for(let attempt=0;attempt<6;attempt++){
  const {data,error}=await supabaseClient.from(table).insert(base).select().single();
  if(!error)return data.id;
  if(error.code!=='23505')throw error;
  await new Promise(resolve=>setTimeout(resolve,Math.min(250*2**attempt,2000)));
  const nextId=await new Promise((resolve,reject)=>{
   cloudInsertIdPromise=cloudInsertIdPromise.catch(()=>{}).then(async()=>{
    try{resolve(await nextCloudId(table))}catch(error){reject(error)}
   });
  });
  const record={...base,id:nextId};
  const retry=await supabaseClient.from(table).insert(record).select().single();
  if(!retry.error)return retry.data.id;
  if(retry.error.code!=='23505')throw retry.error;
 }
 throw new Error(`No fue posible asignar un identificador libre para ${store}.`);
}
async function remoteAdd(store,obj){
 const table=cloudTable(store);if(!table)return addLocal(store,obj);
 return insertCloudRecord(store,obj);
}
async function remotePut(store,obj){
 const table=cloudTable(store);if(!table)return putLocal(store,obj);
 if(!obj._id)return remoteAdd(store,obj);
 const payload=cloudRecord(store,obj);delete payload.id;
 const {data,error}=await supabaseClient.from(table).update(payload).eq('id',obj._id).select('id');
 if(error)throw error;
 if(data?.length)return obj._id;
 const keyField=store==='cases'?'item':store==='employees'?'documento':null;
 const keyValue=store==='cases'?String(obj.ITEM??''):store==='employees'?String(obj.DOCUMENTO??''):'';
 if(keyField&&keyValue){
  const fallback=await supabaseClient.from(table).update(payload).eq(keyField,keyValue).select('id');
  if(fallback.error)throw fallback.error;
  if(fallback.data?.length)return fallback.data[0].id;
 }
 throw new Error(`No se encontró el registro remoto para actualizar (${store}:${keyValue||obj._id}).`);
 return obj._id;
}
async function remoteDelete(store,id){
 const table=cloudTable(store);if(!table)return delLocal(store,id);
 const {error}=await supabaseClient.from(table).delete().eq('id',id);
 if(error)throw error;
}
async function remoteBulkDelete(store,ids){for(const id of ids)await remoteDelete(store,id)}
async function remoteClearTable(store,onProgress){
 const table=cloudTable(store);if(!table)return clearLocalStore(store);
 let total=0;
 for(let pass=0;pass<20;pass++){
  const {data:rows,error:readError}=await supabaseClient.from(table).select('id').range(0,499);
  if(readError)throw readError;
  if(!rows?.length)break;
  const ids=rows.map(row=>row.id);
  const {error}=await supabaseClient.from(table).delete().in('id',ids);
  if(error)throw error;
  total+=ids.length;
  onProgress?.(total);
 }
 const {data:remaining,error}=await supabaseClient.from(table).select('id').limit(1);
 if(error)throw error;
 if(remaining?.length)throw new Error(`No se pudieron eliminar todos los registros de ${store}.`);
 return total;
}
async function remoteBulkAdd(store,rows,{clear=false}={}){
 const table=cloudTable(store);if(!table)return bulkAddLocal(store,rows,{clear});
 if(clear){
  for(let pass=0;pass<20;pass++){
   const {data:existing,error:readError}=await supabaseClient.from(table).select('id').range(0,999);
   if(readError)throw readError;
   if(!existing?.length)break;
   for(const row of existing){
    const {error}=await supabaseClient.from(table).delete().eq('id',row.id);
    if(error)throw error;
   }
  }
  const {data:remaining,error:verifyError}=await supabaseClient.from(table).select('id').limit(1);
  if(verifyError)throw verifyError;
  if(remaining?.length)throw new Error(`Supabase no permitió eliminar todos los registros de ${store}. Verifica las políticas DELETE de supabase-schema.sql.`);
 }
 if(!rows.length)return;
 const records=rows.map(row=>{const record=cloudRecord(store,row);delete record.id;return record});
 const {error}=await supabaseClient.from(table).insert(records);
 if(!error)return;
 const constraint=String(error.constraint||'');
 if(error.code!=='23505'||!constraint.endsWith('_pkey'))throw error;
 for(const row of rows)await insertCloudRecord(store,row);
}
async function migrateLocalToCloud(){
 if(cloudMigrated||!cloudSession)return;
 const [remoteCases,remoteEmployees,remoteDuplicates,localCases,localEmployees,localDuplicates]=await Promise.all([
  cloudAll('cases'),cloudAll('employees'),cloudAll('duplicateReviews'),
  allLocal('cases'),allLocal('employees'),allLocal('duplicateReviews')
 ]);
 const [casesCleared,employeesCleared,duplicatesCleared]=await Promise.all([
  cloudWasCleared('cases'),cloudWasCleared('employees'),cloudWasCleared('duplicateReviews')
 ]);
 if(remoteCases.length||remoteEmployees.length||remoteDuplicates.length){
  cloudMigrated=true;
  return;
 }
 if(!remoteCases.length&&!remoteEmployees.length&&!remoteDuplicates.length){
  const uniqueEmployees=new Map();
  for(const employee of localEmployees){
   const key=employeeKey(employee);
   if(key)uniqueEmployees.set(key,uniqueEmployees.has(key)?mergeImportedEmployee(uniqueEmployees.get(key),employee):employee);
  }
  if(localCases.length&&!casesCleared)await remoteBulkAdd('cases',localCases);
  if(uniqueEmployees.size&&!employeesCleared)await remoteBulkAdd('employees',[...uniqueEmployees.values()]);
  if(localDuplicates.length&&!duplicatesCleared){
   const copies=localDuplicates.map(row=>{const copy={...row};delete copy._id;return copy});
   await remoteBulkAdd('duplicateReviews',copies);
  }
  cloudMigrated=true;
  return;
 }
 cloudMigrated=true;
}
async function detectCloudSchema(){
 cloudDuplicateReviewsAvailable=false;
 cloudEmployeeEventsAvailable=false;
 const [duplicates,events,eventSettings]=await Promise.all([
  supabaseClient.from('duplicate_reviews').select('id').limit(1),
  supabaseClient.from('employee_events').select('id').limit(1),
  supabaseClient.from('employee_event_settings').select('id').limit(1)
 ]);
 if(!duplicates.error)cloudDuplicateReviewsAvailable=true;
 else if(duplicates.error.code!=='PGRST205')throw duplicates.error;
 else console.warn('Supabase aún no tiene public.duplicate_reviews. La bandeja de duplicados seguirá local hasta ejecutar supabase-schema.sql.');
 if(!events.error&&!eventSettings.error)cloudEmployeeEventsAvailable=true;
 else{
  const missing=[events,eventSettings].find(result=>result.error?.code==='PGRST205');
  const failure=[events,eventSettings].find(result=>result.error&&result.error.code!=='PGRST205');
  if(failure)throw failure.error;
  if(missing)console.warn('Supabase requiere las tablas employee_events y employee_event_settings. La sección de fueros e incapacidades quedará bloqueada hasta ejecutar supabase-schema.sql.');
 }
}
function startCloudRealtime(){
 if(!supabaseClient||cloudChannel)return;
 const scheduleRefresh=()=>{
  if(state.page==='upload'||cloudSyncInProgress)return;
  clearTimeout(cloudRefreshTimer);
  cloudRefreshTimer=setTimeout(()=>{
   refresh().catch(error=>console.error('No se pudo sincronizar el cambio remoto:',error));
  },350);
 };
 cloudChannel=supabaseClient.channel('minex-live')
  .on('postgres_changes',{event:'*',schema:'public',table:'cases'},scheduleRefresh)
  .on('postgres_changes',{event:'*',schema:'public',table:'employees'},scheduleRefresh)
  .on('postgres_changes',{event:'*',schema:'public',table:'duplicate_reviews'},scheduleRefresh)
  .on('postgres_changes',{event:'*',schema:'public',table:'employee_events'},scheduleRefresh)
  .on('postgres_changes',{event:'*',schema:'public',table:'employee_event_settings'},scheduleRefresh)
  .subscribe(status=>{
   if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')console.warn('Sincronización en tiempo real no disponible:',status);
  });
}
async function signInCloud(email,password){
 if(!supabaseClient)throw new Error('No se pudo cargar el cliente de Supabase');
 const {data,error}=await supabaseClient.auth.signInWithPassword({email,password});
 if(error)throw error;cloudSession=data.session;return cloudSession;
}
function authenticatedEditor(){
 const user=cloudSession?.user;
 const metadata=user?.user_metadata||{};
 const email=String(user?.email||'').trim().toLowerCase();
 if(metadata.full_name||metadata.name)return String(metadata.full_name||metadata.name).trim();
 if(USER_DISPLAY_NAMES[email])return USER_DISPLAY_NAMES[email];
 if(email.includes('claudia'))return 'CLAUDIA YAÑEZ';
 if(email.includes('andres')||email.includes('prada'))return 'ANDRES PRADA';
 if(email.includes('diego')||email.includes('uribe'))return 'DIEGO URIBE';
 return user?.email||'Usuario autenticado';
}
async function signOutCloud(){
 if(cloudChannel){await supabaseClient.removeChannel(cloudChannel);cloudChannel=null}
 clearTimeout(cloudRefreshTimer);
 await supabaseClient.auth.signOut();
 cloudSession=null;cloudMigrated=false;authPage();
}
function authPage(message=''){
 document.getElementById('app').innerHTML=`<div class="boot-error"><div class="card auth-card"><div class="brand-dark">MINEX</div><h1>Acceso a MINEX</h1><p>Ingresa para trabajar con la base compartida.</p><form id="authForm"><div class="field"><label>Correo</label><input type="email" name="email" required autocomplete="username"></div><div class="field"><label>Contraseña</label><input type="password" name="password" required autocomplete="current-password"></div><button class="btn primary" type="submit">Ingresar</button><p id="authStatus" class="auth-error" role="alert">${esc(message)}</p></form></div></div>`;
 bindAuthForm();
}
function bindAuthForm(){
 const form=document.getElementById('authForm');
 if(!form||form.dataset.bound==='true')return;
 form.dataset.bound='true';
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  const d=Object.fromEntries(new FormData(form)),button=form.querySelector('button'),status=form.querySelector('#authStatus')||form.appendChild(document.createElement('p'));
  status.id='authStatus';status.className='auth-error';status.setAttribute('role','alert');
  button.disabled=true;button.textContent='Conectando…';status.textContent='Validando acceso…';
  try{await signInCloud(String(d.email||'').trim(),d.password);status.textContent='Cargando información compartida…';await startApp()}
  catch(error){console.error('Error al iniciar sesión:',error);button.disabled=false;button.textContent='Ingresar';status.textContent=error?.message||'No fue posible iniciar sesión. Verifica tu correo y contraseña.'}
 });
}
async function startApp(){
 state.currentEditor=authenticatedEditor();
 const [c,e,cat]=await Promise.all([loadJson('./data/cases.json'),loadJson('./data/employees.json'),loadJson('./data/catalogs.json')]);
 window.INIT_CASES=c;window.INIT_EMPLOYEES=e;state.catalogs=cat||{};
 await seed();
 const [localCases,localEmployees,localDuplicates,localEvents,localEventSettings]=await Promise.all([
  allLocal('cases'),allLocal('employees'),allLocal('duplicateReviews'),allLocal('employeeEvents'),allLocal('employeeEventSettings')
 ]);
 state.cases=localCases.map(cleanCase);state.employees=localEmployees;state.duplicateReviews=localDuplicates;state.employeeEvents=localEvents;state.employeeEventSettings=localEventSettings[0]||null;
 render();
 Promise.resolve().then(async()=>{
  cloudSyncInProgress=true;
  try{
   await detectCloudSchema();
   await migrateLocalToCloud();
   await refresh();
   startCloudRealtime();
  if(!cloudDuplicateReviewsAvailable)toast('Supabase requiere ejecutar supabase-schema.sql para compartir duplicados');
  }finally{
   cloudSyncInProgress=false;
  }
 }).catch(error=>console.error('No se pudo completar la sincronización inicial:',error));
}

async function storeCount(store){const db=await openDB();return new Promise((r,j)=>{const q=db.transaction(store).objectStore(store).count();q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)})}
async function seed(){
 const cfg=await all('config');
 const initialized=cfg.some(x=>x.key==='initialized');
 if(initialized)return;
 const [c0,e0]=await Promise.all([storeCount('cases'),storeCount('employees')]);
 if(c0===0&&e0===0){
   const db=await openDB();
   const tx=db.transaction(['cases','employees','config'],'readwrite');
   const cs=tx.objectStore('cases'),es=tx.objectStore('employees'),co=tx.objectStore('config');
   for(const x of window.INIT_CASES||[])cs.add(cleanCase(x));
   for(const x of window.INIT_EMPLOYEES||[])es.add(cleanEmployee(x));
   co.add({key:'initialized',value:true});
   await txDone(tx);
 }else{
   await add('config',{key:'initialized',value:true});
 }
}
function cleanCase(x){const y={};for(const [k,v] of Object.entries(x||{})){y[k]=DATE_FIELDS.includes(k)?parseDateValue(v):v}if(y['CENTRO DE TRABAJO'])y['CENTRO DE TRABAJO']=normalizeWorkCenter(y['CENTRO DE TRABAJO']);if(y.ESTADO)y.ESTADO=statusText(y.ESTADO);if(y.FECHA)y['DIAS ACUMULADOS DEL PROCESO']=businessDaysAfter(y.FECHA,y['FECHA DE CIERRE']||todayISO());else if(y['DIAS ACUMULADOS DEL PROCESO']!==''&&y['DIAS ACUMULADOS DEL PROCESO']!=null)y['DIAS ACUMULADOS DEL PROCESO']=Number(y['DIAS ACUMULADOS DEL PROCESO'])||0;return y}
function nextCaseId(rows=state.cases){const nums=rows.map(x=>{const m=String(x?.ITEM??'').match(/\d+$/);return m?Number(m[0]):0}).filter(Number.isFinite);return String((nums.length?Math.max(...nums):rows.length)+1)}
function cleanEmployee(x){const y={};for(const k of EMP_FIELDS)y[k]=x[k]??x[k+' ']??'';y['ESTADO DEL EMPLEADO']=norm(y['ESTADO DEL EMPLEADO'])==='INACTIVO'?'INACTIVO':'ACTIVO';for(const k of ['FECHA ANTIGÜEDAD','ULTIMA FECHA INGRESO'])y[k]=parseDateValue(y[k]);if(y.DOCUMENTO)y.DOCUMENTO=String(y.DOCUMENTO).trim();return y}
function mergeImportedEmployee(existing,incoming){
 const merged={...existing};
 for(const key of EMP_FIELDS){
  const value=incoming[key];
  if(value!==undefined&&value!==null&&String(value).trim()!=='')merged[key]=value;
 }
 return cleanEmployee(merged);
}
function loadScriptOnce(src, globalName, holder){
 if(window[globalName]) return Promise.resolve(window[globalName]);
 if(holder.promise) return holder.promise;
 holder.promise=new Promise((resolve,reject)=>{
   const tag=document.createElement('script');
   tag.src=src; tag.async=true;
   tag.onload=()=>window[globalName]?resolve(window[globalName]):reject(new Error(`No se pudo cargar ${src}`));
   tag.onerror=()=>reject(new Error(`No se pudo cargar ${src}`));
   document.head.appendChild(tag);
 });
 return holder.promise;
}
function ensureChart(){return loadScriptOnce('https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js','Chart',{get promise(){return chartLoader},set promise(v){chartLoader=v}})}
function ensureXLSX(){return loadScriptOnce('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js','XLSX',{get promise(){return xlsxLoader},set promise(v){xlsxLoader=v}})}
function ensureBootstrap(){return loadScriptOnce('./data_bootstrap_min.js','__MINEX_DATA__',{get promise(){return bootstrapLoader},set promise(v){bootstrapLoader=v}})}
async function loadJson(path){
 const key=path.split('/').pop();
 if(window.__MINEX_DATA__?.[key])return window.__MINEX_DATA__[key];
 try{
  await ensureBootstrap();
  if(window.__MINEX_DATA__?.[key])return window.__MINEX_DATA__[key];
 }catch(e){console.warn('No se pudo cargar el respaldo embebido:',e.message)}
 try{
   const url=new URL(path,document.baseURI); url.searchParams.set('v',APP_VERSION);
   const r=await fetch(url.href,{cache:'force-cache'});
   const contentType=r.headers.get('content-type')||'';
   if(r.ok&&contentType.includes('json'))return await r.json();
 }catch(e){}
 throw new Error(`No se pudo cargar ${path}. Verifica que la carpeta data esté publicada junto a index.html.`);
}
async function init(){
 try{
   if(!supabaseClient)throw new Error('No se pudo cargar el cliente de Supabase');
   const {data}=await supabaseClient.auth.getSession();
   if(!data.session){authPage();return}
   cloudSession=data.session;state.currentEditor=authenticatedEditor();await startApp();
 }catch(err){
   console.error(err);
   document.getElementById('app').innerHTML=`<div class="boot-error"><div class="card"><div class="brand-dark">MINEX</div><h1>No fue posible iniciar</h1><p>${esc(err.message)}</p><p class="muted">Verifica que index.html y la carpeta data estén publicados correctamente.</p><button class="btn primary" onclick="location.reload()">Reintentar</button></div></div>`;
 }
}
async function refresh(){
 if(cloudRefreshInFlight){cloudRefreshQueued=true;return}
 cloudRefreshInFlight=true;
 try{
  const [cases,employees,duplicates,events,eventSettings]=await Promise.all([all('cases'),all('employees'),all('duplicateReviews'),all('employeeEvents'),all('employeeEventSettings')]);
  state.cases=cases.map(cleanCase);state.employees=employees;state.duplicateReviews=duplicates;state.employeeEvents=events;state.employeeEventSettings=eventSettings[0]||null;render();
 }finally{
  cloudRefreshInFlight=false;
  if(cloudRefreshQueued){cloudRefreshQueued=false;if(state.page!=='upload')refresh().catch(error=>console.error('No se pudo completar la sincronización:',error))}
 }
}
function navItems(){return [['dashboard','▦','Dashboard'],['cases','▤','Casos'],['conflictDiscipline','⚖','Conflictos y disciplina'],['follow','◷','Seguimientos'],['employeeEvents','◉','Fueros e incapacidades'],['upload','⇧','Cargar datos'],['reports','◫','Informes'],['employees','♙','Empleados'],['export','⇩','Exportar'],['settings','⚙','Configuración']]}
function layout(content){const userLabel=cloudSession?.user?.email||state.currentEditor;const initials=userLabel.includes('@')?userLabel.slice(0,2).toUpperCase():state.currentEditor.split(' ').map(x=>x[0]).slice(0,2).join('');document.getElementById('app').innerHTML=`<div class="shell"><aside class="sidebar"><div class="brand"><span>MINEX</span><small>GESTIÓN DE RELACIONES LABORALES</small></div><div class="nav">${navItems().map(([id,ic,label])=>`<button class="${state.page===id?'active':''}" onclick="go('${id}')"><i>${ic}</i><span>${label}</span></button>`).join('')}</div><div class="side-foot"><div class="mini-brand">MINEX</div><small>GitHub Pages · MINEX</small></div></aside><main class="main"><div class="topbar"><div class="crumb">MINEX / ${pageLabel(state.page)}</div><div class="top-actions"><button class="top-search" onclick="go('cases')">⌕ <span>Buscar en la aplicación…</span><kbd>Ctrl K</kbd></button><div class="user-chip"><span class="avatar">${esc(initials)}</span><div><strong title="${esc(userLabel)}">${esc(userLabel)}</strong><small><span class="sync-dot"></span> Sincronizado · ${esc(state.currentEditor)}</small></div><button class="btn logout-btn" onclick="signOutCloud()">Cerrar sesión</button></div></div></div>${content}</main></div>`}
function pageLabel(p){return ({dashboard:'Dashboard',cases:'Casos',conflictDiscipline:'Conflictos y disciplina',follow:'Seguimientos',employeeEvents:'Fueros e incapacidades',upload:'Cargar datos',reports:'Informes',employees:'Empleados',export:'Exportar',settings:'Configuración'})[p]||p}
function header(title,sub,actions=''){return `<div class="page-head"><div><h1>${title}</h1><p>${sub}</p></div><div class="actions">${actions}</div></div>`}
async function go(p){state.page=p;state.filters={};if(p==='cases')state.casesVisible=100;if(p==='follow')state.followVisible=50;if(p==='employeeEvents')state.eventVisible=100;if(p==='employees')state.employeesVisible=100;if(p==='conflictDiscipline')state.conflictYear=String(new Date().getFullYear());render()}
const uniqueOptionsCache=new WeakMap();
function unique(field,src=state.cases){let cache=uniqueOptionsCache.get(src);if(!cache){cache=new Map();uniqueOptionsCache.set(src,cache)}if(cache.has(field))return cache.get(field);const values=[...new Set(src.map(x=>String(x[field]??'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));cache.set(field,values);return values}
function opts(vals,selected=''){return `<option value="">Todos</option>${vals.map(v=>`<option value="${esc(v)}" ${String(v)===String(selected)?'selected':''}>${esc(v)}</option>`).join('')}`}
function kpi(label,value,sub,icon,cls=''){return `<div class="metric ${cls}"><div class="metric-top"><span>${icon}</span><small>${label}</small></div><strong>${value}</strong><p>${sub||''}</p></div>`}
function calcMetrics(){return {...metricsForRows(state.cases),employees:state.employees.length}}
function dashboard(){const m=calcMetrics(),byMonth={},byArea={},byEmp={},byReq={},byResp={};state.cases.forEach(x=>{const mo=monthName(x.MES)||'Sin mes';byMonth[mo]=(byMonth[mo]||0)+1;const a=x['ÁREA']||'Sin área';byArea[a]=(byArea[a]||0)+1;const e=x.EMP||'Sin empresa';byEmp[e]=(byEmp[e]||0)+1;const r=x.REQUERIMIENTO||'Sin requerimiento';byReq[r]=(byReq[r]||0)+1;const p=x['PENDIENTE POR']||'Sin responsable';byResp[p]=(byResp[p]||0)+1});const noFollow=state.cases.filter(x=>statusText(x.ESTADO)!=='CERRADO'&&!x['FECHA DE SEGUIMIENTO']).length,dup=duplicateReport(state.cases,caseDuplicateKey).length;const recent=state.cases.slice().sort((a,b)=>String(b.FECHA).localeCompare(String(a.FECHA))).slice(0,8);layout(header('Dashboard','Visión ejecutiva de Relaciones Laborales',`<button class="btn" onclick="go('reports')">◫ Informes</button><button class="btn" onclick="go('upload')">⇧ Cargar datos</button><button class="btn primary" onclick="openCase()">＋ Nuevo caso</button>`)+`<div class="metric-grid dashboard-kpis">${kpi('Casos totales',fmt(m.total),'Base operativa','▤')}${kpi('En seguimiento',fmt(m.open),'Casos activos','◷','amber')}${kpi('Cerrados',fmt(m.closed),m.rate+'% de cierre','✓','green')}${kpi('Vencidos',fmt(m.overdue),'Requieren atención','!','red')}${kpi('Vencen hoy',fmt(m.todayN),'Seguimientos del día','◉','amber')}${kpi('Esta semana',fmt(m.weekN),'Lunes a viernes','◌','blue')}${kpi('Promedio días',fmt(m.avg),'Días acumulados','◴')}${kpi('Empleados',fmt(m.employees),'Base vigente','♙')}</div><div class="insight-strip"><div><span>Casos sin seguimiento</span><strong>${fmt(noFollow)}</strong><small>Abiertos sin fecha programada</small></div><div><span>Posibles duplicados</span><strong>${fmt(dup)}</strong><small>Revisar calidad de datos</small></div><div><span>Empresas activas</span><strong>${fmt(Object.keys(byEmp).length)}</strong><small>Con registros de casos</small></div><div><span>Áreas con gestión</span><strong>${fmt(Object.keys(byArea).length)}</strong><small>Distribución organizacional</small></div></div><div class="dash-grid"><section class="panel"><div class="panel-head"><div><h2>Evolución mensual</h2><p>Casos registrados por mes</p></div></div><div class="chart-lg"><canvas id="chartMonth"></canvas></div></section><section class="panel"><div class="panel-head"><div><h2>Estado de la gestión</h2><p>Distribución actual</p></div></div><div class="chart-lg"><canvas id="chartStatus"></canvas></div></section></div><div class="dash-grid"><section class="panel"><div class="panel-head"><div><h2>Gestión por área</h2><p>Áreas con mayor volumen</p></div><button class="link-btn" onclick="go('reports')">Ver informe →</button></div><div class="chart-md"><canvas id="chartArea"></canvas></div></section><section class="panel"><div class="panel-head"><div><h2>Requerimientos</h2><p>Distribución de solicitudes</p></div></div><div class="chart-md"><canvas id="chartReq"></canvas></div></section></div><div class="dash-grid"><section class="panel"><div class="panel-head"><div><h2>Carga por responsable</h2><p>Casos asignados o pendientes</p></div></div><div class="chart-md"><canvas id="chartResp"></canvas></div></section><section class="panel"><div class="panel-head"><div><h2>Casos por empresa</h2><p>Distribución organizacional</p></div></div><div class="chart-md"><canvas id="chartEmp"></canvas></div></section></div><section class="panel"><div class="panel-head"><div><h2>Casos recientes</h2><p>Últimos registros incorporados</p></div><button class="link-btn" onclick="go('cases')">Ver todos →</button></div>${simpleTable(recent)}</section>`);setTimeout(()=>drawDashboardCharts(byMonth,byArea,byReq,byResp,byEmp),0)}
function destroyCharts(){Object.values(state.charts).forEach(c=>c?.destroy());state.charts={}}
async function drawDashboardCharts(months,areas,req,resp,emp){try{await ensureChart()}catch(e){console.warn(e);return}destroyCharts();if(typeof Chart==='undefined')return;const colors=['#1d4ed8','#16a34a','#f59e0b','#dc2626','#7c3aed','#0f766e','#ea580c','#475569'];const mk=(id,type,labels,data,opts={})=>{const el=document.getElementById(id);if(!el)return;state.charts[id]=new Chart(el,{type,data:{labels,datasets:[{label:'Casos',data,backgroundColor:colors,borderColor:'#1d4ed8',borderWidth:2,borderRadius:6,tension:.35,fill:type==='line'}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:type==='doughnut'}},scales:type==='doughnut'?{}:{y:{beginAtZero:true,ticks:{precision:0}},x:{grid:{display:false}}},...opts}})};const mkeys=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];mk('chartMonth','line',mkeys,mkeys.map(k=>months[k]||0));const mm=calcMetrics();mk('chartStatus','doughnut',['Cerrados','En seguimiento'],[mm.closed,mm.open]);const a=Object.entries(areas).sort((x,y)=>y[1]-x[1]).slice(0,10);mk('chartArea','bar',a.map(x=>x[0]),a.map(x=>x[1]),{indexAxis:'y'});const r=Object.entries(req).sort((x,y)=>y[1]-x[1]).slice(0,8);mk('chartReq','bar',r.map(x=>x[0]),r.map(x=>x[1]),{indexAxis:'y'});const p=Object.entries(resp).sort((x,y)=>y[1]-x[1]).slice(0,10);mk('chartResp','bar',p.map(x=>x[0]),p.map(x=>x[1]),{indexAxis:'y'});const e=Object.entries(emp).sort((x,y)=>y[1]-x[1]).slice(0,8);mk('chartEmp','bar',e.map(x=>x[0]),e.map(x=>x[1]),{indexAxis:'y'})}
function simpleTable(rows){if(!rows.length)return '<div class="empty">No hay registros.</div>';return `<div class="table-wrap"><table class="table"><thead><tr><th>ID</th><th>Fecha</th><th>Requerimiento</th><th>Empresa</th><th>Área</th><th>Empleado / Empresa</th><th>Estado</th><th></th></tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(x.ITEM||x._id)}</td><td>${formatDate(x.FECHA)}</td><td>${esc(x.REQUERIMIENTO)}</td><td>${esc(x.EMP)}</td><td>${esc(x['ÁREA'])}</td><td>${esc(x['EMPLEADO / EMPRESA'])}</td><td>${badge(x.ESTADO)}</td><td><button class="icon-btn" onclick="editCase(${x._id})">✎</button></td></tr>`).join('')}</tbody></table></div>`}
function filterField(label,html){return `<div class="f-field"><label>${label}</label>${html}</div>`}
function selectFilter(key,label,values){return filterField(label,`<select onchange="setCaseFilter('${key}',this.value)">${opts(values,state.filters[key])}</select>`)}
function textFilter(key,label,placeholder='Filtrar…'){return filterField(label,`<input value="${esc(state.filters[key]||'')}" placeholder="${placeholder}" oninput="setCaseFilterText('${key}',this.value)">`)}
function dateFilter(key,label){return filterField(label,`<div class="date-pair"><label class="date-input"><span>Desde</span><input type="date" aria-label="${esc(label)} desde" value="${esc(state.filters[key+'From']||'')}" onchange="setCaseFilter('${key}From',this.value)" title="Desde"></label><label class="date-input"><span>Hasta</span><input type="date" aria-label="${esc(label)} hasta" value="${esc(state.filters[key+'To']||'')}" onchange="setCaseFilter('${key}To',this.value)" title="Hasta"></label></div>`)}
function caseFilterCount(){return Object.entries(state.filters).filter(([,value])=>String(value??'').trim()!=='').length}
function caseFilterChips(){const labels={q:'Búsqueda global',ITEM:'ID',REQUERIMIENTO:'Requerimiento',ESTADO:'Estado',OBSERVACIONES:'Observaciones',EMP:'Empresa','ÁREA':'Área','CENTRO DE TRABAJO':'Centro de trabajo',SOLICITANTE:'Solicitante',CEDULA:'Cédula','EMPLEADO / EMPRESA':'Empleado / Empresa','DETALLE DE LA SOLICITUD':'Detalle','PENDIENTE POR':'Pendiente por',RESPONSABLE:'Responsable asignado',PRIORIDAD:'Prioridad','FECHA LÍMITE LEGAL':'Fecha límite legal',dmin:'Días mín.',dmax:'Días máx.'};const chips=[];for(const [key,value] of Object.entries(state.filters)){if(!String(value??'').trim())continue;const label=labels[key]||key;chips.push(`<button class="filter-chip" onclick="setCaseFilter('${esc(key)}','')" title="Quitar filtro">${esc(label)}: <strong>${esc(value)}</strong><span aria-hidden="true">×</span></button>`)}return chips.join('')}
function casesPage(){const filtered=filteredCases(),active=caseFilterCount();layout(header('Casos','Consulta, seguimiento, edición y gestión de casos',`<button class="btn" onclick="clearCaseFilters()">↺ Limpiar filtros</button><button class="btn" onclick="exportCasesFiltered()">⇩ Exportar</button><button class="btn" onclick="exportSelectedCases()">⇩ Seleccionados</button><button class="btn danger-outline" onclick="deleteSelectedCases()">🗑 Borrar seleccionados</button>${state.duplicateReviews.length?`<button class="btn" onclick="duplicateReviewPage()">⚠ Duplicados (${state.duplicateReviews.length})</button>`:''}<button class="btn primary" onclick="openCase()">＋ Nuevo caso</button>`)+`<section class="filter-card"><div class="filter-card-head"><div class="filter-title"><span class="filter-icon">⌕</span><div><strong>Filtros de búsqueda ${active?`<em>${active} activos</em>`:''}</strong><small>Combina uno o varios criterios para encontrar exactamente la información que necesitas</small></div></div><button class="link-btn" onclick="toggleAdvancedFilters()">⌃ Ocultar filtros</button></div><div class="filter-groups"><div class="filter-group"><div class="group-title blue">▤ Información general</div>${textFilter('ITEM','Item / ID','Buscar ID…')}${selectFilter('REQUERIMIENTO','Requerimiento',unique('REQUERIMIENTO'))}${selectFilter('ESTADO','Estado',['CERRADO','EN SEGUIMIENTO'])}${textFilter('OBSERVACIONES','Observaciones','Buscar observación…')}</div><div class="filter-group"><div class="group-title green">◷ Fechas</div>${dateFilter('FECHA','Fecha de radicación')}${dateFilter('FECHA LÍMITE LEGAL','Fecha límite legal')}${dateFilter('FECHA DE SEGUIMIENTO','Fecha de seguimiento')}${dateFilter('FECHA DE CIERRE','Fecha de cierre')}</div><div class="filter-group"><div class="group-title purple">▦ Organización</div>${selectFilter('EMP','Empresa (EMP)',unique('EMP'))}${selectFilter('ÁREA','Área',unique('ÁREA'))}${selectFilter('CENTRO DE TRABAJO','Centro de trabajo',unique('CENTRO DE TRABAJO'))}${textFilter('SOLICITANTE','Solicitante','Buscar solicitante…')}</div><div class="filter-group"><div class="group-title orange">♙ Persona / caso</div>${textFilter('CEDULA','Cédula','Buscar cédula…')}${textFilter('EMPLEADO / EMPRESA','Empleado / Empresa','Buscar empleado o empresa…')}${textFilter('DETALLE DE LA SOLICITUD','Detalle de la solicitud','Buscar palabras clave…')}${textFilter('PENDIENTE POR','Pendiente por','Buscar responsable…')}${selectFilter('RESPONSABLE','Responsable asignado',unique('RESPONSABLE'))}${selectFilter('PRIORIDAD','Prioridad',['URGENTE','ALTA','NORMAL'])}<div class="f-label">Días acumulados</div><div class="date-pair"><input type="number" placeholder="Mín" value="${esc(state.filters.dmin||'')}" onchange="setCaseFilter('dmin',this.value)"><input type="number" placeholder="Máx" value="${esc(state.filters.dmax||'')}" onchange="setCaseFilter('dmax',this.value)"></div></div></div><div class="filter-foot"><div class="filter-foot-info"><span id="caseFilterCount">${fmt(filtered.length)} registros encontrados</span><small>${active?'Filtros aplicados sobre la base operativa':'Mostrando toda la base operativa'}</small></div><div class="filter-search-wrap"><span>⌕</span><input class="general-search" value="${esc(state.filters.q||'')}" placeholder="Buscar en cualquier columna…" aria-label="Buscar en cualquier columna" oninput="setCaseFilterText('q',this.value)"></div></div>${active?`<div class="active-filters"><span class="active-label">Filtros activos</span>${caseFilterChips()}</div>`:''}</section><section id="casesResults" class="results-card"><div class="results-head"><div><strong>${fmt(filtered.length)} casos encontrados</strong><small>Mostrando resultados según los filtros aplicados</small></div><div class="results-tools"><select onchange="state.sort=this.value;casesPage()"><option value="recent" ${state.sort==='recent'?'selected':''}>Fecha (más reciente)</option><option value="old" ${state.sort==='old'?'selected':''}>Fecha (más antigua)</option><option value="follow" ${state.sort==='follow'?'selected':''}>Seguimiento próximo</option><option value="priority" ${state.sort==='priority'?'selected':''}>Prioridad (urgente primero)</option><option value="days" ${state.sort==='days'?'selected':''}>Más días acumulados</option></select></div></div>${casesTable(filtered)}</section>`)}
function toggleCaseSelection(id,checked){checked?state.selectedCases.add(id):state.selectedCases.delete(id);casesPage()}
function toggleAllCases(checked){filteredCases().forEach(x=>checked?state.selectedCases.add(x._id):state.selectedCases.delete(x._id));casesPage()}
function selectedCaseRows(){return state.cases.filter(x=>state.selectedCases.has(x._id))}
function exportSelectedCases(){const rows=selectedCaseRows();if(!rows.length)return toast('Selecciona al menos un caso');exportCasesOfficial(rows,'CASOS_SELECCIONADOS_RELACIONES_LABORALES')}
async function deleteSelectedCases(){const rows=selectedCaseRows();if(!rows.length)return toast('Selecciona al menos un caso');if(!confirm(`¿Eliminar ${rows.length} caso(s) seleccionado(s)? Esta acción no se puede deshacer.`))return;await bulkDelete('cases',rows.map(x=>x._id));state.selectedCases.clear();toast(`${rows.length} caso(s) eliminado(s)`);refresh()}

function caseSearchText(x){let value=caseSearchCache.get(x);if(value===undefined){value=Object.values(x).map(norm).join(' ');caseSearchCache.set(x,value)}return value}
function filteredCases(){let rows=[...state.cases];const f=state.filters;for(const [k,v] of Object.entries(f)){if(!v||['q','dmin','dmax'].includes(k)||k.endsWith('From')||k.endsWith('To'))continue;rows=rows.filter(x=>norm(x[k]).includes(norm(v)))}if(f.q){const q=norm(f.q);rows=rows.filter(x=>caseSearchText(x).includes(q))}if(f.dmin)rows=rows.filter(x=>(Number(x['DIAS ACUMULADOS DEL PROCESO'])||0)>=Number(f.dmin));if(f.dmax)rows=rows.filter(x=>(Number(x['DIAS ACUMULADOS DEL PROCESO'])||0)<=Number(f.dmax));for(const key of ['FECHA','FECHA LÍMITE LEGAL','FECHA DE SEGUIMIENTO','FECHA DE CIERRE']){if(f[key+'From'])rows=rows.filter(x=>parseDateValue(x[key])>=f[key+'From']);if(f[key+'To'])rows=rows.filter(x=>parseDateValue(x[key])<=f[key+'To'])}if(state.sort==='old')rows.sort((a,b)=>String(a.FECHA).localeCompare(String(b.FECHA)));else if(state.sort==='follow')rows.sort((a,b)=>String(a['FECHA DE SEGUIMIENTO']).localeCompare(String(b['FECHA DE SEGUIMIENTO'])));else if(state.sort==='days')rows.sort((a,b)=>(Number(b['DIAS ACUMULADOS DEL PROCESO'])||0)-(Number(a['DIAS ACUMULADOS DEL PROCESO'])||0));else if(state.sort==='priority'){const rank=v=>({URGENTE:3,ALTA:2,NORMAL:1}[norm(v)]||0);rows.sort((a,b)=>rank(b.PRIORIDAD)-rank(a.PRIORIDAD)||String(a['FECHA DE SEGUIMIENTO']||'9999-12-31').localeCompare(String(b['FECHA DE SEGUIMIENTO']||'9999-12-31')))}else rows.sort((a,b)=>String(b.FECHA).localeCompare(String(a.FECHA)));return rows}
function casesTable(rows){if(!rows.length)return '<div class="empty">No hay casos con los filtros seleccionados.</div>';const visible=Math.min(rows.length,state.casesVisible);return `<div class="table-wrap"><table class="table wide-table cases-main-table"><thead><tr><th class="select-col"><input type="checkbox" title="Seleccionar todos" onchange="toggleAllCases(this.checked)"></th><th>ID</th><th>Fecha</th><th><strong>Fecha límite legal</strong></th><th>Prioridad</th><th>Responsable</th><th>Requerimiento</th><th>EMP</th><th>Área</th><th class="detail-head">Detalle de la solicitud</th><th>Empleado / Empresa</th><th>Seguimiento</th><th>Días</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>${rows.slice(0,visible).map(x=>`<tr><td class="select-col"><input type="checkbox" ${state.selectedCases.has(x._id)?'checked':''} onchange="toggleCaseSelection(${x._id},this.checked)"></td><td><strong>${esc(x.ITEM||x._id)}</strong></td><td>${formatDate(x.FECHA)}</td><td><strong>${formatDate(x['FECHA LÍMITE LEGAL'])||'—'}</strong></td><td>${priorityBadge(x.PRIORIDAD)}</td><td>${esc(x.RESPONSABLE||'Sin asignar')}</td><td>${esc(x.REQUERIMIENTO)}</td><td>${esc(x.EMP)}</td><td>${esc(x['ÁREA'])}</td><td class="detail-cell" title="${esc(x['DETALLE DE LA SOLICITUD']||'')}">${esc(x['DETALLE DE LA SOLICITUD']||'—')}</td><td>${esc(x['EMPLEADO / EMPRESA'])}</td><td>${formatDate(x['FECHA DE SEGUIMIENTO'])||'—'}</td><td>${fmt(x['DIAS ACUMULADOS DEL PROCESO'])}</td><td>${badge(x.ESTADO)}</td><td><div class="row-actions"><button class="icon-btn" title="Ver / editar" onclick="editCase(${x._id})">✎</button><button class="icon-btn danger-icon" title="Eliminar" onclick="deleteCase(${x._id})">⌫</button></div></td></tr>`).join('')}</tbody></table></div><div class="case-pagination"><small>Mostrando ${fmt(visible)} de ${fmt(rows.length)} casos</small>${visible<rows.length?`<button class="btn" onclick="showMoreCases()">Mostrar 100 más</button>`:''}</div>`}
function priorityBadge(value){const p=norm(value);if(!p)return '<span class="badge gray">Sin priorizar</span>';const color=p==='URGENTE'?'red':p==='ALTA'?'amber':'blue';return `<span class="badge ${color}">${esc(p)}</span>`}
function showMoreCases(){state.casesVisible+=100;updateCasesResults()}
function setCaseFilter(k,v){state.filters[k]=v;state.casesVisible=100;casesPage()}
let caseSearchTimer=null;
function setCaseFilterText(k,v){state.filters[k]=v;state.casesVisible=100;clearTimeout(caseSearchTimer);caseSearchTimer=setTimeout(updateCasesResults,120)}
function updateCasesResults(){
  const rows=filteredCases();
  const count=document.getElementById('caseFilterCount');
  if(count) count.textContent=`${fmt(rows.length)} registros encontrados`;
  const box=document.getElementById('casesResults');
  if(!box)return;
  box.innerHTML=`<div class="results-head"><div><strong>${fmt(rows.length)} casos encontrados</strong><small>Mostrando resultados según los filtros aplicados</small></div><div class="results-tools"><select onchange="state.sort=this.value;casesPage()"><option value="recent" ${state.sort==='recent'?'selected':''}>Fecha (más reciente)</option><option value="old" ${state.sort==='old'?'selected':''}>Fecha (más antigua)</option><option value="follow" ${state.sort==='follow'?'selected':''}>Seguimiento próximo</option><option value="priority" ${state.sort==='priority'?'selected':''}>Prioridad (urgente primero)</option><option value="days" ${state.sort==='days'?'selected':''}>Más días acumulados</option></select></div></div>${casesTable(rows)}`;
}
function clearCaseFilters(){state.filters={};state.casesVisible=100;casesPage()}
function toggleAdvancedFilters(){const g=document.querySelector('.filter-groups');if(g){g.classList.toggle('collapsed');document.querySelector('.filter-card .link-btn').textContent=g.classList.contains('collapsed')?'⌄ Mostrar filtros':'⌃ Ocultar filtros'}}
function openCase(existing=null){const x=existing||{};document.body.insertAdjacentHTML('beforeend',`<div class="modal-back" id="caseModal" style="position:fixed!important;inset:0!important;z-index:10000!important;display:block!important;padding:0!important;margin:0!important;background:rgba(8,20,36,.58)!important;overflow:hidden!important;"><div class="modal xwide" style="position:fixed!important;top:40px!important;right:40px!important;bottom:40px!important;left:40px!important;width:auto!important;min-width:0!important;max-width:none!important;height:auto!important;max-height:none!important;margin:0!important;padding:20px!important;box-sizing:border-box!important;overflow-y:auto!important;overflow-x:hidden!important;border-radius:16px!important;"><div class="modal-head"><div><h2>${existing?'Editar caso':'Nuevo caso'}</h2><p>${existing?'Actualiza información, fechas, observaciones y seguimiento.':'Registra una nueva gestión de Relaciones Laborales.'}</p></div><button class="icon-btn" onclick="closeModal('caseModal')">×</button></div><form id="caseForm">${caseForm(x)}<div class="modal-actions" style="position:static!important;display:flex!important;justify-content:flex-end;align-items:center;gap:10px;width:100%;box-sizing:border-box;clear:both;float:none;transform:none;margin:18px 0 0;padding:14px 0 0;border-top:1px solid #e8edf3;background:#fff;"><button type="button" class="btn" onclick="closeModal('caseModal')">Cancelar</button><button class="btn primary">${existing?'Guardar cambios':'Crear caso'}</button></div></form></div></div>`);bindCaseForm(existing?existing._id:null, existing?existing._reviewId:null)}
function editCase(id){const x=state.cases.find(y=>y._id===id);if(x)openCase(x)}
function fieldInput(name,label,value='',type='text',attrs=''){
  const id='f_'+String(name).replace(/[^A-Za-z0-9_]/g,'_');
  return `<div class="field"><label for="${esc(id)}">${esc(label)}</label><input id="${esc(id)}" type="${esc(type)}" name="${esc(name)}" value="${esc(value)}" ${attrs||''}></div>`;
}
function fieldTextarea(name,label,value=''){
  const id='t_'+String(name).replace(/[^A-Za-z0-9_]/g,'_');
  return `<div class="field"><label for="${esc(id)}">${esc(label)}</label><textarea id="${esc(id)}" name="${esc(name)}">${esc(value)}</textarea></div>`;
}
function fieldSelect(name,label,options=[],value=''){
  const id='s_'+String(name).replace(/[^A-Za-z0-9_]/g,'_');
  const opts=Array.from(new Set((options||[]).map(v=>String(v??'').trim()).filter(Boolean)));
  if(value!==undefined && value!==null && String(value).trim() && !opts.includes(String(value).trim())) opts.unshift(String(value).trim());
  return `<div class="field"><label for="${esc(id)}">${esc(label)}</label><select id="${esc(id)}" name="${esc(name)}"><option value="">Seleccionar...</option>${opts.map(v=>`<option value="${esc(v)}" ${String(v)===String(value??'')?'selected':''}>${esc(v)}</option>`).join('')}</select></div>`;
}
function workCenterInput(value=''){const id='workCenterOptions';return `<div class="field"><label for="f_CENTRO_DE_TRABAJO">Centro de trabajo</label><input id="f_CENTRO_DE_TRABAJO" type="text" name="CENTRO DE TRABAJO" list="${id}" value="${esc(normalizeWorkCenter(value))}" placeholder="Selecciona o escribe uno nuevo" autocomplete="off"><datalist id="${id}">${unique('CENTRO DE TRABAJO').map(center=>`<option value="${esc(center)}"></option>`).join('')}</datalist></div>`}
function caseAssigneeOptions(){return [...new Set([...Object.values(USER_DISPLAY_NAMES),state.currentEditor,...state.cases.map(x=>x.RESPONSABLE)].map(v=>String(v||'').trim()).filter(Boolean))]}
function disciplineFaultOptions(){
 const values=state.cases
  .filter(row=>norm(row.REQUERIMIENTO)==='GESTION DE CONFLICTOS Y DISCIPLINA'&&norm(row.TIPO_GESTION_CONFLICTO)==='PROCESO DISCIPLINARIO')
  .map(row=>String(row.DISCIPLINA_TIPO_FALTA||'').trim())
  .filter(Boolean);
 return [...new Map(values.map(value=>[norm(value),value])).values()].sort((a,b)=>a.localeCompare(b,'es',{sensitivity:'base'}));
}
function caseForm(x){
 const isEdit=!!x._id;
 const hist=Array.isArray(x.SEGUIMIENTOS_HISTORIAL)?x.SEGUIMIENTOS_HISTORIAL:[];
 const last=hist[hist.length-1];
 const lastText=x['ÚTLIMO SEGUIMIENTO']||'';
 const isConflict=norm(x.REQUERIMIENTO)==='GESTION DE CONFLICTOS Y DISCIPLINA';
 const isDisciplinary=isConflict&&norm(x.TIPO_GESTION_CONFLICTO)==='PROCESO DISCIPLINARIO';
 const isOther=isConflict&&norm(x.TIPO_GESTION_CONFLICTO)==='OTRA';
 // Respaldo de lectura para procesos antiguos: conserva los campos originales.
 const disciplineMotive=x.DISCIPLINA_MOTIVO_CITACION||x['DETALLE DE LA SOLICITUD']||'';
 const disciplineDevelopment=x.DISCIPLINA_DESARROLLO||x['DESARROLLO DEL CASO']||'';
 return `<div class="formgrid corporate-form case-form-layout">
 <div class="form-section"><div class="form-section-title">Información general</div>${fieldInput('ITEM','ID (automático)',x.ITEM||nextCaseId(),'text','readonly tabindex="-1" title="Asignado automáticamente"')}${fieldInput('FECHA','Fecha',parseDateValue(x.FECHA),'date')}<div class="field legal-deadline-field"><label for="f_FECHA_LIMITE_LEGAL"><strong>Fecha límite legal</strong></label><input id="f_FECHA_LIMITE_LEGAL" type="date" name="FECHA LÍMITE LEGAL" value="${esc(parseDateValue(x['FECHA LÍMITE LEGAL']))}"></div>${fieldInput('MES','Mes',x.MES,'text')}${fieldSelect('REQUERIMIENTO','Requerimiento',state.catalogs.REQUERIMIENTO||unique('REQUERIMIENTO'),x.REQUERIMIENTO)}${fieldSelect('EMP','Empresa',state.catalogs.EMP||unique('EMP'),x.EMP)}${fieldSelect('ÁREA','Área',state.catalogs['ÁREA']||unique('ÁREA'),x['ÁREA'])}</div>
 <div class="form-section"><div class="form-section-title">Persona / organización</div>${fieldInput('CEDULA','Cédula',x.CEDULA,'text','onchange="autofillEmployee(this.value)"')}${fieldInput('EMPLEADO / EMPRESA','Empleado / Empresa',x['EMPLEADO / EMPRESA'],'text','id="caseEmployee"')}${workCenterInput(x['CENTRO DE TRABAJO'])}${fieldInput('SOLICITANTE','Solicitante',x.SOLICITANTE,'text')}${fieldSelect('RESPONSABLE','Responsable asignado',caseAssigneeOptions(),x.RESPONSABLE)}${fieldSelect('PRIORIDAD','Prioridad',['URGENTE','ALTA','NORMAL'],x.PRIORIDAD||(!isEdit?'NORMAL':''))}${fieldInput('PENDIENTE POR','Pendiente por',x['PENDIENTE POR'],'text')}</div>
 <div class="form-section full" id="conflictDisciplineFields" ${isConflict?'':'hidden'} style="display:${isConflict?'':'none'}">
 <div class="form-section-title">Gestión de conflictos y disciplina</div><div class="formgrid">
  <div class="field"><label>Tipo de gestión</label><select name="TIPO_GESTION_CONFLICTO"><option value="">Seleccionar...</option><option value="Proceso disciplinario" ${isDisciplinary?'selected':''}>Proceso disciplinario</option><option value="Otra" ${isOther?'selected':''}>Otra</option></select></div>
  <div class="field full" id="disciplinaryDetailFields" ${isDisciplinary?'':'hidden'} style="display:${isDisciplinary?'':'none'}"><div class="disciplinary-grid">
   <div class="field"><label>Fecha de consignación / recepción del caso</label><input type="date" name="DISCIPLINA_FECHA_CONSIGNACION" value="${esc(parseDateValue(x.DISCIPLINA_FECHA_CONSIGNACION))}" title="Fecha desde la que se cuentan los 30 días hábiles."></div>
   <div class="field"><label>Fecha de decisión</label><input type="date" name="DISCIPLINA_FECHA_DECISION" value="${esc(parseDateValue(x.DISCIPLINA_FECHA_DECISION))}"></div>
   <div class="field discipline-wide"><label>Tipo de falta</label><input type="text" name="DISCIPLINA_TIPO_FALTA" list="disciplineFaultOptions" value="${esc(x.DISCIPLINA_TIPO_FALTA||'')}" placeholder="Selecciona una opción o escribe un tipo nuevo..." autocomplete="off"><datalist id="disciplineFaultOptions">${disciplineFaultOptions().map(value=>`<option value="${esc(value)}"></option>`).join('')}</datalist><small>Los tipos nuevos quedan disponibles como sugerencias para próximos procesos una vez guardado el caso.</small></div>
   <div class="field"><label>Motivo de citación · hechos y conducta objeto de revisión</label><textarea name="DISCIPLINA_MOTIVO_CITACION" placeholder="Describe los hechos, fechas, deberes presuntamente incumplidos y motivo por el que se cita al trabajador.">${esc(disciplineMotive)}</textarea></div>
   <div class="field"><label>Desarrollo del proceso · actuaciones, descargos y pruebas</label><textarea name="DISCIPLINA_DESARROLLO" placeholder="Registra la citación, realización de descargos, versión del trabajador, pruebas recaudadas y demás actuaciones.">${esc(disciplineDevelopment)}</textarea></div>
   <div class="field"><label>Decisión</label><select name="DISCIPLINA_DECISION"><option value="">Pendiente de decisión</option>${DISCIPLINE_DECISIONS.map(v=>`<option value="${esc(v)}" ${x.DISCIPLINA_DECISION===v?'selected':''}>${esc(v)}</option>`).join('')}</select></div>
   <div class="field discipline-wide"><label>Fundamento de la decisión · por qué se adoptó</label><textarea name="DISCIPLINA_FUNDAMENTO_DECISION" placeholder="Explica los hechos acreditados, pruebas valoradas, argumentos considerados y normas internas aplicadas.">${esc(x.DISCIPLINA_FUNDAMENTO_DECISION||'')}</textarea></div>
  </div></div>
  <div class="field full" id="conflictOtherFields" ${isOther?'':'hidden'} style="display:${isOther?'':'none'}"><label>Descripción de la otra gestión</label><textarea name="CONFLICTO_OTRA_DESCRIPCION" placeholder="Describe brevemente el asunto que no corresponde a un proceso disciplinario.">${esc(x.CONFLICTO_OTRA_DESCRIPCION||'')}</textarea></div>
 </div></div>
 <div class="form-section full" id="generalFollowFields" ${isDisciplinary?'hidden':''} style="display:${isDisciplinary?'none':''}"><div class="form-section-title">Gestión y seguimiento</div>${fieldTextarea('DETALLE DE LA SOLICITUD','Detalle de la solicitud',x['DETALLE DE LA SOLICITUD'])}${fieldTextarea('DESARROLLO DEL CASO','Desarrollo del caso',x['DESARROLLO DEL CASO'])}
 <div class="follow-editor-card">
   <div class="follow-current"><div class="follow-current-head"><span>Último seguimiento</span><small>${last?`${esc(last.editor||'')} · ${formatDate(last.fecha)}`:'Sin seguimiento registrado'}</small></div><div class="follow-current-text">${lastText?esc(lastText):'Aún no hay un seguimiento registrado.'}</div></div>
   <div class="follow-new">
     <div class="follow-new-head"><div><strong>${isEdit?'Registrar / editar seguimiento':'Registrar seguimiento'}</strong><small>Registrado automáticamente por ${esc(state.currentEditor)}. El sistema conserva el histórico.</small></div></div>
     <div class="follow-new-grid"><div class="field"><label>Nuevo comentario</label><textarea name="NUEVO_COMENTARIO" placeholder="Escribe el avance o comentario de esta gestión…"></textarea></div></div>
   </div>
 </div>
 <div class="threecol">${fieldTextarea('OBSERVACIONES','Observaciones',x.OBSERVACIONES)}${fieldTextarea('PRÓXIMO PASO','Próximo paso',x['PRÓXIMO PASO'])}${fieldInput('FECHA DE SEGUIMIENTO','Fecha de seguimiento',parseDateValue(x['FECHA DE SEGUIMIENTO']),'date')}</div>
 <div class="fourcol derived-case-fields"><div class="field"><label>Fecha de cierre</label><input type="date" name="FECHA DE CIERRE" value="${esc(parseDateValue(x['FECHA DE CIERRE']))}" onchange="updateCaseDerivedFields(this.form)" oninput="updateCaseDerivedFields(this.form)"></div><div class="field readonly-field"><label>Mes cierre <small>automático</small></label><input type="text" name="MES CIERRE" value="${esc(x['MES CIERRE']||'')}" readonly tabindex="-1"></div><div class="field readonly-field"><label>Días acumulados <small>automático</small></label><input type="number" name="DIAS ACUMULADOS DEL PROCESO" value="${esc(x['DIAS ACUMULADOS DEL PROCESO']||0)}" readonly tabindex="-1"></div><div class="field readonly-field"><label>Estado <small>automático</small></label><input type="text" name="ESTADO" value="${esc(statusText(x.ESTADO))}" readonly tabindex="-1"></div></div>
 <div class="fourcol">${fieldInput('VISIBLE_DASH','Visible dashboard',statusText(x.VISIBLE_DASH),'text')}${fieldInput('MATERNIDAD_DASH','Maternidad dashboard',statusText(x.MATERNIDAD_DASH),'text')}</div>
 </div>
 <div class="form-section full" id="disciplineFollowFields" ${isDisciplinary?'':'hidden'} style="display:${isDisciplinary?'':'none'}"><div class="form-section-title">Control y seguimiento del proceso disciplinario</div>
 <div class="follow-editor-card">
   <div class="follow-current"><div class="follow-current-head"><span>Último seguimiento</span><small>${last?`${esc(last.editor||'')} · ${formatDate(last.fecha)}`:'Sin seguimiento registrado'}</small></div><div class="follow-current-text">${lastText?esc(lastText):'Aún no hay un seguimiento registrado.'}</div></div>
   <div class="follow-new">
     <div class="follow-new-head"><div><strong>${isEdit?'Registrar seguimiento del proceso':'Registrar seguimiento del proceso'}</strong><small>El sistema conserva el historial de actuaciones y comentarios.</small></div></div>
     <div class="follow-new-grid"><div class="field"><label>Nuevo seguimiento / actuación</label><textarea name="NUEVO_COMENTARIO" placeholder="Registra una actuación, gestión pendiente, comunicación o avance del proceso disciplinario…"></textarea></div></div>
   </div>
 </div>
 <div class="threecol discipline-control-dates"><div class="field"><label>Fecha de seguimiento</label><input type="date" name="FECHA DE SEGUIMIENTO" value="${esc(parseDateValue(x['FECHA DE SEGUIMIENTO']))}"></div><div class="field"><label>Fecha de cierre</label><input type="date" name="FECHA DE CIERRE" value="${esc(parseDateValue(x['FECHA DE CIERRE']))}" onchange="updateCaseDerivedFields(this.form)" oninput="updateCaseDerivedFields(this.form)"></div><div class="field readonly-field"><label>Estado <small>automático</small></label><input type="text" name="ESTADO" value="${esc(statusText(x.ESTADO))}" readonly tabindex="-1"></div></div>
 <div class="threecol derived-case-fields"><div class="field readonly-field"><label>Mes de cierre <small>automático</small></label><input type="text" name="MES CIERRE" value="${esc(x['MES CIERRE']||'')}" readonly tabindex="-1"></div><div class="field readonly-field"><label>Días acumulados <small>automático</small></label><input type="number" name="DIAS ACUMULADOS DEL PROCESO" value="${esc(x['DIAS ACUMULADOS DEL PROCESO']||0)}" readonly tabindex="-1"></div></div>
 </div></div>`
}
function autoMonthAbbr(iso){const x=parseDateValue(iso);if(!x)return '';const m=String(x).slice(5,7);return ({'01':'ene','02':'feb','03':'mar','04':'abr','05':'may','06':'jun','07':'jul','08':'ago','09':'sep','10':'oct','11':'nov','12':'dic'})[m]||''}
function easterSunday(year){const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),month=Math.floor((h+l-7*m+114)/31),day=(h+l-7*m+114)%31+1;return new Date(Date.UTC(year,month-1,day))}
const colombianHolidaysByYear=new Map();
function colombianHolidaySet(year){if(colombianHolidaysByYear.has(year))return colombianHolidaysByYear.get(year);const holidays=new Set(),add=(month,day,moveToMonday=false)=>{const date=new Date(Date.UTC(year,month-1,day));if(moveToMonday&&date.getUTCDay()!==1)date.setUTCDate(date.getUTCDate()+(8-date.getUTCDay())%7);holidays.add(`${year}-${pad(date.getUTCMonth()+1)}-${pad(date.getUTCDate())}`)};[[1,1],[5,1],[7,20],[8,7],[12,8],[12,25]].forEach(([m,d])=>add(m,d));[[1,6],[3,19],[6,29],[8,15],[10,12],[11,1],[11,11]].forEach(([m,d])=>add(m,d,true));const easter=easterSunday(year);for(const offset of [-3,-2,43,64,71]){const date=new Date(easter);date.setUTCDate(date.getUTCDate()+offset);holidays.add(`${year}-${pad(date.getUTCMonth()+1)}-${pad(date.getUTCDate())}`)}colombianHolidaysByYear.set(year,holidays);return holidays}
const businessDaysCache=new Map();
function businessDaysAfter(start,end){const a=parseDateValue(start),b=parseDateValue(end);if(!a||!b||b<=a)return 0;const key=`${a}|${b}`;if(businessDaysCache.has(key))return businessDaysCache.get(key);const first=new Date(a+'T12:00:00Z'),last=new Date(b+'T12:00:00Z');first.setUTCDate(first.getUTCDate()+1);let count=0;for(const d=first;d<=last;d.setUTCDate(d.getUTCDate()+1)){const iso=`${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`,weekday=d.getUTCDay();if(weekday!==0&&weekday!==6&&!colombianHolidaySet(d.getUTCFullYear()).has(iso))count++}if(businessDaysCache.size>20000)businessDaysCache.clear();businessDaysCache.set(key,count);return count}
function inclusiveDays(start,end){return businessDaysAfter(start,parseDateValue(end)||todayISO())}
function addColombianBusinessDays(start,days){const base=parseDateValue(start);if(!base)return '';const date=new Date(base+'T12:00:00Z');let added=0;while(added<days){date.setUTCDate(date.getUTCDate()+1);const iso=`${date.getUTCFullYear()}-${pad(date.getUTCMonth()+1)}-${pad(date.getUTCDate())}`,weekday=date.getUTCDay();if(weekday!==0&&weekday!==6&&!colombianHolidaySet(date.getUTCFullYear()).has(iso))added++}return `${date.getUTCFullYear()}-${pad(date.getUTCMonth()+1)}-${pad(date.getUTCDate())}`}
function disciplineDeadlineInfo(row,asOf=todayISO()){const start=parseDateValue(row.DISCIPLINA_FECHA_CONSIGNACION)||parseDateValue(row.FECHA);if(!start)return null;const completion=parseDateValue(row['FECHA DE CIERRE'])||parseDateValue(row.DISCIPLINA_FECHA_DECISION),active=!completion&&!row.DISCIPLINA_DECISION,end=completion||asOf,elapsed=businessDaysAfter(start,end),remaining=30-elapsed,due=addColombianBusinessDays(start,30),status=!active?'COMPLETADO':remaining<0?'VENCIDO':remaining===0?'VENCE HOY':remaining<=5?'POR VENCER':'EN PLAZO';return {start,due,completion,active,elapsed,remaining,status}}
function updateCaseDerivedFields(form){if(!form)return;const close=form.querySelector('[name="FECHA DE CIERRE"]')?.value||'';const start=form.querySelector('[name="FECHA"]')?.value||'';const monthValue=close?autoMonthAbbr(close):'',daysValue=inclusiveDays(start,close),statusValue=close?'CERRADO':'EN SEGUIMIENTO';form.querySelectorAll('[name="MES CIERRE"]').forEach(el=>el.value=monthValue);form.querySelectorAll('[name="DIAS ACUMULADOS DEL PROCESO"]').forEach(el=>el.value=daysValue);form.querySelectorAll('[name="ESTADO"]').forEach(el=>el.value=statusValue);}
function bindCaseForm(existingId, reviewId=null){
 const form=document.getElementById('caseForm');
 const requirement=form.querySelector('[name="REQUERIMIENTO"]');
 const toggleConflictFields=()=>{const active=norm(requirement?.value)==='GESTION DE CONFLICTOS Y DISCIPLINA',section=form.querySelector('#conflictDisciplineFields'),type=norm(form.querySelector('[name="TIPO_GESTION_CONFLICTO"]')?.value||''),disciplinary=active&&type==='PROCESO DISCIPLINARIO',otherType=active&&type==='OTRA',detail=form.querySelector('#disciplinaryDetailFields'),other=form.querySelector('#conflictOtherFields'),generalFollow=form.querySelector('#generalFollowFields'),disciplineFollow=form.querySelector('#disciplineFollowFields');const show=(el,visible)=>{if(!el)return;el.hidden=!visible;el.style.setProperty('display',visible?'':'none','important');el.setAttribute('aria-hidden',visible?'false':'true');el.querySelectorAll('input,select,textarea,button').forEach(control=>{control.disabled=!visible})};show(section,active);show(detail,disciplinary);show(other,otherType);show(generalFollow,!disciplinary);show(disciplineFollow,disciplinary)};
 requirement?.addEventListener('change',toggleConflictFields);form.querySelector('[name="TIPO_GESTION_CONFLICTO"]')?.addEventListener('change',toggleConflictFields);toggleConflictFields();
 updateCaseDerivedFields(form);
 form.onsubmit=async e=>{
  e.preventDefault();
  const d=Object.fromEntries(new FormData(form).entries());
  const comment=(d.NUEVO_COMENTARIO||'').trim();
  const editor=state.currentEditor;
  delete d.NUEVO_COMENTARIO;
  for(const k of ['FECHA','DISCIPLINA_FECHA_CONSIGNACION','FECHA LÍMITE LEGAL','FECHA DE SEGUIMIENTO','FECHA DE CIERRE']) d[k]=parseDateValue(d[k]);
  d['CENTRO DE TRABAJO']=normalizeWorkCenter(d['CENTRO DE TRABAJO']);
  const isConflictCase=norm(d.REQUERIMIENTO)==='GESTION DE CONFLICTOS Y DISCIPLINA';
  if(!isConflictCase){for(const key of ['TIPO_GESTION_CONFLICTO','DISCIPLINA_FECHA_CONSIGNACION','DISCIPLINA_FECHA_DECISION','DISCIPLINA_MOTIVO_CITACION','DISCIPLINA_DESARROLLO','DISCIPLINA_DECISION','DISCIPLINA_FUNDAMENTO_DECISION','CONFLICTO_OTRA_DESCRIPCION','DISCIPLINA_TIPO_FALTA'])delete d[key]}else{d.DISCIPLINA_FECHA_DECISION=parseDateValue(d.DISCIPLINA_FECHA_DECISION);if(d.TIPO_GESTION_CONFLICTO!=='Proceso disciplinario'){d.DISCIPLINA_FECHA_CONSIGNACION='';d.DISCIPLINA_FECHA_DECISION='';for(const key of ['DISCIPLINA_MOTIVO_CITACION','DISCIPLINA_DESARROLLO','DISCIPLINA_DECISION','DISCIPLINA_FUNDAMENTO_DECISION','DISCIPLINA_TIPO_FALTA'])d[key]=''}if(d.TIPO_GESTION_CONFLICTO!=='Otra')d.CONFLICTO_OTRA_DESCRIPCION=''}
  d.ESTADO=d['FECHA DE CIERRE']?'CERRADO':'EN SEGUIMIENTO';
  d['MES CIERRE']=d['FECHA DE CIERRE']?autoMonthAbbr(d['FECHA DE CIERRE']):'';
  d['DIAS ACUMULADOS DEL PROCESO']=inclusiveDays(d.FECHA,d['FECHA DE CIERRE']);
  const old=existingId?state.cases.find(x=>x._id===existingId):null;
  if(comment){
    if(!editor){toast('Selecciona quién registra el seguimiento');return}
    const history=Array.isArray(old?.SEGUIMIENTOS_HISTORIAL)?old.SEGUIMIENTOS_HISTORIAL.map(v=>({...v})):[];
    const today=todayISO();
    let last=history[history.length-1];
    if(!last && old && old['ÚTLIMO SEGUIMIENTO']){
      last={fecha:parseDateValue(old['FECHA DE SEGUIMIENTO'])||parseDateValue(old.FECHA)||today,editor:'Registro anterior',comentario:old['ÚTLIMO SEGUIMIENTO']};
      history.push(last);
    }
    if(last){
      const archive=`${formatDate(last.fecha)} — ${last.editor||'Registro anterior'}: ${last.comentario||''}`;
      const isDisciplinary=norm(d.REQUERIMIENTO)==='GESTION DE CONFLICTOS Y DISCIPLINA'&&d.TIPO_GESTION_CONFLICTO==='Proceso disciplinario';
      const developmentField=isDisciplinary?'DISCIPLINA_DESARROLLO':'DESARROLLO DEL CASO';
      const currentDev=String(d[developmentField]||'').trim();
      const lines=currentDev?currentDev.split(/\n/).map(v=>v.trim()).filter(Boolean):[];
      if(!lines.some(v=>norm(v)===norm(archive))) lines.push(archive);
      d[developmentField]=lines.join('\n');
      history.push({fecha:today,editor,comentario:comment});
    }else{
      history.push({fecha:today,editor,comentario:comment});
    }
    d.SEGUIMIENTOS_HISTORIAL=history;
    d['ÚTLIMO SEGUIMIENTO']=`[${editor} · ${formatDate(today)}] ${comment}`;
    d['EDITOR ÚLTIMO SEGUIMIENTO']=editor;
  }else if(old){
    d.SEGUIMIENTOS_HISTORIAL=old.SEGUIMIENTOS_HISTORIAL||[];
    d['EDITOR ÚLTIMO SEGUIMIENTO']=old['EDITOR ÚLTIMO SEGUIMIENTO']||'';
  }
  d['DIAS ACUMULADOS DEL PROCESO']=inclusiveDays(d.FECHA,d['FECHA DE CIERRE']);
  d['ESTADO']=d['FECHA DE CIERRE']?'CERRADO':'EN SEGUIMIENTO';
  d['MES CIERRE']=d['FECHA DE CIERRE']?autoMonthAbbr(d['FECHA DE CIERRE']):'';
  if(!d.FECHA)d.FECHA=todayISO();
  if(!existingId)d.ITEM=nextCaseId(state.cases);
  if(existingId){await put('cases',{...old,...d});toast('Caso actualizado correctamente')}
  else if(reviewId){delete d._reviewId;await add('cases',d);await del('duplicateReviews',reviewId);toast('Duplicado revisado e incorporado a la base maestra')}
  else{const dup=state.cases.find(x=>caseDuplicateKey(x)===caseDuplicateKey(d));if(dup&&!confirm(`Posible duplicado detectado (ID ${dup.ITEM||dup._id}). ¿Deseas crear de todas formas?`))return;await add('cases',d);toast('Caso creado correctamente')}
  closeModal('caseModal');await refresh()
 }
}
function renderFollowHistory(x){const h=Array.isArray(x.SEGUIMIENTOS_HISTORIAL)?x.SEGUIMIENTOS_HISTORIAL:[];if(!h.length)return '<div class="history-empty">Sin historial de seguimientos registrados.</div>';return `<div class="history-box"><strong>Historial de seguimientos</strong>${h.slice().reverse().map(item=>`<div class="history-item"><div><strong>${esc(item.editor||'Sin editor')}</strong><small>${formatDate(item.fecha)}</small></div><p>${esc(item.comentario||'')}</p></div>`).join('')}</div>`}
function caseDuplicateKey(x){return [parseDateValue(x.FECHA),norm(x.EMP),norm(x.REQUERIMIENTO),norm(x.CEDULA||x['EMPLEADO / EMPRESA']),norm(x['DETALLE DE LA SOLICITUD'])].join('|')}
function caseImportKey(x){const rawItem=String(x.ITEM??'').trim(),item=/^\d+$/.test(rawItem)?String(Number(rawItem)):norm(rawItem);return item?`ITEM|${item}`:`DATA|${caseDuplicateKey(x)}`}
function mergeImportedCase(existing,incoming){
 const merged={...existing};
 for(const [key,value] of Object.entries(incoming)){
  if(key==='_id'||key==='_importStatus')continue;
  if(value!==undefined&&value!==null&&String(value).trim()!=='')merged[key]=value;
 }
 if(incoming.ESTADO)merged.ESTADO=statusText(incoming.ESTADO);
 for(const key of DATE_FIELDS)if(Object.prototype.hasOwnProperty.call(incoming,key)&&incoming[key])merged[key]=parseDateValue(incoming[key]);
 if(Array.isArray(existing.SEGUIMIENTOS_HISTORIAL))merged.SEGUIMIENTOS_HISTORIAL=existing.SEGUIMIENTOS_HISTORIAL.map(item=>({...item}));
 const previousComment=String(existing['ÚTLIMO SEGUIMIENTO']||'').trim();
 const importedComment=String(incoming['ÚTLIMO SEGUIMIENTO']||'').trim();
 if(importedComment&&importedComment!==previousComment){
  const history=Array.isArray(merged.SEGUIMIENTOS_HISTORIAL)?merged.SEGUIMIENTOS_HISTORIAL:[];
  const last=history[history.length-1];
  if(previousComment&&(!last||norm(last.comentario)!==norm(previousComment)))history.push({fecha:parseDateValue(existing['FECHA DE SEGUIMIENTO'])||parseDateValue(existing.FECHA)||todayISO(),editor:'Registro anterior',comentario:previousComment});
  if(!last||norm(last.comentario)!==norm(importedComment))history.push({fecha:parseDateValue(incoming['FECHA DE SEGUIMIENTO'])||todayISO(),editor:'Carga de datos',comentario:importedComment});
  merged.SEGUIMIENTOS_HISTORIAL=history;
 }
 return cleanCase(merged);
}
function autofillEmployee(doc){const e=state.employees.find(x=>norm(x.DOCUMENTO)===norm(doc));if(!e)return;const f=document.getElementById('caseEmployee');if(f)f.value=e['NOMBRE DEL EMPLEADO']||'';const area=document.querySelector('#caseModal select[name="ÁREA"]');if(area&&e['AREA / UNIDAD ORGANIZACIONAL']){const candidate=[...area.options].find(o=>norm(o.value)===norm(e['AREA / UNIDAD ORGANIZACIONAL']));if(candidate)area.value=candidate.value}toast('Datos del empleado encontrados')}
async function deleteCase(id){if(confirm('¿Eliminar este caso? Esta acción no se puede deshacer.')){await del('cases',id);toast('Caso eliminado');refresh()}}
function closeModal(id){document.getElementById(id)?.remove()}
function calendarDaysInclusive(start,end){const a=parseDateValue(start),b=parseDateValue(end);if(!a||!b||b<a)return 0;return Math.floor((Date.parse(`${b}T12:00:00Z`)-Date.parse(`${a}T12:00:00Z`))/86400000)+1}
function employeeEventDays(event,today=todayISO()){const start=parseDateValue(event.startDate);if(!start||start>today)return 0;return calendarDaysInclusive(start,event.endDate&&event.endDate<today?event.endDate:today)}
function employeeEventCategory(event){const kind=norm(event?.eventKind),type=norm(event?.eventType);if(kind==='INCAPACIDAD EG'||kind==='INCAPACIDAD AT')return 'INCAPACIDAD';if(kind==='OTRO'&&type.startsWith('LICEN'))return 'LICENCIA';return kind}
function employeeIncapacityTotals(settings=state.employeeEventSettings){const period=Math.max(1,Number(settings?.periodDays)||365),today=todayISO();if(eventTotalsCache.source===state.employeeEvents&&eventTotalsCache.today===today&&eventTotalsCache.period===period)return eventTotalsCache.data;const from=new Date(`${today}T12:00:00Z`);from.setUTCDate(from.getUTCDate()-period+1);const fromISO=from.toISOString().slice(0,10),groups=new Map();for(const event of state.employeeEvents){if(employeeEventCategory(event)!=='INCAPACIDAD')continue;const key=norm(event.employeeDocument),start=parseDateValue(event.startDate),rawEnd=parseDateValue(event.endDate)||today,end=rawEnd>today?today:rawEnd;if(!key||!start||end<fromISO||start>today||end<start)continue;if(!groups.has(key))groups.set(key,[]);groups.get(key).push([start<fromISO?fromISO:start,end])}const totals=new Map();for(const [key,intervals] of groups){intervals.sort((a,b)=>a[0].localeCompare(b[0]));let total=0,current=null;for(const interval of intervals){if(!current)current=interval;else if(interval[0]<=shiftDateISO(current[1],1)){if(interval[1]>current[1])current[1]=interval[1]}else{total+=calendarDaysInclusive(current[0],current[1]);current=interval}}if(current)total+=calendarDaysInclusive(current[0],current[1]);totals.set(key,total)}eventTotalsCache={source:state.employeeEvents,today,period,data:totals};return totals}
function employeeIncapacityOverlapData(rows=state.employeeEvents){if(rows===state.employeeEvents&&eventOverlapCache.source===rows)return eventOverlapCache.data;const today=todayISO(),groups=new Map(),byEvent=new Map(),pairs=[];rows.forEach((event,index)=>{if(employeeEventCategory(event)!=='INCAPACIDAD')return;const employeeKey=norm(event.employeeDocument),start=parseDateValue(event.startDate),end=parseDateValue(event.endDate)||today;if(!employeeKey||!start||!end||end<start)return;if(!groups.has(employeeKey))groups.set(employeeKey,[]);groups.get(employeeKey).push({event,start,end,key:String(event._id??`row-${index}`)})});for(const events of groups.values()){events.sort((a,b)=>a.start.localeCompare(b.start));for(let i=0;i<events.length;i++)for(let j=i+1;j<events.length;j++){const first=events[i],second=events[j];if(second.start>first.end)break;const overlapStart=first.start>second.start?first.start:second.start,overlapEnd=first.end<second.end?first.end:second.end;if(overlapStart>overlapEnd)continue;const pair={first:first.event,second:second.event,overlapStart,overlapEnd,days:calendarDaysInclusive(overlapStart,overlapEnd)};pairs.push(pair);for(const [key,other] of [[first.key,second.event],[second.key,first.event]]){if(!byEvent.has(key))byEvent.set(key,[]);byEvent.get(key).push({...pair,other})}}}const data={pairs,byEvent};if(rows===state.employeeEvents)eventOverlapCache={source:rows,data};return data}
function employeeIncapacityDays(documentId,settings=state.employeeEventSettings){return employeeIncapacityTotals(settings).get(norm(documentId))||0}
function employeeOverlapSummary(event,rows=state.employeeEvents){const overlaps=employeeIncapacityOverlapData(rows).byEvent.get(String(event._id??''))||[];return overlaps.map(item=>`${item.other.eventType||'Incapacidad'} (${formatDate(item.other.startDate)}–${item.other.endDate?formatDate(item.other.endDate):'En curso'}); coincide ${formatDate(item.overlapStart)}–${formatDate(item.overlapEnd)} (${fmt(item.days)} días)`).join(' | ')}
function employeeOverlapUniqueDays(documentId,rows=state.employeeEvents){const today=todayISO(),counts=new Map();for(const event of rows){if(employeeEventCategory(event)!=='INCAPACIDAD'||norm(event.employeeDocument)!==norm(documentId))continue;const start=parseDateValue(event.startDate),end=parseDateValue(event.endDate)||today;if(!start||end<start)continue;for(let day=start;day<=end;day=shiftDateISO(day,1))counts.set(day,(counts.get(day)||0)+1)}return [...counts.values()].filter(count=>count>1).length}
function shiftDateISO(iso,offset){const date=new Date(`${iso}T12:00:00Z`);date.setUTCDate(date.getUTCDate()+offset);return date.toISOString().slice(0,10)}
function employeeEventRisk(days,settings=state.employeeEventSettings){const warning=Number(settings?.warningDays)||0,critical=Number(settings?.criticalDays)||0;if(!warning&&!critical)return {label:'Sin umbral',cls:'gray'};if(critical&&days>=critical)return {label:'Alerta prioritaria',cls:'red'};if(warning&&days>=warning)return {label:'Alerta preventiva',cls:'amber'};return {label:'En rango',cls:'green'}}
function employeeOriginKey(event){return norm(event?.origin)||'SIN DEFINIR'}
function employeeOriginLabel(value){return ({'SIN DEFINIR':'Sin definir','COMUN':'Común','LABORAL':'Laboral','NO APLICA':'No aplica'})[norm(value)||'SIN DEFINIR']||String(value||'Sin definir')}
function employeeOriginStatusLabel(value){return ({'PENDIENTE':'Pendiente','EN TRAMITE':'En trámite','CALIFICADO':'Calificado','EN CONTROVERSIA':'En controversia','NO APLICA':'No aplica'})[norm(value)]||String(value||'Sin registrar')}
function employeeReviewAlerts(rows=state.employeeEvents,horizon=7){const today=todayISO(),limit=shiftDateISO(today,horizon);return rows.filter(event=>norm(event.status)!=='CERRADO'&&parseDateValue(event.nextReviewDate)&&parseDateValue(event.nextReviewDate)<=limit).sort((a,b)=>String(a.nextReviewDate).localeCompare(String(b.nextReviewDate))||String(a.employeeName||'').localeCompare(String(b.employeeName||''),'es')).map(event=>({...event,_reviewState:parseDateValue(event.nextReviewDate)<today?'VENCIDA':parseDateValue(event.nextReviewDate)===today?'HOY':'PRÓXIMA'}))}
function employeeEventRows(){
 const rows=state.employeeEvents.slice().sort((a,b)=>String(b.startDate||'').localeCompare(String(a.startDate||''))||Number(b._id||0)-Number(a._id||0)),query=norm(state.eventSearch);
 return rows.filter(event=>(!state.eventEmployeeDocument||norm(event.employeeDocument)===norm(state.eventEmployeeDocument))&&(!state.eventTypeFilter||employeeEventCategory(event)===norm(state.eventTypeFilter))&&(!state.eventOriginFilter||employeeOriginKey(event)===state.eventOriginFilter)&&(!state.eventOriginStatusFilter||norm(event.originStatus)===state.eventOriginStatusFilter)&&(!query||[event.employeeDocument,event.employeeName,event.eventKind,event.eventType,event.issuer,event.origin,event.originStatus,event.originEntity,event.recordNumber,event.diagnosisCode,event.diagnosisDescription].some(value=>norm(value).includes(query))));
}
function employeeEventsTable(filtered){
 if(!filtered.length)return '<div class="empty">No hay registros con los filtros seleccionados.</div>';
 const totals=employeeIncapacityTotals(),overlapData=employeeIncapacityOverlapData(),visible=filtered.slice(0,state.eventVisible),period=fmt(Number(state.employeeEventSettings?.periodDays)||365);
 return `<div class="table-wrap"><table class="table wide-table"><thead><tr><th>Empleado</th><th>Clase</th><th>Clasificación</th><th>Origen / calificación</th><th>Periodo</th><th>Días</th><th>Acumulado ${period} días</th><th>Alerta</th><th>Solapamiento</th><th>Próxima revisión</th><th>Estado</th><th></th></tr></thead><tbody>${visible.map(event=>{
  const category=employeeEventCategory(event),total=totals.get(norm(event.employeeDocument))||0,risk=employeeEventRisk(total),days=employeeEventDays(event),overlaps=overlapData.byEvent.get(String(event._id??''))||[];
  return `<tr><td><button class="link-btn" onclick="state.eventEmployeeDocument='${esc(event.employeeDocument)}';employeeEventPage()">${esc(event.employeeName||'Empleado')}</button><br><small>${esc(event.employeeDocument)}</small></td><td>${esc(category)}</td><td>${esc(event.eventType)}</td><td>${esc(employeeOriginLabel(event.origin))} · ${esc(employeeOriginStatusLabel(event.originStatus))}</td><td>${formatDate(event.startDate)} – ${event.endDate?formatDate(event.endDate):'En curso'}</td><td>${fmt(days)}</td><td>${category==='INCAPACIDAD'?fmt(total):'—'}</td><td><span class="badge ${risk.cls}">${category==='INCAPACIDAD'?risk.label:'—'}</span></td><td>${overlaps.length?`<span class="badge amber" title="${esc(employeeOverlapSummary(event))}">⚠ ${overlaps.length} coincidencia${overlaps.length===1?'':'s'}</span>`:'—'}</td><td>${formatDate(event.nextReviewDate)||'—'}</td><td>${norm(event.status)==='CERRADO'?'Cerrado':'Activo'}</td><td><button class="icon-btn" title="Editar" onclick="openEmployeeEvent(${event._id})">✎</button><button class="icon-btn danger-icon" title="Eliminar" onclick="deleteEmployeeEvent(${event._id})">⌫</button></td></tr>`
 }).join('')}</tbody></table></div>${visible.length<filtered.length?`<div class="case-pagination"><small>Mostrando ${fmt(visible.length)} de ${fmt(filtered.length)} registros</small><button class="btn" onclick="state.eventVisible+=100;updateEmployeeEventResults()">Mostrar 100 más</button></div>`:''}`;
}
function updateEmployeeEventResults(){const box=document.getElementById('employeeEventResults'),count=document.getElementById('employeeEventCount');if(!box||!count)return;const filtered=employeeEventRows();count.innerHTML=`<strong>${fmt(filtered.length)}</strong> eventos visibles · ${fmt(state.employeeEvents.length)} en total`;box.innerHTML=employeeEventsTable(filtered)}
function employeeReviewPanel(alerts){
 const today=todayISO();
 const items=alerts.map(event=>`<article class="review-alert-item"><span class="badge ${event._reviewState==='VENCIDA'?'red':event._reviewState==='HOY'?'amber':'blue'}">${event._reviewState}</span><div><button class="link-btn" onclick="state.eventEmployeeDocument='${esc(event.employeeDocument)}';state.eventSearch='';employeeEventPage()">${esc(event.employeeName||'Empleado')} · ${esc(event.employeeDocument)}</button><small>${esc(employeeEventCategory(event))} · ${esc(event.eventType)} · ${formatDate(event.nextReviewDate)}${event._reviewState==='VENCIDA'?` · ${fmt(calendarDaysInclusive(event.nextReviewDate,today))} días vencida`:''}</small></div></article>`).join('');
 return `<section class="panel review-alerts"><div class="panel-head"><div><h2>Revisiones pendientes</h2><p>Alertas por fecha de revisión registrada; próximas revisiones dentro de 7 días.</p></div></div>${items?`<div class="review-alert-list">${items}</div>`:'<div class="empty">No hay revisiones vencidas ni próximas para los siguientes 7 días.</div>'}</section>`;
}
function employeeOverlapPanel(rows){const pairs=employeeIncapacityOverlapData(rows).pairs;if(!pairs.length)return '';const items=pairs.map(pair=>`<article class="review-alert-item overlap-alert-item"><span class="badge amber">${fmt(pair.days)} días</span><div><button class="link-btn" onclick="state.eventEmployeeDocument='${esc(pair.first.employeeDocument)}';state.eventSearch='';employeeEventPage()">${esc(pair.first.employeeName||'Empleado')} · ${esc(pair.first.employeeDocument)}</button><small>${esc(pair.first.eventType||'Incapacidad')} (${formatDate(pair.first.startDate)}–${pair.first.endDate?formatDate(pair.first.endDate):'En curso'}) ↔ ${esc(pair.second.eventType||'Incapacidad')} (${formatDate(pair.second.startDate)}–${pair.second.endDate?formatDate(pair.second.endDate):'En curso'})</small><small><strong>Fechas coincidentes:</strong> ${formatDate(pair.overlapStart)}–${formatDate(pair.overlapEnd)}</small></div></article>`).join('');return `<section class="panel overlap-alerts"><div class="panel-head"><div><h2>⚠ Periodos de incapacidad superpuestos</h2><p>Revisa que los soportes correspondan a periodos distintos. Los días coincidentes se cuentan una sola vez en el acumulado.</p></div></div><div class="review-alert-list">${items}</div></section>`}
function employeeEventPage(){
 const unavailable=!!cloudSession&&!cloudEmployeeEventsAvailable,rows=unavailable?[]:state.employeeEvents,filtered=unavailable?[]:employeeEventRows();
 const active=rows.filter(event=>norm(event.status)!=='CERRADO').length,employees=new Set(rows.map(event=>norm(event.employeeDocument))).size,totals=employeeIncapacityTotals(),risks=new Set(rows.filter(event=>{const risk=employeeEventRisk(totals.get(norm(event.employeeDocument))||0);return norm(event.eventKind)==='INCAPACIDAD'&&(risk.cls==='red'||risk.cls==='amber')}).map(event=>norm(event.employeeDocument))).size;
 const reviewAlerts=employeeReviewAlerts(rows),overdueReviews=reviewAlerts.filter(event=>event._reviewState==='VENCIDA').length,upcomingReviews=reviewAlerts.length-overdueReviews;
 const selectedEmployee=state.employees.find(employee=>norm(employee.DOCUMENTO)===norm(state.eventEmployeeDocument));
 const timeline=selectedEmployee?(()=>{
  const history=rows.filter(event=>norm(event.employeeDocument)===norm(selectedEmployee.DOCUMENTO))
   .sort((a,b)=>String(a.startDate||'').localeCompare(String(b.startDate||'')));
  const historyMarkup=history.length
   ?`<div class="timeline">${history.map(event=>{
     const period=`${formatDate(event.startDate)}${event.endDate?` – ${formatDate(event.endDate)}`:' – En curso'}`;
     const status=norm(event.status)==='CERRADO'?'Cerrado':'Activo';
     const review=parseDateValue(event.nextReviewDate),reviewStatus=review&&norm(event.status)!=='CERRADO'?(review<todayISO()?' · Revisión vencida':review<=shiftDateISO(todayISO(),7)?' · Revisión próxima':''):'';
     return `<article class="timeline-item"><div class="timeline-date">${period}</div><div class="timeline-content"><strong>${esc(employeeEventCategory(event))} · ${esc(event.eventType)}</strong><p>${fmt(employeeEventDays(event))} días · ${esc(event.issuer||'Entidad no registrada')} · ${status}${reviewStatus}</p>${event.observations?`<small>${esc(event.observations)}</small>`:''}</div></article>`;
    }).join('')}</div>`
   :'<div class="empty">Esta persona aún no tiene eventos registrados.</div>';
  return `<section class="panel"><div class="panel-head"><div><h2>Historial cronológico · ${esc(selectedEmployee['NOMBRE DEL EMPLEADO'])}</h2><p>${esc(selectedEmployee.DOCUMENTO)} · ${esc(selectedEmployee['EMPRESA CONTRATO'])}</p></div><div class="actions"><button class="btn" onclick="downloadEmployeeEventReport('${esc(selectedEmployee.DOCUMENTO)}')">Imprimir / Guardar PDF</button><button class="btn" onclick="downloadEmployeeEventsExcel('${esc(selectedEmployee.DOCUMENTO)}')">Descargar Excel</button><button class="link-btn" onclick="state.eventEmployeeDocument='';employeeEventPage()">Ver todas las personas</button></div></div>${historyMarkup}</section>`;
 })():'';
 const employeesOptions=state.employees.slice().sort((a,b)=>String(a['NOMBRE DEL EMPLEADO']||'').localeCompare(String(b['NOMBRE DEL EMPLEADO']||''),'es')).map(employee=>`<option value="${esc(employee.DOCUMENTO)}" ${norm(employee.DOCUMENTO)===norm(state.eventEmployeeDocument)?'selected':''}>${esc(employee['NOMBRE DEL EMPLEADO'])} · ${esc(employee.DOCUMENTO)}</option>`).join('');
 const settings=state.employeeEventSettings||{};
 const eventTableAllowed=!unavailable;
 const content=header('Fueros e incapacidades','Historial cronológico por empleado, días acumulados y alertas operativas',`${eventTableAllowed?'<button class="btn" onclick="downloadEmployeeEventsExcel()">⇩ Descargar Excel consolidado</button><button class="btn primary" onclick="openEmployeeEvent()">＋ Registrar evento</button>':''}`)
  +(unavailable?`<div class="notice event-setup-notice"><strong>Falta preparar la sincronización compartida.</strong><p>Ejecuta el archivo <code>supabase-schema.sql</code> una vez en Supabase &gt; SQL Editor. Los registros no se guardarán localmente como sustituto mientras la tabla compartida no exista.</p></div>`:'')
  +`<div class="metric-grid event-kpis">${kpi('Eventos',fmt(rows.length),'Registros históricos','◉')}${kpi('Activos',fmt(active),'En seguimiento','◷','amber')}${kpi('Personas',fmt(employees),'Con historial','♙')}${kpi('Personas con alerta',fmt(risks),'Según umbrales de MINEX','!','red')}${kpi('Revisiones vencidas',fmt(overdueReviews),'Requieren atención','!','red')}${kpi('Revisiones próximas',fmt(upcomingReviews),'En los siguientes 7 días','◷','amber')}</div>`
  +employeeReviewPanel(reviewAlerts)
  +employeeOverlapPanel(rows)
  +`<section class="panel event-settings"><div class="panel-head"><div><h2>Umbrales de alerta de MINEX</h2><p>Se aplican solo a días de incapacidad acumulados en una ventana móvil. Son alertas operativas configurables.</p></div></div>${unavailable?'':`<form class="event-settings-form" onsubmit="saveEmployeeEventSettings(event)"><div class="field"><label>Alerta preventiva · días</label><input type="number" name="warningDays" min="0" value="${esc(settings.warningDays||'')}"></div><div class="field"><label>Alerta prioritaria · días</label><input type="number" name="criticalDays" min="0" value="${esc(settings.criticalDays||'')}"></div><div class="field"><label>Periodo de análisis · días</label><input type="number" name="periodDays" min="1" max="3650" value="${esc(settings.periodDays||365)}"></div><button class="btn" type="submit">Guardar umbrales</button></form>`}<small class="muted">No se usan para determinar derechos, diagnósticos ni consecuencias legales. Configúralos con los criterios internos validados por MINEX.</small></section>${timeline}`
  +`<section class="panel"><div class="employee-toolbar event-toolbar"><div id="employeeEventCount"><strong>${fmt(filtered.length)}</strong> eventos visibles · ${fmt(rows.length)} en total</div><input value="${esc(state.eventSearch)}" placeholder="Buscar empleado, diagnóstico, origen o radicado…" oninput="state.eventSearch=this.value;state.eventVisible=100;updateEmployeeEventResults()"><select onchange="state.eventTypeFilter=this.value;state.eventVisible=100;updateEmployeeEventResults()"><option value="" ${!state.eventTypeFilter?'selected':''}>Todos los eventos</option><option value="FUERO" ${state.eventTypeFilter==='FUERO'?'selected':''}>Fueros</option><option value="LICENCIA" ${state.eventTypeFilter==='LICENCIA'?'selected':''}>Licencias</option><option value="INCAPACIDAD" ${state.eventTypeFilter==='INCAPACIDAD'?'selected':''}>Incapacidades</option><option value="OTRO" ${state.eventTypeFilter==='OTRO'?'selected':''}>Otros</option></select><select onchange="state.eventOriginFilter=this.value;state.eventVisible=100;updateEmployeeEventResults()"><option value="">Todos los orígenes</option><option value="SIN DEFINIR" ${state.eventOriginFilter==='SIN DEFINIR'?'selected':''}>Sin definir</option><option value="COMUN" ${state.eventOriginFilter==='COMUN'?'selected':''}>Común</option><option value="LABORAL" ${state.eventOriginFilter==='LABORAL'?'selected':''}>Laboral</option><option value="NO APLICA" ${state.eventOriginFilter==='NO APLICA'?'selected':''}>No aplica</option></select><select onchange="state.eventOriginStatusFilter=this.value;state.eventVisible=100;updateEmployeeEventResults()"><option value="">Todos los estados de calificación</option><option value="PENDIENTE" ${state.eventOriginStatusFilter==='PENDIENTE'?'selected':''}>Pendiente</option><option value="EN TRÁMITE" ${state.eventOriginStatusFilter==='EN TRÁMITE'?'selected':''}>En trámite</option><option value="CALIFICADO" ${state.eventOriginStatusFilter==='CALIFICADO'?'selected':''}>Calificado</option><option value="EN CONTROVERSIA" ${state.eventOriginStatusFilter==='EN CONTROVERSIA'?'selected':''}>En controversia</option><option value="NO APLICA" ${state.eventOriginStatusFilter==='NO APLICA'?'selected':''}>No aplica</option></select><select onchange="state.eventEmployeeDocument=this.value;employeeEventPage()"><option value="">Historial de todas las personas</option>${employeesOptions}</select></div><div id="employeeEventResults">${eventTableAllowed?employeeEventsTable(filtered):''}</div></section>`;
 layout(content);
}
function downloadEmployeeEventReport(documentId=state.eventEmployeeDocument){
 const employee=state.employees.find(item=>norm(item.DOCUMENTO)===norm(documentId));
 if(!employee)return toast('Selecciona una persona para generar su informe.');
 if(cloudSession&&!cloudEmployeeEventsAvailable)return toast('La sincronización compartida de esta sección aún no está preparada.');
 const history=state.employeeEvents.filter(event=>norm(event.employeeDocument)===norm(employee.DOCUMENTO)).sort((a,b)=>String(a.startDate||'').localeCompare(String(b.startDate||'')));
 const periodDays=Number(state.employeeEventSettings?.periodDays)||365,incapacityDays=employeeIncapacityDays(employee.DOCUMENTO),risk=employeeEventRisk(incapacityDays),active=history.filter(event=>norm(event.status)!=='CERRADO').length,today=todayISO();
 const rows=history.map(event=>{
  const category=employeeEventCategory(event),review=parseDateValue(event.nextReviewDate),reviewState=review&&norm(event.status)!=='CERRADO'?(review<today?'Vencida':review<=shiftDateISO(today,7)?'Próxima':'Programada'):'—';
  const fields=[['Periodo',`${formatDate(event.startDate)} – ${event.endDate?formatDate(event.endDate):'En curso'}`],['Días del evento',fmt(employeeEventDays(event))],['Periodos superpuestos',employeeOverlapSummary(event)||'Sin coincidencias detectadas'],['Origen',employeeOriginLabel(event.origin)],['Estado de calificación',employeeOriginStatusLabel(event.originStatus)],['Entidad que expide / reporta',event.issuer||'—'],['Entidad que califica',event.originEntity||'—'],['Fecha de calificación',formatDate(event.originDecisionDate)||'—'],['Radicado / certificado',event.recordNumber||'—'],['Código diagnóstico · CIE-10',event.diagnosisCode||'—'],['Diagnóstico',event.diagnosisDescription||'—'],['Próxima revisión',review?`${formatDate(review)} · ${reviewState}`:'—'],['Estado de seguimiento',norm(event.status)==='CERRADO'?'Cerrado':'Activo'],['Observación',event.observations||'—']];
  return `<article class="event-card"><h3>${esc(category)} · ${esc(event.eventType)}</h3><div class="event-grid">${fields.map(([label,value])=>`<div><b>${esc(label)}</b><span>${esc(value)}</span></div>`).join('')}</div></article>`;
 }).join('');
 const printWindow=window.open('','_blank');
 if(!printWindow)return toast('El navegador bloqueó la ventana del informe. Permite ventanas emergentes para esta página.');
 const title=`Historial laboral · ${employee['NOMBRE DEL EMPLEADO']||employee.DOCUMENTO}`;
 printWindow.document.open();
 printWindow.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>
  *{box-sizing:border-box}body{font:12px Arial,sans-serif;color:#1f2937;margin:28px}h1{font-size:22px;margin:0 0 4px;color:#102344}h2{font-size:15px;margin:24px 0 8px;color:#102344}.muted{color:#667085}.head{display:flex;justify-content:space-between;border-bottom:2px solid #17345f;padding-bottom:12px}.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:18px 0}.card{border:1px solid #d7deea;border-radius:8px;padding:10px}.card strong{display:block;font-size:19px;margin-top:5px}.identity{display:grid;grid-template-columns:repeat(2,1fr);gap:8px 20px;margin-top:16px}.identity div{border-bottom:1px solid #e5e7eb;padding:7px 0}.identity b{display:block;font-size:10px;color:#667085;text-transform:uppercase;margin-bottom:3px}.event-card{border:1px solid #d7deea;border-radius:8px;padding:12px;margin:10px 0;break-inside:avoid}.event-card h3{font-size:13px;margin:0 0 9px;color:#15335d}.event-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.event-grid>div{border-bottom:1px solid #edf0f4;padding:5px}.event-grid b,.event-grid span{display:block}.event-grid b{font-size:9px;color:#667085;text-transform:uppercase;margin-bottom:3px}.event-grid span{overflow-wrap:anywhere}.note{margin-top:18px;padding:10px;background:#f7f9fc;color:#596579;font-size:10px}.actions{margin:12px 0}.actions button{border:0;border-radius:5px;background:#12213b;color:#fff;padding:9px 14px;font-weight:bold;cursor:pointer}@media(max-width:700px){.event-grid{grid-template-columns:repeat(2,1fr)}}@media print{body{margin:12mm}.actions{display:none}.event-card,.summary,.identity{break-inside:avoid}}
  </style></head><body><div class="head"><div><h1>MINEX · Relaciones Laborales</h1><div class="muted">Informe interno individual de fueros, licencias e incapacidades</div></div><div class="muted">Generado: ${formatDate(today)}</div></div><div class="identity"><div><b>Empleado</b>${esc(employee['NOMBRE DEL EMPLEADO']||'—')}</div><div><b>Documento</b>${esc(employee.DOCUMENTO||'—')}</div><div><b>Empresa</b>${esc(employee['EMPRESA CONTRATO']||'—')}</div><div><b>Cargo</b>${esc(employee.CARGO||'—')}</div><div><b>Área</b>${esc(employee['AREA / UNIDAD ORGANIZACIONAL']||'—')}</div></div><div class="summary"><div class="card">Eventos registrados<strong>${fmt(history.length)}</strong></div><div class="card">Eventos activos<strong>${fmt(active)}</strong></div><div class="card">Días de incapacidad · ${fmt(periodDays)} días<strong>${fmt(incapacityDays)}</strong></div><div class="card">Alerta de MINEX<strong>${esc(risk.label)}</strong></div></div><h2>Historial cronológico · detalle interno</h2>${history.length?rows:'<p class="muted">No hay eventos registrados para esta persona.</p>'}<p class="note">Este informe contiene datos internos, incluido el diagnóstico registrado. El acumulado y la alerta de días consideran solo incapacidades y el periodo configurado por MINEX. Las alertas son operativas y no reemplazan la calificación de origen de la entidad competente.</p><div class="actions"><button onclick="window.print()">Imprimir / Guardar como PDF</button></div><script>window.onload=()=>setTimeout(()=>window.print(),250)<\/script></body></html>`);
 printWindow.document.close();
}
async function downloadEmployeeEventsExcel(documentId=''){
 if(cloudSession&&!cloudEmployeeEventsAvailable)return toast('La sincronización compartida de esta sección aún no está preparada.');
 const events=state.employeeEvents.filter(event=>!documentId||norm(event.employeeDocument)===norm(documentId)).sort((a,b)=>String(a.employeeName||'').localeCompare(String(b.employeeName||''),'es')||String(a.startDate||'').localeCompare(String(b.startDate||'')));
 if(!events.length)return toast('No hay eventos para incluir en el Excel.');
 try{await ensureXLSX()}catch(error){return toast('No se pudo cargar Excel: '+error.message)}
 const periodDays=Number(state.employeeEventSettings?.periodDays)||365,overlapData=employeeIncapacityOverlapData();
 const documentIds=[...new Set(events.map(event=>norm(event.employeeDocument)))];
 const people=documentIds.map(key=>{
  const person=state.employees.find(item=>norm(item.DOCUMENTO)===key),personEvents=events.filter(event=>norm(event.employeeDocument)===key),days=employeeIncapacityDays(key),risk=employeeEventRisk(days),reviews=employeeReviewAlerts(personEvents);
  const overlapPairs=overlapData.pairs.filter(pair=>norm(pair.first.employeeDocument)===key);return {PERSONA:person?.['NOMBRE DEL EMPLEADO']||personEvents[0]?.employeeName||'',DOCUMENTO:person?.DOCUMENTO||personEvents[0]?.employeeDocument||'',EMPRESA:person?.['EMPRESA CONTRATO']||personEvents[0]?.employeeCompany||'',CARGO:person?.CARGO||'',AREA:person?.['AREA / UNIDAD ORGANIZACIONAL']||personEvents[0]?.employeeArea||'',EVENTOS:personEvents.length,ACTIVOS:personEvents.filter(event=>norm(event.status)!=='CERRADO').length,[`DIAS_INCAPACIDAD_ULTIMOS_${periodDays}`]:days,PERIODO_ANALISIS_DIAS:periodDays,ALERTA_MINEX:personEvents.some(event=>employeeEventCategory(event)==='INCAPACIDAD')?risk.label:'—',SOLAPAMIENTOS:overlapPairs.length,DIAS_SUPERPUESTOS:employeeOverlapUniqueDays(key),REVISIONES_VENCIDAS:reviews.filter(event=>event._reviewState==='VENCIDA').length,REVISIONES_PROXIMOS_7_DIAS:reviews.filter(event=>event._reviewState!=='VENCIDA').length};
 }).sort((a,b)=>String(a.PERSONA).localeCompare(String(b.PERSONA),'es'));
 const details=events.map(event=>{
  const person=state.employees.find(item=>norm(item.DOCUMENTO)===norm(event.employeeDocument)),category=employeeEventCategory(event),review=parseDateValue(event.nextReviewDate),reviewStatus=review&&norm(event.status)!=='CERRADO'?(review<todayISO()?'VENCIDA':review===todayISO()?'HOY':review<=shiftDateISO(todayISO(),7)?'PRÓXIMA':'PROGRAMADA'):'—';
  return {PERSONA:person?.['NOMBRE DEL EMPLEADO']||event.employeeName||'',DOCUMENTO:person?.DOCUMENTO||event.employeeDocument||'',EMPRESA:person?.['EMPRESA CONTRATO']||event.employeeCompany||'',CARGO:person?.CARGO||'',AREA:person?.['AREA / UNIDAD ORGANIZACIONAL']||event.employeeArea||'',CLASE:category,CLASIFICACION:event.eventType||'',FECHA_INICIAL:formatDate(event.startDate),FECHA_FINAL:formatDate(event.endDate)||'En curso',DIAS_EVENTO:employeeEventDays(event),PERIODOS_SUPERPUESTOS:employeeOverlapSummary(event)||'—',ORIGEN:employeeOriginLabel(event.origin),ESTADO_CALIFICACION:employeeOriginStatusLabel(event.originStatus),ENTIDAD_QUE_CALIFICA:event.originEntity||'',FECHA_CALIFICACION:formatDate(event.originDecisionDate),RADICADO_CERTIFICADO:event.recordNumber||'',CODIGO_CIE10:event.diagnosisCode||'',DIAGNOSTICO:event.diagnosisDescription||'',ENTIDAD_QUE_EXPIDE_REPORTA:event.issuer||'',PROXIMA_REVISION:formatDate(event.nextReviewDate),ESTADO_REVISION:reviewStatus,ESTADO_SEGUIMIENTO:norm(event.status)==='CERRADO'?'Cerrado':'Activo',OBSERVACIONES:event.observations||'',CREADO_POR:event.createdBy||'',FECHA_CREACION:event.createdAt||'',ACTUALIZADO_POR:event.updatedBy||'',FECHA_ACTUALIZACION:event.updatedAt||''};
 });
 const reviewRows=employeeReviewAlerts(events).map(event=>({PERSONA:event.employeeName||'',DOCUMENTO:event.employeeDocument||'',CLASE:employeeEventCategory(event),CLASIFICACION:event.eventType||'',FECHA_REVISION:formatDate(event.nextReviewDate),ESTADO:event._reviewState,ENTIDAD:event.issuer||''}));
 const overlapRows=overlapData.pairs.filter(pair=>!documentId||norm(pair.first.employeeDocument)===norm(documentId)).map(pair=>({PERSONA:pair.first.employeeName||'',DOCUMENTO:pair.first.employeeDocument||'',CLASIFICACION_1:pair.first.eventType||'',INICIO_1:formatDate(pair.first.startDate),FIN_1:formatDate(pair.first.endDate)||'En curso',CLASIFICACION_2:pair.second.eventType||'',INICIO_2:formatDate(pair.second.startDate),FIN_2:formatDate(pair.second.endDate)||'En curso',INICIO_COINCIDENCIA:formatDate(pair.overlapStart),FIN_COINCIDENCIA:formatDate(pair.overlapEnd),DIAS_COINCIDENTES:pair.days}));
 const workbook=XLSX.utils.book_new();
 const appendSheet=(name,data)=>{const sheet=XLSX.utils.json_to_sheet(data);const headers=Object.keys(data[0]||{});sheet['!cols']=headers.map(header=>({wch:Math.min(36,Math.max(14,header.length+2,...data.slice(0,30).map(row=>String(row[header]??'').length+2)))}));XLSX.utils.book_append_sheet(workbook,sheet,name)};
 appendSheet('RESUMEN PERSONAS',people);appendSheet('DETALLE EVENTOS',details);appendSheet('REVISIONES',reviewRows);appendSheet('SOLAPAMIENTOS',overlapRows);
 appendSheet('CRITERIOS',[{NOTA:'El acumulado de días y la alerta MINEX se calculan únicamente con eventos de clase Incapacidad.',PERIODO_ANALISIS_DIAS:periodDays,CONTROL_SOLAPAMIENTOS:'Los periodos superpuestos se reportan para verificación. Los días coincidentes se cuentan una sola vez en el acumulado.',USO:'Control interno. El origen y diagnóstico se transcriben según la información registrada; la aplicación no califica origen ni diagnóstico.'}]);
 const person=state.employees.find(item=>norm(item.DOCUMENTO)===norm(documentId)),filePerson=person?.['NOMBRE DEL EMPLEADO']?`_${norm(person['NOMBRE DEL EMPLEADO']).replace(/[^A-Z0-9]+/g,'_').replace(/^_|_$/g,'')}`:'';
 XLSX.writeFile(workbook,`MINEX_Control_Fueros_Incapacidades${filePerson}_${todayISO()}.xlsx`);toast('Informe Excel descargado');
}
function openEmployeeEvent(existingId=null){
 if(cloudSession&&!cloudEmployeeEventsAvailable)return toast('Ejecuta primero supabase-schema.sql para habilitar la sincronización de esta sección.');
 const existing=existingId?state.employeeEvents.find(x=>x._id===existingId):null;
 const suggested=['Fuero sindical','Fuero de salud','Fuero de maternidad / paternidad','Licencia','Incapacidad por enfermedad general (EG)','Incapacidad por accidente de trabajo (AT)','Incapacidad por accidente de tránsito','Otra incapacidad'];
 const typeOptions=suggested.map(value=>`<option value="${esc(value)}">`).join('');
 const employeeOptions=state.employees.map(employee=>`<option value="${esc(employee.DOCUMENTO)}" label="${esc(employee['NOMBRE DEL EMPLEADO'])}">`).join('');
 document.body.insertAdjacentHTML('beforeend',`<div class="modal-back" id="employeeEventModal"><div class="modal xwide"><div class="modal-head"><div><h2>${existing?'Editar evento':'Registrar evento'}</h2><p>Vincula el registro a una persona. La información se comparte con usuarios autenticados de MINEX.</p></div><button class="icon-btn" onclick="closeModal('employeeEventModal')">×</button></div><form id="employeeEventForm"><details class="blue-number-module" open><summary><span class="module-title">MÓDULO 1 · REGISTRO DE NOVEDAD (1–9)</span></summary><div class="formgrid">
<div class="field full"><label><span class="blue-question">1</span> Cédula</label><div class="row" style="gap:8px;align-items:center"><input style="flex:1" name="employeeDocument" list="employeeEventOptions" value="${esc(existing?.employeeDocument||'')}" required autocomplete="off" placeholder="Documento del empleado"><button type="button" class="btn" onclick="openNewEmployeeFromEvent()">＋ Nuevo</button></div><datalist id="employeeEventOptions">${employeeOptions}</datalist><small id="eventEmployeeHint">${existing?esc(existing.employeeName):'Selecciona una persona de la lista.'}</small></div>
<div class="field full"><label><span class="blue-question">2</span> Nombre del empleado</label><input id="eventEmployeeNameDisplay" value="${esc(existing?.employeeName||'')}" readonly placeholder="Se completa al seleccionar la cédula"></div>
<div class="field"><label><span class="blue-question">3</span> Fecha de novedad</label><input type="date" name="noveltyDate" value="${esc(existing?.noveltyDate||'')}" required></div>
<div class="field"><label><span class="blue-question">4</span> Novedad</label><select name="eventKind" required><option value="INCAPACIDAD EG" ${!existing||norm(existing.eventKind)==="INCAPACIDAD EG"?'selected':''}>Incapacidad EG</option><option value="INCAPACIDAD AT" ${existing&&norm(existing.eventKind)==="INCAPACIDAD AT"?'selected':''}>Incapacidad AT</option><option value="FUERO" ${existing&&employeeEventCategory(existing)==='FUERO'?'selected':''}>Fuero laboral</option><option value="LICENCIA" ${existing&&employeeEventCategory(existing)==='LICENCIA'?'selected':''}>Licencia</option><option value="OTRO" ${existing&&employeeEventCategory(existing)==='OTRO'?'selected':''}>Otra</option></select></div>
<div class="field full" id="licenseTypeField" style="display:${existing&&employeeEventCategory(existing)==='LICENCIA'?'':'none'}"><label>Clasificación de licencia</label><select name="licenseType"><option value="">Seleccionar tipo de licencia</option><option value="MATERNIDAD" ${existing?.licenseType==='MATERNIDAD'?'selected':''}>Licencia de maternidad</option><option value="PATERNIDAD" ${existing?.licenseType==='PATERNIDAD'?'selected':''}>Licencia de paternidad</option><option value="LUTO" ${existing?.licenseType==='LUTO'?'selected':''}>Licencia por luto</option><option value="CALAMIDAD DOMESTICA" ${existing?.licenseType==='CALAMIDAD DOMESTICA'?'selected':''}>Calamidad doméstica</option><option value="LICENCIA NO REMUNERADA" ${existing?.licenseType==='LICENCIA NO REMUNERADA'?'selected':''}>Licencia no remunerada</option><option value="LICENCIA REMUNERADA" ${existing?.licenseType==='LICENCIA REMUNERADA'?'selected':''}>Otra licencia remunerada</option><option value="OTRA" ${existing?.licenseType==='OTRA'?'selected':''}>Otra (especificar en observaciones)</option></select></div><div class="field full"><label><span class="blue-question">5</span> Diagnóstico</label><input name="diagnosisDescription" maxlength="300" value="${esc(existing?.diagnosisDescription||'')}" placeholder="Diagnóstico informado"></div>
<div class="field"><label><span class="blue-question">6</span> Fecha de inicio</label><input type="date" name="startDate" value="${esc(existing?.startDate||'')}" required></div>
<div class="field"><label><span class="blue-question">7</span> Fecha de terminación</label><input type="date" name="endDate" value="${esc(existing?.endDate||'')}"></div>
<div class="field"><label><span class="blue-question">8</span> Nueva o prórroga</label><select name="extensionType"><option value="" ${!existing?.extensionType?'selected':''}>Seleccionar</option><option value="NUEVA" ${existing?.extensionType==='NUEVA'?'selected':''}>Nueva</option><option value="PRORROGA" ${existing?.extensionType==='PRORROGA'?'selected':''}>Prórroga</option></select></div>
<div class="field full"><label><span class="blue-question">9</span> Observaciones en HC (historia clínica)</label><textarea name="clinicalObservations" maxlength="1500" placeholder="Observaciones consignadas en historia clínica">${esc(existing?.clinicalObservations||'')}</textarea></div></div></details>
<details class="blue-number-module"><summary><span class="module-title">MÓDULO 2 · SEGUIMIENTO MENSUAL / TERAPIAS FÍSICAS (10–14)</span></summary><div class="formgrid">
<div class="field full"><label><span class="blue-question">10</span> Novedad · seguimiento mensual · terapias físicas</label><input name="monthlyFollowup" value="${esc(existing?.monthlyFollowup||'')}" placeholder="Novedad del seguimiento mensual o terapias físicas"></div>
<div class="field"><label><span class="blue-question">11</span> Fecha inicial</label><input type="date" name="therapyStartDate" value="${esc(existing?.therapyStartDate||'')}"></div>
<div class="field"><label><span class="blue-question">12</span> Fecha final</label><input type="date" name="therapyEndDate" value="${esc(existing?.therapyEndDate||'')}"></div>
<div class="field"><label><span class="blue-question">13</span> Horario de terapias</label><input name="therapySchedule" value="${esc(existing?.therapySchedule||'')}" placeholder="Días y horario"></div>
<div class="field full"><label><span class="blue-question">14</span> Observaciones en HC</label><textarea name="therapyObservations" maxlength="1500" placeholder="Observaciones de terapias en historia clínica">${esc(existing?.therapyObservations||'')}</textarea></div></div></details>
<details class="blue-number-module"><summary><span class="module-title">MÓDULO 3 · CALIFICACIONES (15–23)</span></summary><div class="formgrid">
<div class="field"><label><span class="blue-question">15</span> Calificaciones · entidad</label><select name="qualificationAuthority"><option value="" ${!existing?.qualificationAuthority?'selected':''}>Seleccionar</option><option value="EPS" ${existing?.qualificationAuthority==='EPS'?'selected':''}>EPS</option><option value="ARL" ${existing?.qualificationAuthority==='ARL'?'selected':''}>ARL</option><option value="AFP" ${existing?.qualificationAuthority==='AFP'?'selected':''}>AFP</option><option value="JUNTA REGIONAL" ${existing?.qualificationAuthority==='JUNTA REGIONAL'?'selected':''}>Junta Regional</option><option value="JUNTA NACIONAL" ${existing?.qualificationAuthority==='JUNTA NACIONAL'?'selected':''}>Junta Nacional</option></select></div>
<div class="field"><label><span class="blue-question">16</span> Tipo de calificación</label><select name="qualificationType"><option value="" ${!existing?.qualificationType?'selected':''}>Seleccionar</option><option value="ORIGEN" ${existing?.qualificationType==='ORIGEN'?'selected':''}>Origen</option><option value="PCL" ${existing?.qualificationType==='PCL'?'selected':''}>PCL</option></select></div>
<div class="field"><label><span class="blue-question">17</span> Porcentaje</label><input type="number" min="0" max="100" step="0.01" name="qualificationPercent" value="${esc(existing?.qualificationPercent||'')}" placeholder="%"></div>
<div class="field"><label><span class="blue-question">18</span> Fecha de estructuración</label><input type="date" name="structuringDate" value="${esc(existing?.structuringDate||'')}"></div>
<div class="field full"><label><span class="blue-question">19</span> Diagnósticos</label><textarea name="qualificationDiagnoses" maxlength="300" placeholder="Diagnósticos">${esc(existing?.diagnosisDescription||'')}</textarea></div>
<div class="field"><label><span class="blue-question">20</span> Número del dictamen</label><input name="dictamenNumber" value="${esc(existing?.dictamenNumber||'')}"></div>
<div class="field full"><label><span class="blue-question">21</span> Observación en HC</label><textarea name="qualificationObservations" maxlength="1500" placeholder="Observaciones relacionadas con la calificación">${esc(existing?.qualificationObservations||'')}</textarea></div>
<div class="field"><label><span class="blue-question">22</span> Fecha próximo seguimiento</label><input type="date" name="nextReviewDate" value="${esc(existing?.nextReviewDate||'')}"></div>
<div class="field"><label><span class="blue-question">23</span> Fecha de cierre</label><input type="date" name="closureDate" value="${esc(existing?.closureDate||'')}"></div></div></details>
<div class="notice">El diagnóstico y el informe contienen información sensible. Descárgalos y compártelos solo por los canales internos autorizados.</div><div class="modal-actions"><button type="button" class="btn" onclick="closeModal('employeeEventModal')">Cancelar</button><button class="btn primary">${existing?'Guardar cambios':'Registrar evento'}</button></div></form></div></div>`);
 const form=document.getElementById('employeeEventForm');form.dataset.id=existing?String(existing._id):'';
 form.querySelector('[name="employeeDocument"]').addEventListener('input',event=>{const employee=state.employees.find(x=>norm(x.DOCUMENTO)===norm(event.target.value)),hint=document.getElementById('eventEmployeeHint'),nameDisplay=document.getElementById('eventEmployeeNameDisplay');if(hint)hint.textContent=employee?`${employee['NOMBRE DEL EMPLEADO']} · ${employee['EMPRESA CONTRATO']||''}`:'Selecciona una persona registrada en Empleados.';if(nameDisplay)nameDisplay.value=employee?employee['NOMBRE DEL EMPLEADO']||'':'';});
 form.querySelector('[name="eventKind"]').addEventListener('change',event=>{const field=document.getElementById('licenseTypeField');if(field)field.style.display=event.target.value==='LICENCIA'?'':'none';});form.onsubmit=saveEmployeeEvent;
}
async function openNewEmployeeFromEvent(){openEmployee(null,employee=>{const field=document.querySelector('#employeeEventForm [name="employeeDocument"]');if(field)field.value=employee.DOCUMENTO;const hint=document.getElementById('eventEmployeeHint');if(hint)hint.textContent=`${employee['NOMBRE DEL EMPLEADO']} · Empleado creado y vinculado`;});}
async function saveEmployeeEvent(event){
 event.preventDefault();const form=event.currentTarget,data=Object.fromEntries(new FormData(form)),employee=state.employees.find(x=>norm(x.DOCUMENTO)===norm(data.employeeDocument));
 if(!employee)return toast('Selecciona un empleado que exista en la base de Empleados.');
 const startDate=parseDateValue(data.startDate),endDate=parseDateValue(data.endDate),nextReviewDate=parseDateValue(data.nextReviewDate),originDecisionDate=parseDateValue(data.originDecisionDate);
 if(endDate&&endDate<startDate)return toast('La fecha final no puede ser anterior a la fecha inicial.');
 const id=Number(form.dataset.id)||null,existing=id?state.employeeEvents.find(x=>x._id===id):null;
 const record={...(existing||{}),employeeDocument:String(employee.DOCUMENTO).trim(),employeeName:employee['NOMBRE DEL EMPLEADO']||'',employeeCompany:employee['EMPRESA CONTRATO']||'',employeeArea:employee['AREA / UNIDAD ORGANIZACIONAL']||'',eventKind:data.eventKind,licenseType:String(data.licenseType||'').trim(),eventType:String(data.eventType||'').trim(),noveltyDate:parseDateValue(data.noveltyDate),extensionType:String(data.extensionType||''),clinicalObservations:String(data.clinicalObservations||'').trim(),monthlyFollowup:String(data.monthlyFollowup||'').trim(),therapySchedule:String(data.therapySchedule||'').trim(),therapyStartDate:parseDateValue(data.therapyStartDate),therapyEndDate:parseDateValue(data.therapyEndDate),therapyCount:Number(data.therapyCount)||0,therapyObservations:String(data.therapyObservations||'').trim(),qualificationAuthority:String(data.qualificationAuthority||''),qualificationDiagnoses:String(data.qualificationDiagnoses||'').trim(),qualificationType:String(data.qualificationType||''),qualificationPercent:data.qualificationPercent===''?null:Number(data.qualificationPercent),structuringDate:parseDateValue(data.structuringDate),dictamenNumber:String(data.dictamenNumber||'').trim(),qualificationObservations:String(data.qualificationObservations||'').trim(),closureDate:parseDateValue(data.closureDate),startDate,endDate,nextReviewDate,issuer:String(data.issuer||'').trim(),origin:String(data.origin||'SIN DEFINIR'),originStatus:String(data.originStatus||'PENDIENTE'),originEntity:String(data.originEntity||'').trim(),originDecisionDate,recordNumber:String(data.recordNumber||'').trim(),diagnosisCode:String(data.diagnosisCode||'').trim(),diagnosisDescription:String(data.diagnosisDescription||'').trim(),status:data.status,observations:String(data.observations||'').trim(),createdAt:existing?.createdAt||new Date().toISOString(),createdBy:existing?.createdBy||state.currentEditor,updatedAt:new Date().toISOString(),updatedBy:state.currentEditor};
 try{if(existing)await put('employeeEvents',record);else await add('employeeEvents',record);state.eventEmployeeDocument=record.employeeDocument;closeModal('employeeEventModal');toast(existing?'Evento actualizado':'Evento registrado');await refresh()}catch(error){console.error('No se pudo guardar el evento:',error);toast('No se pudo guardar el evento: '+error.message)}
}
async function saveEmployeeEventSettings(event){
 event.preventDefault();if(cloudSession&&!cloudEmployeeEventsAvailable)return toast('Ejecuta supabase-schema.sql para compartir esta configuración.');
 const data=Object.fromEntries(new FormData(event.currentTarget)),warningDays=Number(data.warningDays)||0,criticalDays=Number(data.criticalDays)||0,periodDays=Number(data.periodDays)||365;
 if(periodDays<1||periodDays>3650)return toast('El periodo debe estar entre 1 y 3650 días.');
 if(warningDays&&criticalDays&&criticalDays<=warningDays)return toast('La alerta prioritaria debe ser mayor que la preventiva.');
 const setting={warningDays,criticalDays,periodDays,updatedAt:new Date().toISOString(),updatedBy:state.currentEditor};
 try{if(cloudSession&&cloudEmployeeEventsAvailable){const {error}=await supabaseClient.from('employee_event_settings').upsert({id:1,data:setting,updated_by:cloudSession.user.id},{onConflict:'id'});if(error)throw error}else await putLocal('employeeEventSettings',{...setting,_id:1});toast('Umbrales guardados');await refresh()}catch(error){console.error('No se pudo guardar la configuración de riesgos:',error);toast('No se pudo guardar la configuración: '+error.message)}
}
async function deleteEmployeeEvent(id){const record=state.employeeEvents.find(x=>x._id===id);if(!record||!confirm(`¿Eliminar el registro de ${record.employeeName||record.employeeDocument}?`))return;try{await del('employeeEvents',id);toast('Evento eliminado');await refresh()}catch(error){console.error('No se pudo eliminar el evento:',error);toast('No se pudo eliminar el evento: '+error.message)}}
function followData(){const today=todayISO();if(followCache.source===state.cases&&followCache.today===today)return followCache.data;const open=[],overdue=[],todayRows=[],week=[],withoutDate=[],end=weekFriday(today);for(const item of state.cases){if(statusText(item.ESTADO)==='CERRADO')continue;const x={...item,_followDate:parseDateValue(item['FECHA DE SEGUIMIENTO'])};open.push(x);if(!x._followDate)withoutDate.push(x);else if(x._followDate<today)overdue.push(x);else if(x._followDate===today)todayRows.push(x);else if(x._followDate<=end)week.push(x)}const byDate=(a,b)=>String(a._followDate||'9999-12-31').localeCompare(String(b._followDate||'9999-12-31'));overdue.sort(byDate);todayRows.sort(byDate);week.sort(byDate);withoutDate.sort(byDate);const data={today,end,open,overdue,todayRows,week,withoutDate};followCache={source:state.cases,today,data};return data}
function followPage(){const {today,end,open,overdue,todayRows,week,withoutDate}=followData();let sections='';if(state.followMode==='all'||state.followMode==='overdue')sections+=followSection('Vencidos',overdue,'danger','Casos abiertos con fecha de seguimiento anterior a hoy.');if(state.followMode==='all'||state.followMode==='today')sections+=followSection('Vencen hoy',todayRows,'warning','Casos abiertos que requieren gestión durante la jornada de hoy.');if(state.followMode==='all'||state.followMode==='week')sections+=followSection('Esta semana · lunes a viernes',week,'info','Seguimientos programados para el resto de la semana laboral.');if(state.followMode==='all')sections+=followSection('Sin fecha programada',withoutDate,'neutral','Casos abiertos que requieren asignar una próxima fecha de seguimiento.');layout(header('Seguimientos','Control de compromisos, vencimientos y próximas gestiones',`<button class="btn" onclick="go('cases')">Ver casos</button><button class="btn primary" onclick="openCase()">＋ Nuevo caso</button>`)+`<div class="follow-summary"><button class="follow-kpi neutral ${state.followMode==='all'?'selected':''}" onclick="state.followMode='all';followPage()"><span>Todos</span><strong>${fmt(open.length)}</strong><small>Casos abiertos</small></button><button class="follow-kpi danger ${state.followMode==='overdue'?'selected':''}" onclick="state.followMode='overdue';followPage()"><span>Vencidos</span><strong>${fmt(overdue.length)}</strong><small>Requieren atención</small></button><button class="follow-kpi warning ${state.followMode==='today'?'selected':''}" onclick="state.followMode='today';followPage()"><span>Vencen hoy</span><strong>${fmt(todayRows.length)}</strong><small>${formatDate(today)}</small></button><button class="follow-kpi info ${state.followMode==='week'?'selected':''}" onclick="state.followMode='week';followPage()"><span>Esta semana</span><strong>${fmt(week.length)}</strong><small>Hasta ${formatDate(end)}</small></button></div>${sections}`)}
function weekFriday(iso){const d=new Date(iso+'T12:00:00');const day=d.getDay()||7;const diff=5-day;const f=new Date(d);f.setDate(d.getDate()+diff);return `${f.getFullYear()}-${pad(f.getMonth()+1)}-${pad(f.getDate())}`}
function showMoreFollow(){state.followVisible+=50;followPage()}
function followSection(title,rows,kind,sub){const visible=Math.min(rows.length,state.followVisible);return `<section class="follow-section"><div class="follow-head"><div><h2>${title}</h2><p>${sub}</p></div><span class="count-pill ${kind}">${rows.length}</span></div>${rows.length?`<div class="table-wrap"><table class="table follow-table"><thead><tr><th>ID</th><th>Fecha de seguimiento</th><th>Días</th><th>Requerimiento</th><th>Empresa</th><th>Área</th><th>Detalle de la solicitud</th><th>Empleado / Empresa</th><th>Pendiente por</th><th>Último comentario / editor</th><th>Estado</th><th></th></tr></thead><tbody>${rows.slice(0,visible).map(x=>{const h=Array.isArray(x.SEGUIMIENTOS_HISTORIAL)?x.SEGUIMIENTOS_HISTORIAL:[];const last=h[h.length-1];return `<tr><td>${esc(x.ITEM||x._id)}</td><td><strong>${x._followDate?formatDate(x._followDate):'Sin fecha'}</strong></td><td>${fmt(x['DIAS ACUMULADOS DEL PROCESO'])}</td><td>${esc(x.REQUERIMIENTO)}</td><td>${esc(x.EMP)}</td><td>${esc(x['ÁREA'])}</td><td class="detail-cell" title="${esc(x['DETALLE DE LA SOLICITUD']||'')}">${esc(x['DETALLE DE LA SOLICITUD']||'—')}</td><td>${esc(x['EMPLEADO / EMPRESA'])}</td><td>${esc(x['PENDIENTE POR'])}</td><td class="follow-comment-cell">${last?`<button class="follow-comment-preview" type="button" title="Abrir solicitud y ver comentario completo" onclick="editCase(${x._id})"><strong>${esc(last.editor||'Sin editor')}</strong><span>${esc(last.comentario||'—')}</span></button>`:'—'}</td><td>${badge(x.ESTADO)}</td><td><button class="icon-btn" onclick="editCase(${x._id})">✎</button></td></tr>`}).join('')}</tbody></table></div>${visible<rows.length?`<div class="case-pagination"><small>Mostrando ${fmt(visible)} de ${fmt(rows.length)} seguimientos</small><button class="btn" onclick="showMoreFollow()">Mostrar 50 más</button></div>`:''}`:'<div class="empty">No hay seguimientos en esta categoría.</div>'}</section>`}
function uploadPage(){const meta=state.importMeta;layout(header('Cargar datos','Importación controlada de Excel y CSV con validación, actualización y nuevos registros',`<button class="btn" onclick="${state.importType==='employees'?'downloadEmployeeTemplate()':'downloadCaseTemplate()'}">⇩ ${state.importType==='employees'?'Formato empleados':'Formato oficial de casos'}</button>`)+`<div class="upload-grid"><section class="panel"><div class="panel-head"><div><h2>1. Selecciona el tipo de información</h2><p>La estructura se valida antes de guardar.</p></div></div><div class="type-switch"><button class="${state.importType==='cases'?'selected':''}" onclick="state.importType='cases';uploadPage()">Casos</button><button class="${state.importType==='employees'?'selected':''}" onclick="state.importType='employees';uploadPage()">Empleados</button></div><div class="notice"><strong>Actualización incremental:</strong> los registros que ya existen se actualizarán y los nuevos se agregarán. No se borrará la información que no esté en el archivo.</div><div class="drop" id="dropZone" onclick="document.getElementById('fileInput').click()"><div class="drop-icon">⇧</div><strong>Selecciona o arrastra tu archivo</strong><p>Excel .xlsx / .xls o CSV</p><input id="fileInput" type="file" accept=".xlsx,.xls,.csv" hidden onchange="previewImport(this.files[0])"></div><div class="notice"><strong>Flujo:</strong> seleccionar → analizar → detectar duplicados → revisar errores → confirmar importación.</div></section><section class="panel"><div class="panel-head"><div><h2>2. Resultado de validación</h2><p>${meta?`Archivo: ${esc(meta.name)}`:'Aún no se ha cargado un archivo.'}</p></div></div>${meta?importSummary(meta):'<div class="empty">La vista previa aparecerá aquí.</div>'}</section></div>${meta?importPreview():''}`)}
function importSummary(m){return `<div class="validation-grid"><div><span>Registros</span><strong>${fmt(m.total)}</strong></div><div class="ok"><span>Listos</span><strong>${fmt(m.valid)}</strong></div><div class="info"><span>Se actualizarán</span><strong>${fmt(m.updates||0)}</strong></div><div class="warn"><span>Duplicados</span><strong>${fmt(m.duplicates)}</strong></div><div class="bad"><span>Errores</span><strong>${fmt(m.errors)}</strong></div></div><div class="progress"><span style="width:${m.total?Math.round(m.valid/m.total*100):0}%"></span></div>`}
function importPreview(){
 const rows=state.importRows||[];
 const valid=rows.filter(r=>r._importStatus==='ok').length;
 const hasErrors=rows.some(r=>r._importStatus==='error');
 const rawHeaders=Object.keys(rows[0]||{}).filter(k=>k!=='_importStatus');const headers=state.importType==='cases'?Array.from(new Set(['ITEM','FECHA','FECHA LÍMITE LEGAL','REQUERIMIENTO','EMP','ÁREA','DETALLE DE LA SOLICITUD','CEDULA','EMPLEADO / EMPRESA','RESPONSABLE','PRIORIDAD','FECHA DE SEGUIMIENTO','ESTADO'].filter(k=>rawHeaders.includes(k)))).slice(0,10):rawHeaders.slice(0,10);
 const body=rows.slice(0,30).map((r,i)=>`<tr><td>${i+1}</td><td>${r._importStatus==='duplicate-review'?'<span class="badge amber">Duplicado en archivo · revisión</span>':r._importStatus==='update'?'<span class="badge blue">Se actualizará</span>':r._importStatus==='error'?'<span class="badge red">Error</span>':'<span class="badge green">Se agregará</span>'}</td>${headers.map(k=>`<td>${DATE_FIELDS.includes(k)?formatDate(r[k]):esc(r[k])}</td>`).join('')}</tr>`).join('');
 const actionLabel=state.importInProgress?'⏳ Procesando…':'✓ Confirmar importación';
 return `<section class="panel"><div class="panel-head"><div><h2>3. Vista previa</h2><p>Las coincidencias se actualizarán, los registros nuevos se agregarán y los duplicados dentro del archivo quedarán para revisión.</p></div><div class="actions"><button class="btn" ${state.importInProgress?'disabled':''} onclick="state.importRows=[];state.importMeta=null;uploadPage()">Cancelar</button><button class="btn primary" ${valid===0||state.importInProgress?'disabled':''} onclick="confirmImport()">${actionLabel} (${valid} válidos)</button></div></div>${hasErrors?'<div class="notice warning-notice"><strong>Hay registros con errores.</strong> Puedes continuar: los registros válidos se importarán y los que tengan error serán omitidos.</div>':''}<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Resultado</th>${headers.map(k=>`<th>${esc(k)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div></section>`;
}

async function previewImport(file){if(!file)return;try{await ensureXLSX();const data=await file.arrayBuffer(),wb=XLSX.read(data,{type:'array',cellDates:true});const ws=wb.Sheets[wb.SheetNames[0]],raw=XLSX.utils.sheet_to_json(ws,{defval:'',raw:true});if(!raw.length)throw new Error('El archivo no contiene registros.');const rows=raw.map(r=>state.importType==='employees'?mapEmployeeImportRow(r):mapImportRow(r));const existing=state.importType==='employees'?state.employees:state.cases;const existingKeys=new Set(existing.map(x=>state.importType==='employees'?employeeKey(x):caseImportKey(x)));const fileKeys=new Set();let duplicates=0,errors=0,updates=0;for(const r of rows){const k=state.importType==='employees'?employeeKey(r):caseImportKey(r);if(state.importType==='employees'&&!r.DOCUMENTO){r._importStatus='error';errors++;continue}if(state.importType!=='employees'&&!r.FECHA){r._importStatus='error';errors++;continue}if(k&&fileKeys.has(k)){r._importStatus='duplicate-review';duplicates++;continue}if(k)fileKeys.add(k);if(k&&existingKeys.has(k)){r._importStatus='update';updates++}else r._importStatus='ok'}state.importRows=rows;state.importMeta={name:file.name,total:rows.length,valid:rows.filter(r=>r._importStatus==='ok'||r._importStatus==='update').length,updates,duplicates,errors};uploadPage()}catch(e){toast('No se pudo analizar el archivo: '+e.message)}
}
function mapEmployeeImportRow(r){const y={};const aliases={};EMP_FIELDS.forEach(f=>aliases[norm(f).replace(/\s+/g,' ')]=f);const extra={'DIRECCION':'DIRECCION','DIRECCION ':'DIRECCION','AREA/UNIDAD ORGANIZACIONAL':'AREA / UNIDAD ORGANIZACIONAL','EMPRESA CONTRATO':'EMPRESA CONTRATO','CLASIFICACION COSTO/GASTO':'CLASIFICACION COSTO / GASTO','ULTIMA FECHA DE INGRESO':'ULTIMA FECHA INGRESO','FECHA DE ANTIGUEDAD':'FECHA ANTIGÜEDAD'};Object.assign(aliases,extra);for(const [k,v] of Object.entries(r)){const n=norm(k).replace(/\s+/g,' ');const ck=aliases[n]||k.replace(/\u00a0/g,' ').trim();y[ck]=['FECHA ANTIGÜEDAD','ULTIMA FECHA INGRESO'].includes(ck)?parseDateValue(v):v}return cleanEmployee(y)}
function mapImportRow(r){const y={};for(const [k,v] of Object.entries(r)){const ck=canonicalField(k);y[ck]=DATE_FIELDS.includes(ck)?parseDateValue(v):v}if(y.ESTADO)y.ESTADO=statusText(y.ESTADO);if(y['DIAS ACUMULADOS DEL PROCESO'])y['DIAS ACUMULADOS DEL PROCESO']=Number(y['DIAS ACUMULADOS DEL PROCESO'])||0;return y}
function employeeKey(x){return norm(x.DOCUMENTO)}
async function runConcurrent(rows,worker,limit=12){
 const results=[];
 for(let i=0;i<rows.length;i+=limit){
  const batch=rows.slice(i,i+limit);
  results.push(...await Promise.all(batch.map(worker)));
 }
 return results;
}
async function confirmImport(){
 if(state.importInProgress)return;
 try{
  state.importInProgress=true;
  toast('Procesando importación… no cierres esta ventana');
  if(cloudSession){
   const [freshCases,freshEmployees,freshDuplicates]=await Promise.all([cloudAll('cases'),cloudAll('employees'),cloudAll('duplicateReviews')]);
   if(state.importType==='employees')state.employees=freshEmployees;
   else {state.cases=freshCases;state.duplicateReviews=freshDuplicates}
  }
  const accepted=state.importRows.filter(x=>x._importStatus==='ok'||x._importStatus==='update');
  const good=accepted.map(({_importStatus,...r})=>state.importType==='employees'?cleanEmployee(r):cleanCase(r));
  const dups=state.importRows.filter(x=>x._importStatus==='duplicate-review').map(({_importStatus,...r})=>state.importType==='employees'?cleanEmployee(r):cleanCase(r));
  if(!accepted.length){toast('No hay registros válidos para importar');return}
  if(!confirm(`La carga contiene ${good.length} registros válidos: ${state.importMeta?.updates||0} se actualizarán y ${good.length-(state.importMeta?.updates||0)} se agregarán. Los demás datos existentes se conservarán. ¿Deseas continuar?`))return;
 if(state.importType==='employees'){
  const existingByKey=new Map(state.employees.map(x=>[employeeKey(x),x]));
  let updated=0,added=0;
  await runConcurrent(good,async incoming=>{const old=existingByKey.get(employeeKey(incoming));if(old){await put('employees',{...old,...incoming,_id:old._id});updated++}else{await add('employees',incoming);added++}});
  toast(`${fmt(good.length)} empleados procesados: ${fmt(updated)} actualizados y ${fmt(added)} nuevos`)
 }else if(state.importType==='cases'){
  let next=Number(nextCaseId(state.cases)),updated=0,added=0;
  const existingByKey=new Map(state.cases.map(x=>[caseImportKey(x),x]));
  await runConcurrent(good,async x=>{const old=existingByKey.get(caseImportKey(x));if(old){await put('cases',{...mergeImportedCase(old,x),_id:old._id});updated++}else{if(!String(x.ITEM||'').trim())x.ITEM=String(next++);await add('cases',x);added++}});
  for(const x of dups){if(!String(x.ITEM||'').trim())x.ITEM=String(next++);}
  if(dups.length)await bulkAdd('duplicateReviews',dups.map(x=>{const copy={...x,reviewStatus:'PENDIENTE',detectedAt:todayISO(),detectedBy:state.currentEditor};delete copy._id;return copy}));
  toast(`${fmt(good.length)} casos procesados: ${fmt(updated)} actualizados y ${fmt(added)} nuevos${dups.length?` · ${fmt(dups.length)} duplicados en revisión`:''}`)}
  state.importRows=[];state.importMeta=null;await refresh()
 }catch(error){console.error('Error al confirmar la importación:',error);toast(`No se pudo completar la carga: ${error.message||'error desconocido'}`)}
 finally{state.importInProgress=false}
}
function downloadTemplate(cols,name,sample={}){ensureXLSX().then(()=>{const data=[Object.fromEntries(cols.map(k=>[k,sample[k]??'']))];const ws=XLSX.utils.json_to_sheet(data,{header:cols});ws['!cols']=cols.map(k=>({wch:Math.min(Math.max(k.length+3,14),34)}));const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'CARGA');const inst=[['INSTRUCCIONES'],['Complete la fila 2 y conserve exactamente los encabezados.'],['Las fechas deben diligenciarse como DD/MM/AAAA.'],['No elimine columnas obligatorias.']];XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(inst),'INSTRUCCIONES');XLSX.writeFile(wb,`${name}.xlsx`);toast('Formato descargado')}).catch(e=>toast(e.message))}
function downloadEmployeeTemplate(){downloadTemplate(EMP_FIELDS,'FORMATO_CARGA_EMPLEADOS_MINEX',{'TIPO DOCUMENTO':'CC','EMPRESA CONTRATO':'MX','DOCUMENTO':'123456789','NOMBRE DEL EMPLEADO':'EJEMPLO','FECHA ANTIGÜEDAD':'01/01/2025','ULTIMA FECHA INGRESO':'01/01/2025'})}
async function downloadCaseTemplate(){
 try{
  const bytes=await caseTemplateBytes();
  const blob=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='FORMATO_CARGA_CASOS_RELACIONES_LABORALES.xlsx';
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  toast('Formato oficial de casos descargado');
 }catch(e){console.error(e);toast('No se pudo descargar el formato oficial: '+e.message)}
}
function toggleDuplicateSelection(id,checked){checked?state.selectedDuplicates.add(id):state.selectedDuplicates.delete(id);duplicateReviewPage()}
function toggleAllDuplicates(checked){(state.duplicateReviews||[]).forEach(x=>checked?state.selectedDuplicates.add(x._id):state.selectedDuplicates.delete(x._id));duplicateReviewPage()}
function selectedDuplicateRows(){return (state.duplicateReviews||[]).filter(x=>state.selectedDuplicates.has(x._id))}
function exportSelectedDuplicates(){const rows=selectedDuplicateRows();if(!rows.length)return toast('Selecciona al menos un duplicado');exportCasesOfficial(rows,'DUPLICADOS_EN_REVISION_MINEX')}
async function deleteSelectedDuplicates(){const rows=selectedDuplicateRows();if(!rows.length)return toast('Selecciona al menos un duplicado');if(!confirm(`¿Eliminar ${rows.length} duplicado(s) de la bandeja de revisión?`))return;await bulkDelete('duplicateReviews',rows.map(x=>x._id));state.selectedDuplicates.clear();toast(`${rows.length} duplicado(s) eliminados`);await refresh()}
async function deleteDuplicate(id){if(!confirm('¿Eliminar este registro de la bandeja de revisión?'))return;await del('duplicateReviews',id);toast('Duplicado eliminado');await refresh()}
function editDuplicate(id){const x=state.duplicateReviews.find(y=>y._id===id);if(!x)return;openCase({...x,_id:undefined,_reviewId:id})}
async function approveDuplicate(id){const x=state.duplicateReviews.find(y=>y._id===id);if(!x)return;if(!confirm(`¿Incorporar el caso ${x.ITEM||x._id} a la base maestra?`))return;const d={...x};delete d._id;delete d.reviewStatus;delete d.detectedAt;delete d.detectedBy;delete d._reviewId;if(!String(d.ITEM||'').trim())d.ITEM=nextCaseId(state.cases);await add('cases',cleanCase(d));await del('duplicateReviews',id);toast('Caso incorporado a la base maestra');await refresh()}
function duplicateReviewPage(){const rows=state.duplicateReviews||[];layout(header('Revisión de duplicados','Casos detectados como potencialmente duplicados durante una carga',`<button class="btn" onclick="exportSelectedDuplicates()">⇩ Exportar seleccionados</button><button class="btn danger-outline" onclick="deleteSelectedDuplicates()">🗑 Borrar seleccionados</button><button class="btn" onclick="go('upload')">⇧ Nueva carga</button>`)+`<section class="panel"><div class="panel-head"><div><h2>${fmt(rows.length)} casos pendientes de revisión</h2><p>Revisa cada registro antes de incorporarlo a la base maestra.</p></div></div>${rows.length?`<div class="table-wrap"><table class="table wide-table"><thead><tr><th class="select-col"><input type="checkbox" title="Seleccionar todos" onchange="toggleAllDuplicates(this.checked)"></th><th>ID</th><th>Fecha</th><th>Requerimiento</th><th>Empresa</th><th>Área</th><th>Empleado</th><th>Detectado por</th><th>Acciones</th></tr></thead><tbody>${rows.map(x=>`<tr><td class="select-col"><input type="checkbox" ${state.selectedDuplicates.has(x._id)?'checked':''} onchange="toggleDuplicateSelection(${x._id},this.checked)"></td><td>${esc(x.ITEM||x._id)}</td><td>${formatDate(x.FECHA)}</td><td>${esc(x.REQUERIMIENTO)}</td><td>${esc(x.EMP)}</td><td>${esc(x['ÁREA'])}</td><td>${esc(x['EMPLEADO / EMPRESA'])}</td><td>${esc(x.detectedBy||'')}</td><td><button class="icon-btn" onclick="editDuplicate(${x._id})">✎</button><button class="icon-btn danger-icon" onclick="deleteDuplicate(${x._id})">⌫</button><button class="btn mini" onclick="approveDuplicate(${x._id})">✓ Incorporar</button></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">No hay duplicados pendientes de revisión.</div>'}</section>`)}
function filteredReportCases(){
 const f=state.reportFilters||{},signature=JSON.stringify(f);if(filteredReportCache.source===state.cases&&filteredReportCache.signature===signature)return filteredReportCache.rows;let rows=[...state.cases];
 if(f.EMP) rows=rows.filter(x=>norm(x.EMP)===norm(f.EMP));
 if(f['ÁREA']) rows=rows.filter(x=>norm(x['ÁREA'])===norm(f['ÁREA']));
 if(f.REQUERIMIENTO) rows=rows.filter(x=>norm(x.REQUERIMIENTO)===norm(f.REQUERIMIENTO));
 if(f.ESTADO) rows=rows.filter(x=>statusText(x.ESTADO)===f.ESTADO);
 if(f.MES) rows=rows.filter(x=>norm(monthName(x.MES))===norm(f.MES));
 if(f.FROM) rows=rows.filter(x=>parseDateValue(x.FECHA)>=f.FROM);
 if(f.TO) rows=rows.filter(x=>parseDateValue(x.FECHA)<=f.TO);
 filteredReportCache={source:state.cases,signature,rows};return rows;
}
function metricsForRows(cs){const today=todayISO(),cached=metricsCache.get(cs);if(cached?.today===today)return cached.value;const end=weekFriday(today);let closed=0,overdue=0,todayN=0,weekN=0,sumDays=0;for(const x of cs){const isClosed=statusText(x.ESTADO)==='CERRADO',date=x['FECHA DE SEGUIMIENTO'];if(isClosed)closed++;else{if(date&&date<today)overdue++;if(date===today)todayN++;if(date>today&&date<=end)weekN++}sumDays+=Number(x['DIAS ACUMULADOS DEL PROCESO'])||0}const total=cs.length,value={total,closed,open:total-closed,overdue,todayN,weekN,avg:total?Math.round(sumDays/total):0,rate:total?Math.round(closed/total*100):0};metricsCache.set(cs,{today,value});return value}
function reportsPage(){
 const rows=filteredReportCases(),m=metricsForRows(rows),areaRows=groupStats('ÁREA',rows),empRows=groupStats('EMP',rows),reqRows=groupStats('REQUERIMIENTO',rows),respRows=groupStats('PENDIENTE POR',rows),monthRows=groupStats('MES',rows);
 const noDetail=rows.filter(x=>!String(x['DETALLE DE LA SOLICITUD']||'').trim()).length;
 const noFollow=rows.filter(x=>statusText(x.ESTADO)!=='CERRADO'&&!x['FECHA DE SEGUIMIENTO']).length;
 const dup=duplicateReport(rows,caseDuplicateKey).length;
 const topArea=areaRows[0],topReq=reqRows[0],topEmp=empRows[0];
 const months=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
 layout(header('Informes y análisis estadístico','Centro de análisis de Relaciones Laborales: indicadores, distribución, calidad y reportes descargables',`<button class="btn" onclick="printReport()">▣ Imprimir / PDF</button><button class="btn primary" onclick="exportAllReports()">⇩ Excel consolidado</button>`)+
 `<section class="filter-card report-filter-card"><div class="filter-card-head"><div class="filter-title"><span class="filter-icon">▦</span><div><strong>Filtros del análisis</strong><small>Todos los indicadores y reportes de esta página respetan estos filtros</small></div></div><button class="link-btn" onclick="state.reportFilters={};reportsPage()">↺ Limpiar</button></div><div class="filter-groups"><div class="filter-group"><div class="group-title blue">▦ Organización</div>${selectReportFilter('EMP','Empresa',unique('EMP'),state.reportFilters.EMP)}${selectReportFilter('ÁREA','Área',unique('ÁREA'),state.reportFilters['ÁREA'])}</div><div class="filter-group"><div class="group-title purple">▤ Gestión</div>${selectReportFilter('REQUERIMIENTO','Requerimiento',unique('REQUERIMIENTO'),state.reportFilters.REQUERIMIENTO)}${selectReportFilter('ESTADO','Estado',['CERRADO','EN SEGUIMIENTO'],state.reportFilters.ESTADO)}</div><div class="filter-group"><div class="group-title green">◷ Periodo</div>${selectReportFilter('MES','Mes',months,state.reportFilters.MES)}${dateReportFilter('FROM','Desde',state.reportFilters.FROM)}${dateReportFilter('TO','Hasta',state.reportFilters.TO)}</div></div><div class="filter-foot"><strong>${fmt(rows.length)} casos incluidos en el análisis</strong></div></section>`+
 `<div class="report-kpis report-kpis-v2"><div><span>Casos</span><strong>${fmt(m.total)}</strong><small>Según filtros</small></div><div><span>% de cierre</span><strong>${m.rate}%</strong><small>${fmt(m.closed)} cerrados</small></div><div><span>En seguimiento</span><strong>${fmt(m.open)}</strong><small>Gestión activa</small></div><div><span>Vencidos</span><strong>${fmt(m.overdue)}</strong><small>Atención prioritaria</small></div><div><span>Promedio días</span><strong>${fmt(m.avg)}</strong><small>Días acumulados</small></div><div><span>Esta semana</span><strong>${fmt(m.weekN)}</strong><small>Seguimientos próximos</small></div></div>`+
 `<div class="insight-strip report-insights"><div><span>Área con mayor volumen</span><strong>${esc(topArea?.name||'—')}</strong><small>${fmt(topArea?.count||0)} casos</small></div><div><span>Requerimiento principal</span><strong>${esc(topReq?.name||'—')}</strong><small>${fmt(topReq?.count||0)} casos</small></div><div><span>Empresa con mayor gestión</span><strong>${esc(topEmp?.name||'—')}</strong><small>${fmt(topEmp?.count||0)} casos</small></div><div><span>Casos sin seguimiento</span><strong>${fmt(noFollow)}</strong><small>Abiertos sin programación</small></div></div>`+
 `<div class="report-grid report-grid-v2">${reportCardData('Área',areaRows,'ÁREA')}${reportCardData('Empresa',empRows,'EMP')}${reportCardData('Requerimiento',reqRows,'REQUERIMIENTO')}${reportCardData('Responsable',respRows,'PENDIENTE POR')}${reportCardData('Mes',monthRows,'MES')}</div>`+
 `<div class="dash-grid"><section class="panel"><div class="panel-head"><div><h2>Distribución por estado</h2><p>Estado de los casos incluidos.</p></div></div><div class="stat-bars"><div><span>Cerrados</span><strong>${fmt(m.closed)} · ${m.rate}%</strong><i><b style="width:${m.rate}%"></b></i></div><div><span>En seguimiento</span><strong>${fmt(m.open)} · ${100-m.rate}%</strong><i><b class="amber-bar" style="width:${100-m.rate}%"></b></i></div></div></section><section class="panel"><div class="panel-head"><div><h2>Calidad de información</h2><p>Indicadores para depuración.</p></div></div><div class="quality-list"><div><span>Posibles duplicados</span><strong>${fmt(dup)}</strong></div><div><span>Sin detalle de solicitud</span><strong>${fmt(noDetail)}</strong></div><div><span>Sin fecha de seguimiento</span><strong>${fmt(noFollow)}</strong></div><div><span>Sin responsable</span><strong>${fmt(rows.filter(x=>!x['PENDIENTE POR']).length)}</strong></div></div></section></div>`+
 `<section class="panel report-detail"><div class="panel-head"><div><h2>Análisis por área</h2><p>Volumen, cierres, seguimiento, vencimientos y porcentaje de cierre.</p></div><button class="btn" onclick="exportGroupedReport('ÁREA')">⇩ Descargar</button></div>${reportDetailTable(areaRows)}</section>`+
 `<section class="panel report-detail"><div class="panel-head"><div><h2>Comportamiento mensual</h2><p>Distribución de casos por mes.</p></div><button class="btn" onclick="exportGroupedReport('MES')">⇩ Descargar</button></div>${reportDetailTable(monthRows)}</section>`+
 `<section class="panel report-detail"><div class="panel-head"><div><h2>Análisis por requerimiento</h2><p>Demanda de gestión y porcentaje de cierre.</p></div><button class="btn" onclick="exportGroupedReport('REQUERIMIENTO')">⇩ Descargar</button></div>${reportDetailTable(reqRows)}</section>`
 )
}
function selectReportFilter(k,l,vals,selected=''){return `<div class="f-field"><label>${l}</label><select onchange="state.reportFilters['${k}']=this.value;reportsPage()">${opts(vals,selected)}</select></div>`}
function dateReportFilter(k,l,v=''){return `<div class="f-field"><label>${l}</label><input type="date" value="${esc(v||'')}" onchange="state.reportFilters['${k}']=this.value;reportsPage()"></div>`}
function groupStats(group,source=state.cases){const today=todayISO();let cache=groupStatsCache.get(source);if(!cache){cache=new Map();groupStatsCache.set(source,cache)}const key=`${group}|${today}`;if(cache.has(key))return cache.get(key);const map={};source.forEach(x=>{const k=group==='MES'?monthName(x[group]):(x[group]||'Sin dato');if(!map[k])map[k]={count:0,closed:0,open:0,overdue:0};map[k].count++;if(statusText(x.ESTADO)==='CERRADO')map[k].closed++;else map[k].open++;if(statusText(x.ESTADO)!=='CERRADO'&&x['FECHA DE SEGUIMIENTO']&&x['FECHA DE SEGUIMIENTO']<today)map[k].overdue++});const result=Object.entries(map).map(([name,v])=>({name,...v,rate:v.count?Math.round(v.closed/v.count*100):0})).sort((a,b)=>b.count-a.count);cache.set(key,result);return result}
function reportCardData(title,rows,group){return `<section class="panel report-card"><div class="panel-head"><div><h2>Por ${esc(title)}</h2><p>${fmt(rows.reduce((a,x)=>a+x.count,0))} casos</p></div><button class="link-btn" onclick="exportGroupedReport('${esc(group)}')">⇩ Excel</button></div><div class="report-list enhanced">${rows.slice(0,12).map(x=>`<div class="report-row"><div class="report-row-main"><span>${esc(x.name)}</span><small>${x.closed} cerrados · ${x.open} en seguimiento · ${x.overdue} vencidos · ${x.rate}% cierre</small></div><div class="bar"><i style="width:${Math.round(x.count/(rows[0]?.count||1)*100)}%"></i></div><strong>${fmt(x.count)}</strong></div>`).join('')}</div></section>`}
function reportDetailTable(rows){return `<div class="table-wrap"><table class="table"><thead><tr><th>Área</th><th>Casos</th><th>Cerrados</th><th>En seguimiento</th><th>Vencidos</th><th>% cierre</th></tr></thead><tbody>${rows.map(x=>`<tr><td><strong>${esc(x.name)}</strong></td><td>${fmt(x.count)}</td><td>${fmt(x.closed)}</td><td>${fmt(x.open)}</td><td>${fmt(x.overdue)}</td><td>${x.rate}%</td></tr>`).join('')}</tbody></table></div>`}
function reportCard(group){const map={};state.cases.forEach(x=>{const k=group==='MES'?monthName(x[group]):(x[group]||'Sin dato');map[k]=(map[k]||0)+1});const arr=Object.entries(map).sort((a,b)=>b[1]-a[1]);return `<section class="panel report-card"><div class="panel-head"><div><h2>Por ${group.toLowerCase()}</h2><p>${fmt(arr.reduce((a,x)=>a+x[1],0))} registros</p></div><button class="link-btn" onclick="exportGroupedReport('${esc(group)}')">⇩ Excel</button></div><div class="report-list">${arr.slice(0,12).map(([k,v])=>`<div><span>${esc(k)}</span><div class="bar"><i style="width:${Math.round(v/(arr[0]?.[1]||1)*100)}%"></i></div><strong>${fmt(v)}</strong></div>`).join('')}</div></section>`}
async function exportAllReports(){
 try{await ensureXLSX()}catch(e){return toast(e.message)}
 const wb=XLSX.utils.book_new(); const source=filteredReportCases();
 const groups=['ÁREA','EMP','REQUERIMIENTO','PENDIENTE POR','MES'];
 for(const g of groups){const rows=groupStats(g,source).map(x=>({CATEGORIA:x.name,CASOS:x.count,CERRADOS:x.closed,EN_SEGUIMIENTO:x.open,VENCIDOS:x.overdue,PORCENTAJE_CIERRE:x.rate}));XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),safeSheet(g))}
 const m=calcMetrics();
 const resumen=[
  {INDICADOR:'Casos totales',VALOR:m.total},
  {INDICADOR:'Casos cerrados',VALOR:m.closed},
  {INDICADOR:'Casos en seguimiento',VALOR:m.open},
  {INDICADOR:'Porcentaje de cierre',VALOR:m.rate+'%'},
  {INDICADOR:'Casos vencidos',VALOR:m.overdue},
  {INDICADOR:'Vencen hoy',VALOR:m.todayN},
  {INDICADOR:'Esta semana',VALOR:m.weekN},
  {INDICADOR:'Promedio días',VALOR:m.avg}
 ];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(resumen),'RESUMEN');
 XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rowsForExport(source,CASE_FIELDS)),'DETALLE CASOS');
 XLSX.writeFile(wb,'INFORME_ESTADISTICO_RELACIONES_LABORALES.xlsx');toast('Informe estadístico consolidado descargado')
}
function exportGroupedReport(g){const rows=groupStats(g,filteredReportCases()).map(x=>({CATEGORIA:x.name,CASOS:x.count,CERRADOS:x.closed,EN_SEGUIMIENTO:x.open,VENCIDOS:x.overdue,PORCENTAJE_CIERRE:x.rate}));downloadRows(rows,'INFORME_'+safeSheet(g))}
function safeSheet(s){return norm(s).replace(/[^A-Z0-9]/g,'_').slice(0,28)||'REPORTE'}
function printReport(){window.print()}
function exportPage(){layout(header('Exportar','Descarga controlada de información, reportes y datos operativos')+`<div class="export-grid"><section class="panel export-card"><span class="export-icon">▤</span><h2>Casos</h2><p>Base completa o filtrada desde el módulo Casos.</p><button class="btn primary" onclick="exportCasesFiltered()">Descargar casos</button></section><section class="panel export-card"><span class="export-icon">♙</span><h2>Empleados</h2><p>Base administrativa organizada.</p><button class="btn primary" onclick="downloadRows(state.employees,'EMPLEADOS')">Descargar empleados</button></section><section class="panel export-card"><span class="export-icon">◫</span><h2>Informes</h2><p>Resumen por área, empresa, requerimiento y responsables.</p><button class="btn primary" onclick="exportAllReports()">Descargar informe</button></section></div>`)}
function pickForExport(x,cols){const o={};for(const k of cols){let v=x[k]??'';if(DATE_FIELDS.includes(k))v=parseDateValue(v)?formatDate(v):'';if(k==='ESTADO')v=statusText(v);if(['VISIBLE_DASH','MATERNIDAD_DASH'].includes(k))v=statusText(v);o[k]=v}return o}
function rowsForExport(rows,cols){return rows.map(x=>pickForExport(x,cols))}
async function downloadRows(rows,name){if(!rows?.length){toast('No hay datos para exportar');return}try{await ensureXLSX()}catch(e){return toast(e.message)}const cols=[...new Set(rows.flatMap(x=>Object.keys(x)).filter(k=>k!=='_id'))];const data=rowsForExport(rows,cols);const wb=XLSX.utils.book_new(),ws=XLSX.utils.json_to_sheet(data,{header:cols});XLSX.utils.book_append_sheet(wb,ws,'DATOS');XLSX.writeFile(wb,`${name}.xlsx`);toast('Archivo descargado')}
function exportCSV(rows){if(!rows.length){toast('No hay datos');return}const cols=[...new Set(rows.flatMap(x=>Object.keys(x)))];const lines=[cols.join(';'),...rows.map(r=>cols.map(c=>'"'+String(r[c]??'').replace(/"/g,'""')+'"').join(';'))];const blob=new Blob(['\ufeff'+lines.join('\n')],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='MINEX_EXPORT.csv';a.click();URL.revokeObjectURL(a.href)}
async function ensureExcelJS(){
 if(window.ExcelJS)return window.ExcelJS;
 window.__exceljs=window.__exceljs||{promise:null};
 return loadScriptOnce('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js','ExcelJS',window.__exceljs);
}
function excelExportValue(v,key){
 if(v==null||v==='')return null;
 if(DATE_FIELDS.includes(key)){const d=parseDateValue(v);return d||null;}
 if(key==='CEDULA'){const n=String(v).trim();return /^\d+$/.test(n)?Number(n):n;}
 if(key==='DIAS ACUMULADOS DEL PROCESO')return Number(v)||0;
 if(key==='ESTADO')return statusText(v);
 return v;
}
function excelColName(n){let s='';while(n>0){const r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26)}return s}
function xmlText(s){return String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')}
function excelDateSerial(iso){if(!iso)return null;const m=String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!m)return null;const d=Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3]));return Math.round((d-Date.UTC(1899,11,30))/86400000)}
/* ===== V26.2 · Exportación de casos en el formato oficial (VOLUMETRIAS / Tabla1) ===== */
const MESES_ES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
function xmlEsc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
function xmlClean(s){return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'')}
function replaceFormulaRow(formula,rowNum){return String(formula||'').replace(/\b([A-Z]{1,3})(\d+)\b/g,(m,col)=>`${col}${rowNum}`)}
function toExcelSerial(v){
 if(v===null||v===undefined||v==='')return null;
 if(typeof v==='number')return Number.isFinite(v)?v:null;
 const s=String(v).trim();let y,mo,d,m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);
 if(m){y=+m[1];mo=+m[2];d=+m[3]}else{m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);if(!m)return null;d=+m[1];mo=+m[2];y=+m[3]}
 return Math.round((Date.UTC(y,mo-1,d)-Date.UTC(1899,11,30))/86400000);
}
function serialToDate(n){return new Date(Date.UTC(1899,11,30)+n*86400000)}
function networkDays(a,b){const start=serialToDate(a),end=serialToDate(b);if(!start||!end)return 0;const iso=d=>`${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`;return businessDaysAfter(iso(start),iso(end))}
function ensureJSZip(){
 if(window.JSZip)return Promise.resolve(window.JSZip);
 if(jszipLoader)return jszipLoader;
 const urls=['./jszip.min.js','./jszip_min.js','https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js','https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'];
 jszipLoader=(async()=>{
  for(const u of urls){try{await loadScriptOnce(u,'JSZip',{promise:null});if(window.JSZip)return window.JSZip}catch(e){console.warn('JSZip no disponible en',u)}}
  jszipLoader=null;throw new Error('No se pudo cargar JSZip. Publica jszip.min.js junto a index.html.');
 })();
 return jszipLoader;
}
function b64ToBytes(b64){const bin=atob(b64),bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);return bytes}
async function caseTemplateBytes(){
 if(!window.MINEX_CASE_TEMPLATE_BASE64){
  try{await loadScriptOnce(`./case_template_base64.js?v=${APP_VERSION}`,'MINEX_CASE_TEMPLATE_BASE64',{promise:null})}catch(e){console.warn('Plantilla embebida no disponible:',e.message)}
 }
 if(window.MINEX_CASE_TEMPLATE_BASE64)return b64ToBytes(window.MINEX_CASE_TEMPLATE_BASE64);
 for(const url of ['./assets/FORMATO_CARGA_CASOS_RELACIONES_LABORALES.xlsx']){
  try{const r=await fetch(url,{cache:'no-store'});if(r.ok){const buf=await r.arrayBuffer();if(buf.byteLength)return new Uint8Array(buf)}}catch(e){}
 }
 throw new Error('No se encontró la plantilla oficial (case_template_base64.js).');
}
function saveBlob(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
const XLSX_MIME='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
async function exportCasesOfficial(rows,baseName){
 if(!rows||!rows.length)return toast('No hay casos para exportar');
 try{
  await ensureJSZip();
  const zip=await JSZip.loadAsync(await caseTemplateBytes());
  const sheetFile=zip.file('xl/worksheets/sheet1.xml'),tableFile=zip.file('xl/tables/table1.xml');
  if(!sheetFile||!tableFile)throw new Error('La plantilla no tiene la estructura esperada (hoja VOLUMETRIAS / Tabla1)');
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const xml=await sheetFile.async('string');
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.getElementsByTagName('parsererror').length)throw new Error('XML de la plantilla inválido');
  // textos compartidos (encabezados)
  let shared=[];const ssFile=zip.file('xl/sharedStrings.xml');
  if(ssFile){const ssDoc=new DOMParser().parseFromString(await ssFile.async('string'),'application/xml');shared=Array.from(ssDoc.getElementsByTagNameNS(ns,'si')).map(si=>Array.from(si.getElementsByTagNameNS(ns,'t')).map(t=>t.textContent).join(''))}
  const cellText=c=>{const t=c.getAttribute('t');if(t==='s'){const v=c.getElementsByTagNameNS(ns,'v')[0];return v?shared[Number(v.textContent)]:''}const is=c.getElementsByTagNameNS(ns,'is')[0];if(is)return Array.from(is.getElementsByTagNameNS(ns,'t')).map(x=>x.textContent).join('');const v=c.getElementsByTagNameNS(ns,'v')[0];return v?v.textContent:''};
  const rowNodes=Array.from(doc.getElementsByTagNameNS(ns,'row'));
  const headerRow=rowNodes.find(r=>r.getAttribute('r')==='1'),blueprint=rowNodes.find(r=>r.getAttribute('r')==='2');
  if(!headerRow||!blueprint)throw new Error('La plantilla no contiene encabezados y fila modelo');
  const keyByCol={};Array.from(headerRow.getElementsByTagNameNS(ns,'c')).forEach(c=>{const col=(c.getAttribute('r')||'').replace(/\d+/g,'');if(col)keyByCol[col]=String(cellText(c)).trim()});
  const cols=Array.from(blueprint.getElementsByTagNameNS(ns,'c')).map(c=>{const col=(c.getAttribute('r')||'').replace(/\d+/g,'');const f=c.getElementsByTagNameNS(ns,'f')[0];return{col,key:keyByCol[col]||'',style:c.getAttribute('s'),formula:f?f.textContent:null}});
  // anchos de columna para estimar alto de fila
  const colIdx=s=>s.split('').reduce((a,ch)=>a*26+ch.charCodeAt(0)-64,0);
  const widths={};Array.from(doc.getElementsByTagNameNS(ns,'col')).forEach(c=>{for(let i=+c.getAttribute('min');i<=+c.getAttribute('max');i++)widths[i]=parseFloat(c.getAttribute('width'))||13});
  const baseHt=parseFloat(blueprint.getAttribute('ht'))||40.5;
  const header1=new XMLSerializer().serializeToString(headerRow).replace(/ xmlns(:[a-z0-9]+)?="[^"]*"/g,'');
  const today=toExcelSerial(todayISO());
  const rowsXml=rows.map((item,idx)=>{
   const n=idx+2;
   const fecha=toExcelSerial(item['FECHA']),cierre=toExcelSerial(item['FECHA DE CIERRE']);
   const text=(k)=>item[k]===null||item[k]===undefined?'':String(item[k]);
   let maxLines=1;
   const cells=cols.map(({col,key,style,formula})=>{
    const ref=`${col}${n}`,s=style!==null?` s="${style}"`:'';
    if(formula!==null){
     const f=xmlEsc(replaceFormulaRow(formula,n));let val='',str=true;
     switch(key){
      case'ITEM':val=n-1;str=false;break;
      case'MES':val=fecha!==null?MESES_ES[serialToDate(fecha).getUTCMonth()].toUpperCase():'';break;
      case'MES CIERRE':val=cierre?MESES_ES[serialToDate(cierre).getUTCMonth()]:'';break;
      case'DIAS ACUMULADOS DEL PROCESO':val=fecha!==null?networkDays(fecha,cierre||today):0;str=false;break;
      case'ESTADO':val=cierre?'CERRADO':'EN SEGUIMIENTO';break;
      case'VISIBLE_DASH':val=1;str=false;break;
      case'MATERNIDAD_DASH':val=(text('REQUERIMIENTO')==='Fueros laborales'&&/MATERNIDAD|EMBARAZO|LACTANCIA|LICENCIA/i.test(text('DETALLE DE LA SOLICITUD')))?1:0;str=false;break;
      default:return `<c r="${ref}"${s}><f>${f}</f></c>`;
     }
     return `<c r="${ref}"${s}${str?' t="str"':''}><f>${f}</f><v>${xmlEsc(val)}</v></c>`;
    }
    let v=item[key];
    if(DATE_FIELDS.includes(key)){const d=toExcelSerial(v);if(d!==null)return `<c r="${ref}"${s}><v>${d}</v></c>`}
    if(v===null||v===undefined||v==='')return `<c r="${ref}"${s}/>`;
    if(key==='CEDULA'&&/^\d{1,15}$/.test(String(v).trim()))return `<c r="${ref}"${s}><v>${String(v).trim()}</v></c>`;
    if(typeof v==='number'&&Number.isFinite(v))return `<c r="${ref}"${s}><v>${v}</v></c>`;
    let t=xmlClean(String(v));if(t.length>32000)t=t.slice(0,32000);
    const w=Math.max((widths[colIdx(col)]||13)-2,6);
    maxLines=Math.max(maxLines,t.split('\n').reduce((a,l)=>a+Math.max(1,Math.ceil(l.length/w)),0));
    return `<c r="${ref}"${s} t="inlineStr"><is><t${/^\s|\s$|\n/.test(t)?' xml:space="preserve"':''}>${xmlEsc(t)}</t></is></c>`;
   }).join('');
   const ht=Math.min(409,Math.max(baseHt,maxLines*14));
   return `<row r="${n}" spans="1:${cols.length}" ht="${ht}" customHeight="1">${cells}</row>`;
  }).join('');
  const lastRow=rows.length+1,lastCol=cols[cols.length-1].col;
  let out=xml.replace(/<sheetData>[\s\S]*<\/sheetData>/,()=>`<sheetData>${header1}${rowsXml}</sheetData>`);
  out=out.replace(/<dimension ref="[^"]*"\/>/,()=>`<dimension ref="A1:${lastCol}${lastRow}"/>`);
  zip.file('xl/worksheets/sheet1.xml',out);
  // Tabla1 y su autofiltro cubren exactamente los casos exportados
  let tableXml=await tableFile.async('string');
  tableXml=tableXml.replace(/ref="A1:([A-Z]+)\d+"/g,(m,c)=>`ref="A1:${c}${lastRow}"`);
  zip.file('xl/tables/table1.xml',tableXml);
  // Sin calcChain (quedaría desactualizado y Excel marcaría el archivo como dañado)
  if(zip.file('xl/calcChain.xml')){
   zip.remove('xl/calcChain.xml');
   const ct=zip.file('[Content_Types].xml');if(ct)zip.file('[Content_Types].xml',(await ct.async('string')).replace(/<Override PartName="\/xl\/calcChain\.xml"[^>]*\/>/,''));
   const rel=zip.file('xl/_rels/workbook.xml.rels');if(rel)zip.file('xl/_rels/workbook.xml.rels',(await rel.async('string')).replace(/<Relationship [^>]*calcChain[^>]*\/>/,''));
  }
  // Recalcular al abrir
  const wbFile=zip.file('xl/workbook.xml');
  if(wbFile){let w=await wbFile.async('string');if(!/fullCalcOnLoad/.test(w)){w=/<calcPr\b/.test(w)?w.replace(/<calcPr([^>]*?)\/>/,'<calcPr$1 fullCalcOnLoad="1"/>'):w.replace('</workbook>','<calcPr fullCalcOnLoad="1"/></workbook>')}zip.file('xl/workbook.xml',w)}
  const blob=await zip.generateAsync({type:'blob',mimeType:XLSX_MIME,compression:'DEFLATE',compressionOptions:{level:6}});
  saveBlob(blob,`${baseName}_${todayISO().replace(/-/g,'')}.xlsx`);
  toast(`Descarga lista · ${fmt(rows.length)} casos en formato oficial`);
 }catch(e){console.error(e);toast('No se pudo generar la descarga de casos: '+e.message)}
}
function exportCasesFiltered(){return exportCasesOfficial(filteredCases(),'CASOS_RELACIONES_LABORALES')}
function exportVolFiltered(){downloadRows(rowsForVolExport(),'VOLUMETRIAS_FILTRADAS_MINEX')}
function toggleEmployeeSelection(id,checked){checked?state.selectedEmployees.add(id):state.selectedEmployees.delete(id);updateEmployeeResults()}
function toggleAllEmployees(checked){employeeRows().forEach(x=>checked?state.selectedEmployees.add(x._id):state.selectedEmployees.delete(x._id));updateEmployeeResults()}
function selectedEmployeeRows(){return state.employees.filter(x=>state.selectedEmployees.has(x._id))}
function exportSelectedEmployees(){const rows=selectedEmployeeRows();if(!rows.length)return toast('Selecciona al menos un empleado');downloadRows(rows,'EMPLEADOS_SELECCIONADOS')}
async function deleteSelectedEmployees(){const rows=selectedEmployeeRows();if(!rows.length)return toast('Selecciona al menos un empleado');if(!confirm(`¿Eliminar ${rows.length} empleado(s) seleccionado(s)?`))return;await bulkDelete('employees',rows.map(x=>x._id));state.selectedEmployees.clear();toast(`${rows.length} empleado(s) eliminado(s)`);refresh()}

function employeeSearchText(x){let value=employeeSearchCache.get(x);if(value===undefined){value=Object.values(x).map(norm).join(' ');employeeSearchCache.set(x,value)}return value}
function employeeRows(){const q=norm(state.empSearch);return state.employees.filter(x=>(!state.empStatusFilter||norm(x['ESTADO DEL EMPLEADO']||'ACTIVO')===state.empStatusFilter)&&(!q||employeeSearchText(x).includes(q)))}
function employeesPage(){const rows=employeeRows();layout(header('Empleados','Base administrativa para autocompletar y mantener información · las cargas actualizan coincidencias y agregan nuevos registros',`<button class="btn" onclick="downloadEmployeeTemplate()">⇩ Formato</button><button class="btn" onclick="state.importType='employees';go('upload')">⇧ Importar</button><button class="btn" onclick="exportSelectedEmployees()">⇩ Seleccionados</button><button class="btn danger-outline" onclick="deleteSelectedEmployees()">🗑 Borrar seleccionados</button><button class="btn primary" onclick="openEmployee()">＋ Agregar empleado</button>`)+`<section class="panel"><div class="employee-toolbar"><div id="employeeCount"><strong>${fmt(rows.length)}</strong> empleados encontrados · ${fmt(state.employees.length)} en base</div><input value="${esc(state.empSearch)}" placeholder="Buscar por documento, nombre, cargo, empresa…" oninput="state.empSearch=this.value;state.employeesVisible=100;updateEmployeeResults()"><select onchange="state.empStatusFilter=this.value;state.employeesVisible=100;updateEmployeeResults()"><option value="">Todos los estados</option><option value="ACTIVO" ${state.empStatusFilter==='ACTIVO'?'selected':''}>Activos</option><option value="INACTIVO" ${state.empStatusFilter==='INACTIVO'?'selected':''}>Inactivos</option></select></div><div id="employeeResults">${employeesTable(rows)}</div></section>`)}
function updateEmployeeResults(){const count=document.getElementById('employeeCount'),box=document.getElementById('employeeResults');if(!count||!box)return;const rows=employeeRows();count.innerHTML=`<strong>${fmt(rows.length)}</strong> empleados encontrados · ${fmt(state.employees.length)} en base`;box.innerHTML=employeesTable(rows)}
function showMoreEmployees(){state.employeesVisible+=100;updateEmployeeResults()}
function employeesTable(rows){if(!rows.length)return '<div class="empty">No hay empleados.</div>';const cols=EMP_FIELDS,visible=Math.min(rows.length,state.employeesVisible);return `<div class="table-wrap employee-full-table"><table class="table wide-table"><thead><tr><th class="select-col"><input type="checkbox" title="Seleccionar todos" onchange="toggleAllEmployees(this.checked)"></th>${cols.map(k=>`<th>${esc(k)}</th>`).join('')}<th>ACCIONES</th></tr></thead><tbody>${rows.slice(0,visible).map(x=>`<tr><td class="select-col"><input type="checkbox" ${state.selectedEmployees.has(x._id)?'checked':''} onchange="toggleEmployeeSelection(${x._id},this.checked)"></td>${cols.map(k=>`<td>${DATE_FIELDS.includes(k)?esc(formatDate(x[k])):esc(x[k])}</td>`).join('')}<td><div class="row-actions"><button class="icon-btn" title="Editar empleado" onclick="openEmployee(${x._id})">✎</button><button class="icon-btn danger-icon" title="Eliminar empleado" onclick="deleteEmployee(${x._id})">⌫</button></div></td></tr>`).join('')}</tbody></table></div>${visible<rows.length?`<div class="case-pagination"><small>Mostrando ${fmt(visible)} de ${fmt(rows.length)} empleados</small><button class="btn" onclick="showMoreEmployees()">Mostrar 100 más</button></div>`:''}`}
function openEmployee(existing=null,onCreated=null){const x=existing||{};document.body.insertAdjacentHTML('beforeend',`<div class="modal-back" id="employeeModal"><div class="modal xwide"><div class="modal-head"><div><h2>${existing?'Editar empleado':'Agregar empleado'}</h2><p>La cédula/documento identifica un registro único.</p></div><button class="icon-btn" onclick="closeModal('employeeModal')">×</button></div><form id="employeeForm"><div class="formgrid">${EMP_FIELDS.map(k=>{const type=['FECHA ANTIGÜEDAD','ULTIMA FECHA INGRESO'].includes(k)?'date':'text';const val=['FECHA ANTIGÜEDAD','ULTIMA FECHA INGRESO'].includes(k)?parseDateValue(x[k]):x[k]??'';return k==='ESTADO DEL EMPLEADO'?`<div class="field"><label>Estado del empleado</label><select name="ESTADO DEL EMPLEADO"><option value="ACTIVO" ${norm(x[k]||'ACTIVO')==='ACTIVO'?'selected':''}>Activo</option><option value="INACTIVO" ${norm(x[k])==='INACTIVO'?'selected':''}>Inactivo</option></select></div>`:`<div class="field"><label>${esc(k)}</label><input type="${type}" name="${esc(k)}" value="${esc(val)}"></div>`}).join('')}</div><div class="modal-actions"><button type="button" class="btn" onclick="closeModal('employeeModal')">Cancelar</button><button class="btn primary">${existing?'Guardar cambios':'Crear empleado'}</button></div></form></div></div>`);document.getElementById('employeeForm').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target).entries());d.DOCUMENTO=String(d.DOCUMENTO||'').trim();if(!d.DOCUMENTO)return toast('El documento es obligatorio');for(const k of ['FECHA ANTIGÜEDAD','ULTIMA FECHA INGRESO'])d[k]=parseDateValue(d[k]);const dup=state.employees.find(y=>employeeKey(y)===employeeKey(d)&&(!existing||y._id!==existing._id));if(dup)return toast('Ya existe un empleado con ese documento');if(!d['NOMBRE DEL EMPLEADO']||!d['EMPRESA CONTRATO'])return toast('Nombre y empresa contrato son obligatorios');let saved;if(existing){saved={...existing,...d};await put('employees',saved)}else{saved=cleanEmployee(d);await add('employees',saved)}closeModal('employeeModal');toast(existing?'Empleado actualizado':'Empleado creado');await refresh();if(onCreated)onCreated(saved)}}
async function deleteEmployee(id){const x=state.employees.find(y=>y._id===id);if(x&&confirm(`¿Eliminar a ${x['NOMBRE DEL EMPLEADO']||x.DOCUMENTO}?`)){await del('employees',id);toast('Empleado eliminado');refresh()}}
function settingsPage(){
const dup=duplicateReport(state.cases,caseDuplicateKey), empDup=duplicateReport(state.employees,employeeKey);
layout(header('Configuración','Control de datos, calidad y almacenamiento compartido',`<button class="btn" onclick="restoreInitialData()">↻ Restaurar datos iniciales</button><button class="btn primary" onclick="syncNow()">↻ Sincronizar ahora</button>`)+`
<div class="settings-grid">
<section class="panel">
<div class="panel-head"><div><h2>Calidad de datos</h2><p>Identifica inconsistencias antes de generar informes.</p></div></div>
<div class="quality-list">
<div><span>Casos duplicados</span><strong>${dup.length}</strong></div>
<div><span>Empleados duplicados</span><strong>${empDup.length}</strong></div>
<div><span>Casos sin fecha</span><strong>${state.cases.filter(x=>!x.FECHA).length}</strong></div>
<div><span>Casos sin seguimiento</span><strong>${state.cases.filter(x=>statusText(x.ESTADO)!=='CERRADO'&&!x['FECHA DE SEGUIMIENTO']).length}</strong></div>
<div><span>Casos sin responsable</span><strong>${state.cases.filter(x=>!x['PENDIENTE POR']).length}</strong></div>
</div>
</section>
<section class="panel">
<div class="panel-head"><div><h2>Almacenamiento local</h2><p>IndexedDB conserva una copia local para trabajar con rapidez y como respaldo de la sesión.</p></div></div>
<div class="notice">Los casos, empleados, fueros e incapacidades se sincronizan con Supabase y se muestran a los usuarios autenticados de MINEX. IndexedDB conserva datos locales para acelerar la aplicación. GitHub aloja los archivos de la aplicación, no los registros de personas.</div>
<div class="data-actions"><button class="btn" onclick="exportBackup()">⇩ Descargar respaldo JSON</button><button class="btn" onclick="refresh().catch(error=>toast('No se pudo actualizar: '+error.message))">↻ Recargar datos</button></div>
</section>
<section class="panel danger-zone">
<div class="panel-head"><div><h2>Gestión de datos</h2><p>Acciones destructivas. Se solicita confirmación antes de eliminar información.</p></div></div>
<div class="data-actions">
<button class="btn danger-outline" onclick="clearDataStore('cases','casos')">Eliminar todos los casos</button>
<button class="btn danger-outline" onclick="clearDataStore('employees','empleados')">Eliminar todos los empleados</button>
<button class="btn danger-outline" onclick="clearDataStore('duplicateReviews','duplicados en revisión')">Eliminar duplicados en revisión</button>
<button class="btn danger-outline" onclick="clearDataStore('employeeEvents','registros de fueros e incapacidades')">Eliminar fueros e incapacidades</button>
<div class="notice">Las volumetrías se calculan directamente sobre la base de casos; no existe una segunda base para eliminar.</div>
<button class="btn danger" onclick="clearAllData()">Eliminar TODA la información</button>
</div>
<p class="muted small">Eliminar toda la información deja la aplicación vacía. No se restauran datos automáticamente. Si necesitas recuperar la información inicial, utiliza “Restaurar datos iniciales”.</p>
</section>
</div>`)}
function duplicateReport(rows,keyFn){let cache=duplicateCache.get(rows);if(!cache){cache=new Map();duplicateCache.set(rows,cache)}if(cache.has(keyFn))return cache.get(keyFn);const m=new Map();rows.forEach(x=>{const k=keyFn(x);if(!k)return;if(!m.has(k))m.set(k,[]);m.get(k).push(x)});const result=[...m.values()].filter(a=>a.length>1);cache.set(keyFn,result);return result}
async function restoreInitialData(){
if(!confirm('Esto reemplazará los datos operativos actuales por los datos iniciales incluidos con la aplicación. ¿Deseas continuar?'))return;
try{
 cloudSyncInProgress=true;
 for(const s of ['cases','employees','volumetries','config','duplicateReviews'])await clearStore(s);
 await seed();
 await refresh();
 toast('Datos iniciales restaurados correctamente');
}catch(error){console.error('No se pudieron restaurar los datos iniciales:',error);toast('No se pudo restaurar: '+error.message)}
finally{cloudSyncInProgress=false}
}
async function clearDataStore(store,label){
if(!confirm(`Se eliminarán TODOS los ${label}. Esta acción no se puede deshacer. ¿Continuar?`))return;
try{
 cloudSyncInProgress=true;
 toast(`Eliminando ${label}… espera la confirmación final`);
 await clearStore(store);
 if(store==='cases'){state.cases=[]}else if(store==='employees'){state.employees=[]}else if(store==='duplicateReviews'){state.duplicateReviews=[]}else if(store==='employeeEvents'){state.employeeEvents=[]}
 toast(`${label.charAt(0).toUpperCase()+label.slice(1)} eliminados correctamente`);
 render();
}catch(error){console.error(`No se pudieron eliminar ${label}:`,error);toast(`No se pudo eliminar ${label}: ${error.message}`)}
finally{cloudSyncInProgress=false}
}
async function clearAllData(){
if(!confirm('ADVERTENCIA: se eliminarán CASOS, EMPLEADOS, FUEROS E INCAPACIDADES, VOLUMETRÍAS y configuraciones. La aplicación quedará vacía. ¿Deseas continuar?'))return;
if(!confirm('Última confirmación: ¿ELIMINAR TODA LA INFORMACIÓN? Esta acción no se puede deshacer.'))return;
try{
 cloudSyncInProgress=true;
 toast('Eliminando toda la información… espera la confirmación final');
 for(const s of STORES)await clearStore(s);
 await putLocal('config',{key:'initialized',value:true});
 await Promise.all(['cases','employees','duplicateReviews','employeeEvents','employeeEventSettings'].map(setCloudCleared));
 state.cases=[];state.employees=[];state.duplicateReviews=[];state.employeeEvents=[];state.employeeEventSettings=null;
 toast('Toda la información fue eliminada correctamente');
 render();
}catch(error){console.error('No se pudo eliminar toda la información:',error);toast('No se pudo eliminar toda la información: '+error.message)}
finally{cloudSyncInProgress=false}
}
async function syncNow(){
 try{cloudSyncInProgress=true;await refresh();toast('Sincronización completada')}catch(error){console.error('No se pudo sincronizar:',error);toast('No se pudo sincronizar: '+error.message)}finally{cloudSyncInProgress=false}
}
async function exportBackup(){
 try{
  const [cases,employees,duplicates,employeeEvents,employeeEventSettings]=await Promise.all([all('cases'),all('employees'),all('duplicateReviews'),all('employeeEvents'),all('employeeEventSettings')]);
  const payload={version:APP_VERSION,exportedAt:new Date().toISOString(),cases,employees,duplicateReviews:duplicates,employeeEvents,employeeEventSettings};
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`MINEX-respaldo-${todayISO()}.json`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  toast('Respaldo descargado');
 }catch(error){console.error('No se pudo descargar el respaldo:',error);toast('No se pudo descargar el respaldo: '+error.message)}
}
function keySearch(){document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();go('cases')}})}
function registerOfflineSupport(){
 if(!('serviceWorker' in navigator)||location.protocol==='file:')return;
 navigator.serviceWorker.register(`./sw.js?v=${APP_VERSION}`,{scope:'./'}).catch(error=>{
   console.warn('Soporte offline no disponible:',error);
 });
}

const DISCIPLINE_DECISIONS=['Conversación de valor','Llamado de atención escrito','Suspensión hasta por 8 días','Suspensión hasta por 1 mes','Suspensión hasta por 2 meses','Terminación del contrato de trabajo','Cierre de caso sin sanción'];
function conflictCases(){return state.cases.filter(x=>norm(x.REQUERIMIENTO)==='GESTION DE CONFLICTOS Y DISCIPLINA')}
function disciplineDeadlinePanel(rows){const overdue=rows.filter(x=>x.info.status==='VENCIDO').length,soon=rows.filter(x=>['VENCE HOY','POR VENCER'].includes(x.info.status)).length,safe=rows.length-overdue-soon;const rowsHtml=rows.map(({row,info})=>'<tr><td>'+esc(row.ITEM||row._id)+'</td><td>'+esc(row['EMPLEADO / EMPRESA']||'—')+'</td><td>'+formatDate(info.start)+'</td><td>'+formatDate(info.due)+'</td><td>'+fmt(info.elapsed)+' / 30</td><td><span class="deadline-pill '+(info.status==='VENCIDO'?'overdue':info.status==='EN PLAZO'?'safe':'warning')+'">'+info.status+'</span>'+(info.remaining>0?'<small> · '+fmt(info.remaining)+' hábiles restantes</small>':'')+'</td><td><button class="icon-btn" title="Abrir proceso" onclick="editCase('+row._id+')">✎</button></td></tr>').join('');return '<section class="panel discipline-deadline-panel"><div class="panel-head"><div><h2>Control de plazo disciplinario · 30 días hábiles</h2><p>Desde la fecha de consignación; si no está registrada, se toma la fecha del caso. Se excluyen sábados, domingos y festivos de Colombia.</p></div></div><div class="discipline-deadline-summary"><span class="deadline-pill overdue">Vencidos: '+fmt(overdue)+'</span><span class="deadline-pill warning">Por vencer / hoy: '+fmt(soon)+'</span><span class="deadline-pill safe">En plazo: '+fmt(safe)+'</span></div>'+(rows.length?'<div class="table-wrap"><table class="table wide-table"><thead><tr><th>ID</th><th>Empleado</th><th>Consignación / registro</th><th>Fecha límite</th><th>Días hábiles</th><th>Estado</th><th></th></tr></thead><tbody>'+rowsHtml+'</tbody></table></div>':'<div class="empty">No hay procesos disciplinarios activos para controlar.</div>')+'</section>'}
async function exportDisciplineReport(){
 const year=String(state.conflictYear||new Date().getFullYear());
 const allRows=conflictCases(),processRows=allRows.filter(x=>x.TIPO_GESTION_CONFLICTO==='Proceso disciplinario');
 const started=processRows.filter(x=>String(parseDateValue(x.FECHA)).slice(0,4)===year);
 const decided=processRows.filter(x=>x.DISCIPLINA_DECISION&&String(parseDateValue(x.DISCIPLINA_FECHA_DECISION)).slice(0,4)===year);
 const pending=processRows.filter(x=>!x.DISCIPLINA_DECISION);
 const resolvedInCohort=started.filter(x=>x.DISCIPLINA_DECISION);
 const resolvedWithDates=resolvedInCohort.map(x=>({row:x,start:parseDateValue(x.DISCIPLINA_FECHA_CONSIGNACION)||parseDateValue(x.FECHA),end:parseDateValue(x.DISCIPLINA_FECHA_DECISION)})).filter(x=>x.start&&x.end&&x.end>=x.start);
 const calendarDays=resolvedWithDates.map(x=>Math.round((new Date(x.end+'T12:00:00Z')-new Date(x.start+'T12:00:00Z'))/86400000));
 const businessDays=resolvedWithDates.map(x=>businessDaysAfter(x.start,x.end));
 const avg=arr=>arr.length?Math.round(arr.reduce((s,n)=>s+n,0)/arr.length):0;
 const rate=started.length?Math.round(resolvedInCohort.length/started.length*100):0;
 const group=(rows,key)=>{const map=new Map();rows.forEach(x=>{const label=String(x[key]||'Sin registrar').trim()||'Sin registrar';map.set(label,(map.get(label)||0)+1)});return [...map].sort((a,b)=>b[1]-a[1]).map(([categoria,procesos])=>({CATEGORIA:categoria,PROCESOS:procesos}))};
 const decisions=DISCIPLINE_DECISIONS.map(decision=>({DECISION:decision,CANTIDAD:decided.filter(x=>x.DISCIPLINA_DECISION===decision).length}));
 const active=processRows.map(row=>({row,info:disciplineDeadlineInfo(row)})).filter(x=>x.info&&x.info.active).sort((a,b)=>a.info.remaining-b.info.remaining);
 const ages=[{RANGO:'0–15 días hábiles',PROCESOS:0},{RANGO:'16–30 días hábiles',PROCESOS:0},{RANGO:'31–60 días hábiles',PROCESOS:0},{RANGO:'Más de 60 días hábiles',PROCESOS:0}];
 active.forEach(x=>{const d=x.info.elapsed;ages[d<=15?0:d<=30?1:d<=60?2:3].PROCESOS++});
 const years=[...new Set(processRows.flatMap(x=>[String(parseDateValue(x.FECHA)).slice(0,4),String(parseDateValue(x.DISCIPLINA_FECHA_DECISION)).slice(0,4)]).filter(y=>/^\\d{4}$/.test(y)))].sort();
 const annual=years.map(y=>({AÑO:y,PROCESOS_INICIADOS:processRows.filter(x=>String(parseDateValue(x.FECHA)).slice(0,4)===y).length,DECISIONES_EMITIDAS:processRows.filter(x=>x.DISCIPLINA_DECISION&&String(parseDateValue(x.DISCIPLINA_FECHA_DECISION)).slice(0,4)===y).length}));
 const summary=[
  {INDICADOR:'Año de análisis',RESULTADO:year},
  {INDICADOR:'Procesos disciplinarios iniciados',RESULTADO:started.length},
  {INDICADOR:'Decisiones emitidas durante el año',RESULTADO:decided.length},
  {INDICADOR:'Procesos iniciados en el año con decisión',RESULTADO:resolvedInCohort.length},
  {INDICADOR:'Procesos pendientes (todos los años)',RESULTADO:pending.length},
  {INDICADOR:'Porcentaje de procesos con decisión de la cohorte',RESULTADO:rate+'%'},
  {INDICADOR:'Promedio de resolución · días calendario (DC)',RESULTADO:avg(calendarDays)},
  {INDICADOR:'Promedio de resolución · días hábiles (DH)',RESULTADO:avg(businessDays)},
  {INDICADOR:'Procesos con fechas válidas para promedio',RESULTADO:resolvedWithDates.length},
  {INDICADOR:'Procesos activos con control de plazo',RESULTADO:active.length},
  {INDICADOR:'Procesos vencidos (>30 días hábiles)',RESULTADO:active.filter(x=>x.info.status==='VENCIDO').length},
  {INDICADOR:'Procesos por vencer / vencen hoy',RESULTADO:active.filter(x=>['VENCE HOY','POR VENCER'].includes(x.info.status)).length},
  {INDICADOR:'Procesos activos en plazo',RESULTADO:active.filter(x=>x.info.status==='EN PLAZO').length}
 ];
 const details=started.slice().sort((a,b)=>String(a.FECHA||'').localeCompare(String(b.FECHA||''))).map(x=>({
  ID:x.ITEM||x._id,FECHA_INICIO:parseDateValue(x.FECHA),FECHA_CONSIGNACION:parseDateValue(x.DISCIPLINA_FECHA_CONSIGNACION),
  EMPLEADO_EMPRESA:x['EMPLEADO / EMPRESA']||'',EMPRESA:x.EMP||'',AREA:x['ÁREA']||'',CENTRO_TRABAJO:x['CENTRO DE TRABAJO']||'',
  TIPO_FALTA:x.DISCIPLINA_TIPO_FALTA||'',MOTIVO_CITACION:x.DISCIPLINA_MOTIVO_CITACION||'',
  DECISION:x.DISCIPLINA_DECISION||'Pendiente',FECHA_DECISION:parseDateValue(x.DISCIPLINA_FECHA_DECISION),
  FUNDAMENTO_DECISION:x.DISCIPLINA_FUNDAMENTO_DECISION||'',DESARROLLO:x.DISCIPLINA_DESARROLLO||'',
  ESTADO:statusText(x.ESTADO),FECHA_CIERRE:parseDateValue(x['FECHA DE CIERRE']),RESPONSABLE:x.RESPONSABLE||''
 }));
 const deadlineDetails=active.map(({row,info})=>({
  ID:row.ITEM||row._id,EMPLEADO_EMPRESA:row['EMPLEADO / EMPRESA']||'',AREA:row['ÁREA']||'',
  FECHA_INICIO:info.start,FECHA_LIMITE:info.due,DIAS_HABILES_TRANSCURRIDOS:info.elapsed,
  DIAS_HABILES_RESTANTES:info.remaining,ESTADO_PLAZO:info.status,DECISION:row.DISCIPLINA_DECISION||'Pendiente'
 }));
 try{
  await ensureXLSX();
  const wb=XLSX.utils.book_new();
  const addSheet=(name,rows)=>{const ws=XLSX.utils.json_to_sheet(rows);const cols=Object.keys(rows[0]||{});ws['!cols']=cols.map(k=>({wch:Math.min(42,Math.max(14,k.length+3,...rows.slice(0,100).map(r=>String(r[k]??'').length+2)))}));ws['!autofilter']={ref:ws['!ref']||'A1'};ws['!freeze']={xSplit:0,ySplit:1};XLSX.utils.book_append_sheet(wb,ws,name)};
  addSheet('RESUMEN EJECUTIVO',summary);
  addSheet('PROCESOS POR AREA',group(started,'ÁREA'));
  addSheet('TIPO DE FALTA',group(started,'DISCIPLINA_TIPO_FALTA'));
  addSheet('DECISIONES',decisions);
  addSheet('EVOLUCION ANUAL',annual);
  addSheet('ANTIGUEDAD PENDIENTES',ages);
  addSheet('CONTROL DE PLAZOS',deadlineDetails);
  addSheet('DETALLE PROCESOS',details);
  XLSX.writeFile(wb,'INFORME_DISCIPLINARIO_'+year+'_'+todayISO().replace(/-/g,'')+'.xlsx');
  toast('Informe disciplinario descargado · '+fmt(details.length)+' procesos en el detalle');
 }catch(error){console.error('No se pudo generar el informe disciplinario:',error);toast('No se pudo generar el informe: '+error.message)}
}
function conflictDisciplinePage(){
 const allRows=conflictCases(),year=String(state.conflictYear||new Date().getFullYear()),baseProcessRows=allRows.filter(x=>x.TIPO_GESTION_CONFLICTO==='Proceso disciplinario'),processRows=baseProcessRows.filter(x=>(!state.disciplineAreaFilter||String(x['ÁREA']||'Sin registrar').trim()===state.disciplineAreaFilter)&&(!state.disciplineFaultFilter||String(x.DISCIPLINA_TIPO_FALTA||'Sin registrar').trim()===state.disciplineFaultFilter)&&(!state.disciplineDecisionFilter||(state.disciplineDecisionFilter==='Pendiente'?!x.DISCIPLINA_DECISION:x.DISCIPLINA_DECISION===state.disciplineDecisionFilter))),otherRows=allRows.filter(x=>x.TIPO_GESTION_CONFLICTO==='Otra'),unclassified=allRows.filter(x=>!['Proceso disciplinario','Otra'].includes(x.TIPO_GESTION_CONFLICTO));
 const started=processRows.filter(x=>String(parseDateValue(x.FECHA)).slice(0,4)===year),decided=processRows.filter(x=>x.DISCIPLINA_DECISION&&String(parseDateValue(x.DISCIPLINA_FECHA_DECISION)).slice(0,4)===year),pending=processRows.filter(x=>!x.DISCIPLINA_DECISION);const deadlineRows=processRows.map(row=>({row,info:disciplineDeadlineInfo(row)})).filter(x=>x.info&&x.info.active).sort((a,b)=>a.info.remaining-b.info.remaining);const ageBuckets=[{label:'0–15 días hábiles',count:0},{label:'16–30 días hábiles',count:0},{label:'31–60 días hábiles',count:0},{label:'Más de 60 días hábiles',count:0}];deadlineRows.forEach(x=>{const d=x.info.elapsed;if(d<=15)ageBuckets[0].count++;else if(d<=30)ageBuckets[1].count++;else if(d<=60)ageBuckets[2].count++;else ageBuckets[3].count++});const resolvedInCohort=started.filter(x=>x.DISCIPLINA_DECISION);const resolvedWithDates=resolvedInCohort.map(x=>({start:parseDateValue(x.DISCIPLINA_FECHA_CONSIGNACION)||parseDateValue(x.FECHA),end:parseDateValue(x.DISCIPLINA_FECHA_DECISION)})).filter(x=>x.start&&x.end&&x.end>=x.start);const resolutionCalendarDurations=resolvedWithDates.map(x=>Math.round((new Date(x.end+'T12:00:00Z')-new Date(x.start+'T12:00:00Z'))/86400000));const resolutionDurations=resolvedWithDates.map(x=>businessDaysAfter(x.start,x.end));const averageResolutionCalendar=resolutionCalendarDurations.length?Math.round(resolutionCalendarDurations.reduce((a,b)=>a+b,0)/resolutionCalendarDurations.length):0;const averageResolution=resolutionDurations.length?Math.round(resolutionDurations.reduce((a,b)=>a+b,0)/resolutionDurations.length):0;const resolutionRate=started.length?Math.round(resolvedInCohort.length/started.length*100):0;

 const personQuery=norm(state.disciplinePersonSearch||'');
 const personMatches=personQuery?processRows.filter(x=>norm(x['EMPLEADO / EMPRESA']).includes(personQuery)):null;
 const personSanctions=personMatches?personMatches.filter(x=>x.DISCIPLINA_DECISION&&parseDateValue(x.DISCIPLINA_FECHA_DECISION)).sort((a,b)=>parseDateValue(a.DISCIPLINA_FECHA_DECISION).localeCompare(parseDateValue(b.DISCIPLINA_FECHA_DECISION))):[];
 const newestSanctionDate=personSanctions.length?parseDateValue(personSanctions[personSanctions.length-1].DISCIPLINA_FECHA_DECISION):'';
 const cutoffDate=(()=>{if(!newestSanctionDate)return '';const d=new Date(newestSanctionDate+'T12:00:00Z');d.setUTCFullYear(d.getUTCFullYear()-1);return d.toISOString().slice(0,10)})();
 const eligibleSanctions=personSanctions.filter(x=>parseDateValue(x.DISCIPLINA_FECHA_DECISION)>=cutoffDate);
 const personWithinYear=personSanctions.length>0&&eligibleSanctions.length===personSanctions.length;
 const recurrencePanel='<section class="panel recurrence-panel"><div class="panel-head"><div><h2>Consulta de reincidencia por persona</h2><p>Busca por nombre y evalúa las sanciones dentro de los últimos 12 meses, tomando como referencia la sanción más reciente.</p></div></div><div class="recurrence-search"><label for="disciplinePersonSearch">Nombre del empleado</label><input id="disciplinePersonSearch" type="search" value="'+esc(state.disciplinePersonSearch||'')+'" placeholder="Escribe el nombre para consultar..." oninput="state.disciplinePersonSearch=this.value;conflictDisciplinePage()"></div>'+(personQuery?'<div class="recurrence-summary"><div><small>Procesos encontrados</small><strong>'+fmt(personMatches.length)+'</strong></div><div><small>Sanciones registradas</small><strong>'+fmt(personSanctions.length)+'</strong></div><div><small>Dentro de 12 meses</small><strong>'+fmt(eligibleSanctions.length)+'</strong></div><div><small>Inicio del periodo</small><strong>'+formatDate(cutoffDate)+'</strong></div></div><div class="recurrence-verdict '+(personWithinYear?'in':'out')+'">'+(personWithinYear?'Todas las sanciones con fecha registrada están dentro del mismo periodo de 12 meses.':'Hay sanciones anteriores al periodo de 12 meses; se identifican en rojo y no se suman al conteo vigente.')+' <strong>'+fmt(eligibleSanctions.length)+' sanción(es) computable(s) en el periodo.</strong>'+(eligibleSanctions.length>3?' Supera el umbral de más de tres sanciones.':' No supera el umbral de más de tres sanciones.')+'</div>'+(personSanctions.length?'<div class="table-wrap"><table class="table wide-table"><thead><tr><th>Fecha decisión</th><th>Tipo de falta</th><th>Decisión / sanción</th><th>Periodo de 12 meses</th><th></th></tr></thead><tbody>'+personSanctions.slice().reverse().map(x=>{const inside=parseDateValue(x.DISCIPLINA_FECHA_DECISION)>=cutoffDate;return '<tr class="'+(inside?'recurrence-in-window':'recurrence-out-window')+'"><td>'+formatDate(x.DISCIPLINA_FECHA_DECISION)+'</td><td>'+esc(x.DISCIPLINA_TIPO_FALTA||'Sin registrar')+'</td><td>'+esc(x.DISCIPLINA_DECISION)+'</td><td><span class="recurrence-status '+(inside?'in':'out')+'">'+(inside?'Dentro del periodo':'Fuera del periodo')+'</span></td><td><button class="icon-btn" title="Abrir proceso" onclick="editCase('+x._id+')">✎</button></td></tr>'}).join('')+'</tbody></table></div>':'<div class="empty">No hay sanciones con fecha de decisión para esta persona.</div>'):'<div class="empty">Ingresa el nombre de una persona para consultar su historial disciplinario.</div>')+'</section>';
 const years=[...new Set([String(new Date().getFullYear()),...allRows.flatMap(x=>[String(parseDateValue(x.FECHA)).slice(0,4),String(parseDateValue(x.DISCIPLINA_FECHA_DECISION)).slice(0,4)]).filter(y=>/^\\d{4}$/.test(y))])].sort((a,b)=>b.localeCompare(a));
 const groupCount=(rows,key)=>{const map={};rows.forEach(x=>{const k=String(x[key]||'Sin registrar').trim()||'Sin registrar';map[k]=(map[k]||0)+1});return Object.entries(map).map(([label,count])=>({label,count})).sort((a,b)=>b.count-a.count)};
 const counts=DISCIPLINE_DECISIONS.map(decision=>({label:decision,count:decided.filter(x=>x.DISCIPLINA_DECISION===decision).length})),byArea=groupCount(started,'ÁREA'),byFault=groupCount(started,'DISCIPLINA_TIPO_FALTA');
 const annual=years.map(y=>({year:y,started:processRows.filter(x=>String(parseDateValue(x.FECHA)).slice(0,4)===y).length,decisions:processRows.filter(x=>x.DISCIPLINA_DECISION&&String(parseDateValue(x.DISCIPLINA_FECHA_DECISION)).slice(0,4)===y).length}));
 const sum=arr=>arr.reduce((n,x)=>n+x.count,0);
 const renderBarChart=(items,emptyText='Sin información registrada para este periodo.')=>!items.length?'<div class="empty">'+emptyText+'</div>':`<div class="discipline-chart-bars">${items.map(x=>{const pct=Math.round(x.count/Math.max(1,...items.map(y=>y.count))*100);return `<div class="discipline-chart-row"><div class="discipline-chart-label" title="${esc(x.label)}">${esc(x.label)}</div><div class="discipline-chart-track"><span style="width:${pct}%"></span></div><strong>${fmt(x.count)}</strong></div>`}).join('')}</div>`;
 const renderAnnualChart=()=>annual.some(x=>x.started||x.decisions)?`<div class="discipline-annual-chart">${annual.map(x=>{const max=Math.max(1,...annual.flatMap(y=>[y.started,y.decisions]));return `<div class="discipline-annual-row"><strong>${esc(x.year)}</strong><div class="discipline-annual-bars"><div class="discipline-annual-line"><span>Iniciados</span><i><b class="started" style="width:${x.started/max*100}%"></b></i><em>${fmt(x.started)}</em></div><div class="discipline-annual-line"><span>Decisiones</span><i><b class="decisions" style="width:${x.decisions/max*100}%"></b></i><em>${fmt(x.decisions)}</em></div></div></div>`}).join('')}</div><div class="discipline-chart-legend"><span><i class="started"></i> Procesos iniciados</span><span><i class="decisions"></i> Decisiones emitidas</span></div>`:'<div class="empty">No hay actividad anual registrada.</div>';
 const table=rows=>!rows.length?'<div class="empty">No hay registros para mostrar.</div>':`<div class="table-wrap"><table class="table wide-table"><thead><tr><th>ID</th><th>Fecha</th><th>Empleado / Empresa</th><th>Tipo</th><th>Decisión</th><th>Fecha decisión</th><th>Estado</th><th>Acción</th></tr></thead><tbody>${rows.slice().sort((a,b)=>String(b.FECHA).localeCompare(String(a.FECHA))).map(x=>`<tr><td><strong>${esc(x.ITEM||x._id)}</strong></td><td>${formatDate(x.FECHA)}</td><td>${esc(x['EMPLEADO / EMPRESA']||'—')}</td><td>${esc(x.TIPO_GESTION_CONFLICTO||'Sin clasificar')}</td><td>${esc(x.DISCIPLINA_DECISION||'Pendiente')}</td><td>${formatDate(x.DISCIPLINA_FECHA_DECISION)||'—'}</td><td>${badge(x.ESTADO)}</td><td><button class="icon-btn" title="Ver / editar caso" onclick="editCase(${x._id})">✎</button></td></tr>`).join('')}</tbody></table></div>`;
 layout(header('Gestión de conflictos y disciplina','Panel de control: procesos disciplinarios, decisiones y resultados',`<button class="btn" onclick="go('cases')">Ver todos los casos</button><button class="btn" onclick="exportDisciplineReport()">⇩ Exportar informe Excel</button><button class="btn primary" onclick="openCase()">＋ Nuevo caso</button>`)+
 `<section class="filter-card discipline-filter"><div class="discipline-filter-top"><div class="filter-title"><span class="filter-icon">◷</span><div><strong>Filtros del informe</strong><small>Combina categorías para explorar los resultados del periodo.</small></div></div><button class="discipline-clear-filters" onclick="state.disciplineAreaFilter='';state.disciplineFaultFilter='';state.disciplineDecisionFilter='';conflictDisciplinePage()">Limpiar filtros</button></div><div class="discipline-filter-controls"><div class="discipline-year-select"><label for="disciplineYear">Periodo</label><select id="disciplineYear" onchange="state.conflictYear=this.value;state.disciplineAreaFilter='';state.disciplineFaultFilter='';conflictDisciplinePage()">\${years.map(y=>\`<option value="\${y}" \${y===year?'selected':''}>\${y}</option>\`).join('')}</select></div><div class="discipline-year-select"><label for="disciplineAreaFilter">Área</label><select id="disciplineAreaFilter" onchange="state.disciplineAreaFilter=this.value;conflictDisciplinePage()"><option value="">Todas las áreas</option>\${groupCount(baseProcessRows.filter(x=>String(parseDateValue(x.FECHA)).slice(0,4)===year),'ÁREA').map(x=>\`<option value="\${esc(x.label)}" \${state.disciplineAreaFilter===x.label?'selected':''}>\${esc(x.label)}</option>\`).join('')}</select></div><div class="discipline-year-select"><label for="disciplineFaultFilter">Tipo de falta</label><select id="disciplineFaultFilter" onchange="state.disciplineFaultFilter=this.value;conflictDisciplinePage()"><option value="">Todos los tipos</option>\${groupCount(baseProcessRows.filter(x=>String(parseDateValue(x.FECHA)).slice(0,4)===year),'DISCIPLINA_TIPO_FALTA').map(x=>\`<option value="\${esc(x.label)}" \${state.disciplineFaultFilter===x.label?'selected':''}>\${esc(x.label)}</option>\`).join('')}</select></div><div class="discipline-year-select"><label for="disciplineDecisionFilter">Decisión</label><select id="disciplineDecisionFilter" onchange="state.disciplineDecisionFilter=this.value;conflictDisciplinePage()"><option value="">Todas las decisiones</option><option value="Pendiente" \${state.disciplineDecisionFilter==='Pendiente'?'selected':''}>Pendiente</option>\${DISCIPLINE_DECISIONS.map(x=>\`<option value="\${esc(x)}" \${state.disciplineDecisionFilter===x?'selected':''}>\${esc(x)}</option>\`).join('')}</select></div></div><div class="discipline-filter-foot"><span>\${fmt(processRows.filter(x=>String(parseDateValue(x.FECHA)).slice(0,4)===year).length)} procesos coinciden con los filtros del periodo</span><span>Indicadores, gráficas y detalle se actualizan automáticamente.</span></div></section>
 <div class="discipline-kpis"><div class="discipline-kpi"><span>Procesos fuera del plazo</span><strong>${fmt(deadlineRows.filter(x=>x.info.status==='VENCIDO').length)}</strong><small>Activos con más de 30 días hábiles</small></div><div class="discipline-kpi"><span>Por vencer / vence hoy</span><strong>${fmt(deadlineRows.filter(x=>['VENCE HOY','POR VENCER'].includes(x.info.status)).length)}</strong><small>Hasta 5 días hábiles restantes</small></div><div class="discipline-kpi"><span>Promedio de resolución</span><strong>${resolutionDurations.length?fmt(averageResolutionCalendar)+' DC / '+fmt(averageResolution)+' DH':'—'}</strong><small>Procesos con decisión y fechas válidas · cohorte ${esc(year)}</small></div><div class="discipline-kpi"><span>Procesos con decisión</span><strong>${fmt(resolutionRate)}%</strong><small>${fmt(resolvedInCohort.length)} de ${fmt(started.length)} iniciados en ${esc(year)}</small></div></div>${disciplineDeadlinePanel(deadlineRows)}<section class="panel"><div class="panel-head"><div><h2>Antigüedad de procesos pendientes</h2><p>Días hábiles desde la consignación o fecha de registro.</p></div></div>${renderBarChart(ageBuckets)}</section><div class="discipline-kpis">
 <div class="discipline-kpi"><span>Procesos iniciados</span><strong>${fmt(started.length)}</strong><small>Durante ${esc(year)}</small></div>
 <div class="discipline-kpi"><span>Decisiones emitidas</span><strong>${fmt(decided.length)}</strong><small>Durante ${esc(year)}</small></div>
 <div class="discipline-kpi"><span>Procesos pendientes</span><strong>${fmt(pending.length)}</strong><small>Sin decisión registrada</small></div>
 <div class="discipline-kpi"><span>Total de procesos</span><strong>${fmt(processRows.length)}</strong><small>Todos los años</small></div>
 </div>
 <div class="discipline-chart-grid"><section class="panel"><div class="panel-head"><div><h2>Decisiones adoptadas</h2><p>Distribución de decisiones emitidas en ${esc(year)} · ${fmt(sum(counts))} decisiones.</p></div></div>${renderBarChart(counts,'No hay decisiones registradas en este año.')}</section>
 <section class="panel"><div class="panel-head"><div><h2>Procesos por área</h2><p>Procesos clasificados e iniciados durante ${esc(year)}, agrupados por área.</p></div></div>${renderBarChart(byArea)}</section>
 <section class="panel"><div class="panel-head"><div><h2>Procesos por tipo de falta</h2><p>Procesos clasificados e iniciados durante ${esc(year)}, agrupados por tipo de falta.</p></div></div>${renderBarChart(byFault)}</section>
 <section class="panel discipline-annual-panel"><div class="panel-head"><div><h2>Evolución anual</h2><p>Comparación entre procesos iniciados y decisiones emitidas por año.</p></div></div>${renderAnnualChart()}</section></div>
 ${recurrencePanel}
 <section class="panel report-detail"><div class="panel-head"><div><h2>Procesos disciplinarios</h2><p>${fmt(started.length)} procesos iniciados en ${esc(year)}. Abre cualquier registro para consultar o completar su ficha.</p></div></div>${table(started)}</section>
 <section class="panel report-detail"><div class="panel-head"><div><h2>Casos pendientes de clasificación</h2><p>${fmt(unclassified.length)} casos aún no tienen definido si son proceso disciplinario u otra gestión.</p></div></div>${table(unclassified)}</section>
 <section class="panel report-detail"><div class="panel-head"><div><h2>Otras gestiones de conflicto</h2><p>${fmt(otherRows.length)} registros clasificados como «Otra».</p></div></div>${table(otherRows)}</section>`);
}

function render(){destroyCharts();if(state.page==='dashboard')dashboard();else if(state.page==='cases')casesPage();else if(state.page==='conflictDiscipline')conflictDisciplinePage();else if(state.page==='follow')followPage();else if(state.page==='employeeEvents')employeeEventPage();else if(state.page==='upload')uploadPage();else if(state.page==='reports')reportsPage();else if(state.page==='employees')employeesPage();else if(state.page==='export')exportPage();else settingsPage()}
function toast(t){const e=document.createElement('div');e.className='toast';e.textContent=t;document.body.appendChild(e);setTimeout(()=>e.remove(),2600)}
keySearch();registerOfflineSupport();bindAuthForm();init();
