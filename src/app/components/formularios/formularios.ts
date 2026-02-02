import { CommonModule } from '@angular/common';
import { Component, ViewChild, OnInit, AfterViewInit, ChangeDetectorRef, NgZone, ApplicationRef } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators, FormGroup, FormArray, FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatStepper, MatStepperModule } from '@angular/material/stepper';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { HttpClientModule } from '@angular/common/http';
import { N8nService } from '../../services/n8n.service';
import { finalize } from 'rxjs/operators';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { throwError } from 'rxjs';
import { integrateExtractorsIntoWorkflow } from '../../utils/n8n-extractors';
import { generateDynamicTransformerCode, HomologationConfig } from '../../utils/dynamic-data-transformer';
import { MatDividerModule } from '@angular/material/divider';
import { MatCheckboxModule } from '@angular/material/checkbox';
import Swal from 'sweetalert2';



@Component({
  selector: 'app-formularios',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    MatStepperModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    HttpClientModule,
      MatDividerModule,
    MatCheckboxModule,
  ],
  templateUrl: './formularios.html',
  styleUrl: './formularios.scss',
})
export class Formularios implements OnInit, AfterViewInit {

  @ViewChild('stepper') stepper!: MatStepper;

  showForm = false;
  fileCount = 0;
  isSubmitting = false;
  currentPayload: any = {};
  extensionsList = [
    { value: 'csv', label: 'CSV' },
    { value: 'json', label: 'JSON' },
    { value: 'txt', label: 'Text File' },
    { value: 'pdf', label: 'PDF' },
    { value: 'xlsx', label: 'Excel (XLSX)' },
    { value: 'xls', label: 'Excel (XLS)' },
    { value: 'xml', label: 'XML' },
    { value: 'html', label: 'HTML' },
    { value: 'bin', label: 'Binario (Sin extensión)' },
    { value: 'doc', label: 'Word (DOC) - Conversión' },
    { value: 'docx', label: 'Word (DOCX) - Conversión' },
    { value: 'ods', label: 'ODS - Conversión' }
  ];

  // Datos de prueba para empresa, cliente y segmento (a futuro desde API)
  empresasList = [
    { value: 'empresa1', label: 'Empresa 1' },
    { value: 'empresa2', label: 'Empresa 2' },
    { value: 'empresa3', label: 'Empresa 3' }
  ];

  clientesList = [
    { value: 'cliente1', label: 'Cliente 1' },
    { value: 'cliente2', label: 'Cliente 2' },
    { value: 'cliente3', label: 'Cliente 3' }
  ];

  segmentosList = [
    { value: 'segmento1', label: 'Segmento 1' },
    { value: 'segmento2', label: 'Segmento 2' },
    { value: 'segmento3', label: 'Segmento 3' }
  ];


  sourceForm!: FormGroup;
  configForm!: FormGroup;

  // Propiedades para carga de archivos
  uploadedFiles: Map<number, { file: File; columns: string[]; sampleData: any[] }> = new Map();
  allParentColumns: Map<string, Set<number>> = new Map(); // columnName -> Set de fileIndexes
  showColumnsPreview = false; // Modal de previsualización de columnas
  showFinalColumnsPreview = false; // Modal de columnas finales mapeadas
  finalColumnsViewed = false; // Para controlar el parpadeo del botón

  // Exponer Object y document para usar en el template
  Object = Object;
  document = document;

  // Propiedades para concatenación de columnas
  concatenations: Array<{
    columns: string[];
    newColumnName: string;
    separator: string;
  }> = [];
  appliedConcatenations: Array<{
    columns: string[];
    newColumnName: string;
    separator: string;
  }> = []; // Concatenaciones ya aplicadas (reemplazan las columnas originales)

  // Propiedades para mapeo de columnas de macro
  macroDefaultColumns: string[] = [
    'OBLIGACION', 'COD_TIPIDENT', 'NUM_IDENT', 'NOMBRE_CLIENTE', 'SALDO_MORA', 'SALDO_CAPITAL',
    'SALDO_TOTAL', 'INTERESES_CTE', 'INTERESES_MORA', 'DIAS_MORA', 'CUOTAS', 'RANGO_MONTO',
    'RANGO_MORA', 'TIPO_PRODUCTO', 'TIPO_DEUDA', 'FEC_ALTA', 'FEC_VENCIMIENTO', 'FEC_CASTIGO',
    'FEC_ASIGNA', 'FEC_CIERRE', 'COD_SEGMENTO', 'DESC_SEGMENTO', 'COD_CICLO', 'COD_CATEGORIA',
    'NOMBRE_CAMPANHA', 'TENENCIA', 'GEOGRAFIA', 'ENCARGADO', 'TEL_CLIE_1', 'DES_DEPARTAMENTO_1',
    'TEL_CLIE_2', 'DES_DEPARTAMENTO_2', 'TEL_CLIE_3', 'DES_DEPARTAMENTO_3', 'TEL_CLIE_4',
    'DES_DEPARTAMENTO_4', 'TEL_CLIE_5', 'DES_DEPARTAMENTO_5', 'TEL_CLIE_6', 'DES_DEPARTAMENTO_6',
    'TEL_CLIE_7', 'DES_DEPARTAMENTO_7', 'TEL_CLIE_8', 'DES_DEPARTAMENTO_8', 'TEL_CLIE_9',
    'DES_DEPARTAMENTO_9', 'TEL_CLIE_10', 'DES_DEPARTAMENTO_10', 'EMAIL_1', 'EMAIL_2', 'EMAIL_3',
    'EMAIL_4', 'EMAIL_5', 'RIESGO', 'CALIFICACION_CLIENTE', 'SUB_CALIFICACION_CLIENTE', 'SECTOR',
    'DIRECCION', 'DES_CIUDAD', 'DES_DEPARTAMENTO', 'DES_REGION', 'SEXO', 'FEC_NACIMIENTO',
    'RANGO_EDAD', 'NOMBRE_GARANTE', 'TEL_GARANTE_1', 'TEL_GARANTE_2', 'TEL_GARANTE_3',
    'NOM_REFERENCIA', 'TEL_REFERENCIA_1', 'TEL_REFERENCIA_2', 'SALDO_MORA_ACTUAL',
    'SALDO_CAPITAL_ACTUAL', 'SALDO_TOTAL_ACTUAL', 'INTERESES_CTE_ACTUAL', 'INTERESES_MORA_ACTUAL',
    'OTROS_CARGOS', 'SALDO_TOTAL_CON_DCTO', 'SALDO_TOTAL_CLIENTE', 'SALDO_TOTAL_CLIENTE_DCT',
    'DIAS_MORA_ACTUAL', 'ESTADO', 'FLAG_GESTION', 'VALOR_PAGO', 'VALOR_PAGO_ACTUAL', 'FECHA_PAGO',
    'FECHA_REGISTRO_PAGO', 'VALOR_OFERTA1', 'CUOTA1', 'VALOR_OFERTA2', 'CUOTA2', 'VALOR_OFERTA3',
    'CUOTA3', 'DATOS_OFERTAS', 'V1', 'DES_V1', 'V2', 'DES_V2', 'V3', 'DES_V3', 'V4', 'DES_V4',
    'V5', 'DES_V5', 'V6', 'DES_V6', 'V7', 'DES_V7', 'V8', 'DES_V8', 'V9', 'DES_V9', 'V10',
    'DES_V10', 'V11', 'DES_V11', 'V12', 'DES_V12', 'V13', 'DES_V13', 'V14', 'DES_V14', 'V15',
    'DES_V15', 'V16', 'DES_V16', 'V17', 'DES_V17', 'V18', 'DES_V18', 'V19', 'DES_V19', 'V20',
    'DES_V20', 'PORC_DCT_CAPITAL', 'PORC_DCT_INT_MORA', 'PORC_DCT_INT_CTE', 'URL', 'ARkETIPO',
    'TIPO_DIA', 'FLAG_NUEVA_ASIGNACION'
  ];
  macroColumns: string[] = []; // Columnas actuales (default o custom) - DEPRECATED: ahora usar macroColumnsPerFile
  
  // Nueva estructura: múltiples archivos de macro
  macroFileCount: number = 0; // Cantidad de archivos finales de macro (1-9)
  selectedMacroFileTab: number = 0; // Tab activo en la UI
  macroFileNames: string[] = []; // Nombres opcionales para cada archivo de macro
  
  // Arrays para cada archivo de macro
  columnMappingPerFile: Array<{ [detectedColumn: string]: string }> = []; // Mapeo por archivo
  excludedFromMappingPerFile: Array<string[]> = []; // Exclusiones por archivo
  macroColumnsPerFile: Array<string[]> = []; // Columnas de macro por archivo
  customHeaderFilesPerMacroFile: Array<File | null> = []; // Archivo de encabezado por archivo de macro
  
  customHeaderFile: File | null = null; // DEPRECATED: ahora usar customHeaderFilesPerMacroFile
  showMacroMappingSection = false;

  constructor(
    private fb: FormBuilder,
    private n8nService: N8nService,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone,
    private appRef: ApplicationRef
  ) {}

  ngOnInit(): void {
    // Inicializar columnas de macro con las predeterminadas (mantener para compatibilidad)
    this.macroColumns = [...this.macroDefaultColumns];

    this.sourceForm = this.fb.group({
      source: ['', Validators.required],
      empresa: ['', Validators.required],
      cliente: ['', Validators.required],
      segmento: ['', Validators.required]
    });

    this.configForm = this.fb.group({
      gmailEmail: [''],
      gmailConfig: this.fb.group({
        senderEmail: ['', Validators.required],
        fileCount: ['', [Validators.required, Validators.min(2), Validators.max(9)]],
        fileNames: this.fb.array([]),
        homologations: this.fb.array([]),
        extraComments: [''],
        keywords: [''],
        urgentKeywords: ['urgente,prioridad,inmediato'],
        fromDomainWhitelist: ['N/A'],
        attachmentSizeMB: [50, [Validators.min(1)]],
        subjectRegex: ['']
      }),
      ftpHost: [''],
      ftpUser: [''],
      ftpPass: [''],
      httpEndpoint: [''],
      driveFolderId: ['']
    });

    // Escuchar cambios en la cantidad de archivos
    this.configForm.get('gmailConfig.fileCount')?.valueChanges.subscribe((count: string) => {
      this.updateFileNames(count);
      this.updatePayload();
    });

    // Escuchar cambios en el formulario
    this.sourceForm.valueChanges.subscribe(() => this.updatePayload());
    this.configForm.valueChanges.subscribe(() => this.updatePayload());
  }

  ngAfterViewInit(): void {
    // Forzar que el stepper siempre muestre números
    if (this.stepper && this.stepper._steps) {
      this.stepper._steps.forEach((step: any) => {
        step._displayDefaultIndicatorType = true;
      });
    }
  }

  updatePayload(): void {
    this.currentPayload = this.buildJson();
  }

  // Helper para crear un FormGroup por archivo
private makeFileGroup(name = '', extension = 'csv'): FormGroup {
  // usar 'name' para que coincida con tu HTML (formControlName="name")
  return this.fb.group({
    name: [name, Validators.required],
    extension: [extension, Validators.required]
  });
}

private makeHomologationGroup(name = '', extension = 'csv'): FormGroup {
  return this.fb.group({
    fileName: [name],
    extension: [extension],
    concatPattern: [''],
    excludedColumns: this.fb.array([]),
    renamedColumns: this.fb.array([]),
    file2Columns: this.fb.array([]),
    showExcluded: [false],
    showRenamed: [false],
    showFile2: [false]
  });
}


  updateFileNames(count: string | number): void {
  this.fileCount = parseInt(String(count)) || 0;
  const fileNamesArray = this.getFileNames();
  const homologationsArray = this.getHomologations();

  // Limpiar arrays existentes
  while (fileNamesArray.length) fileNamesArray.removeAt(0);
  while (homologationsArray.length) homologationsArray.removeAt(0);

  // Agregar nuevos grupos (fileName + extension) y homologations
  for (let i = 0; i < this.fileCount; i++) {
    fileNamesArray.push(this.makeFileGroup('', 'csv'));
    homologationsArray.push(this.makeHomologationGroup('', 'csv'));
    
    // Sincronizar cambios en la extensión del dropdown
    const extensionControl = fileNamesArray.at(i)?.get('extension');
    if (extensionControl) {
      extensionControl.valueChanges.subscribe(newExt => {
        homologationsArray.at(i)?.get('extension')?.setValue(newExt, { emitEvent: false });
      });
    }
  }
}


  getFileNames(): FormArray {
  return this.configForm.get(['gmailConfig', 'fileNames']) as FormArray;
}

getHomologations(): FormArray {
  return this.configForm.get('gmailConfig.homologations') as FormArray;
}
  
  // devuelve control del FormGroup i
private fileGroupAt(i: number) {
  return (this.getFileNames().at(i) as FormGroup);
}

// Helper: devuelve FormGroup de homologation
private homologationGroupAt(i: number): FormGroup {
  return this.getHomologations().at(i) as FormGroup;
}

// extrae la extensión si el input contiene un punto: "archivo.xlsx"
onNameBlur(i: number) {
  const group = this.fileGroupAt(i);
  const raw = String(group.get('name')?.value || '').trim();
  if (!raw) return;

  const lastDot = raw.lastIndexOf('.');
  if (lastDot > 0 && lastDot < raw.length - 1) {
    const namePart = raw.slice(0, lastDot);
    const extPart = raw.slice(lastDot + 1).toLowerCase();

    if (this.extensionsList.some(e => e.value === extPart)) {
      group.get('name')?.setValue(namePart);
      group.get('extension')?.setValue(extPart);
      // sincroniza homologation correspondiente
      const hom = this.homologationGroupAt(i);
      hom.get('fileName')?.setValue(namePart);
      hom.get('extension')?.setValue(extPart);
      return;
    }
  }

  // si no vino con extensión, actualizar homologation fileName solamente
  const hom = this.homologationGroupAt(i);
  hom.get('fileName')?.setValue(raw || '');
}

onNameInput(i: number) {
  const group = this.fileGroupAt(i);
  const v = group.get('name')?.value;
  if (typeof v === 'string' && v !== v.trimStart()) {
    group.get('name')?.setValue(String(v).trimStart(), { emitEvent: false });
  }
}

// Mostrar extensión actual (para el icono)
getFileExt(i: number) {
  const group = this.getFileNames().controls[i] as FormGroup | undefined;
  return group?.get('extension')?.value || '';
}

// Obtener el atributo accept para el input de archivo
getFileAccept(i: number): string {
  const ext = this.getFileExt(i);
  
  // Para archivos binarios sin extensión, aceptar cualquier archivo
  if (ext === 'bin' || ext === 'dat') {
    return '*';
  }
  
  // Para otros tipos, usar la extensión específica
  return '.' + ext;
}
getHomologationExcludedColumns(fileIndex: number): FormArray {
  const hom = this.homologationGroupAt(fileIndex);
  return hom.get('excludedColumns') as FormArray;
}

getRenamedColumns(fileIndex: number): FormArray {
  const hom = this.homologationGroupAt(fileIndex);
  return hom.get('renamedColumns') as FormArray;
}

getFile2Columns(fileIndex: number): FormArray {
  const hom = this.homologationGroupAt(fileIndex);
  return hom.get('file2Columns') as FormArray;
}

// Excluir columnas
addExcludedColumn(fileIndex: number) {
  const cols = this.getHomologationExcludedColumns(fileIndex);
  cols.push(this.fb.group({ columnName: [''] }));
}

removeExcludedColumn(fileIndex: number, colIndex: number) {
  const cols = this.getHomologationExcludedColumns(fileIndex);
  if (colIndex >= 0 && colIndex < cols.length) {
    cols.removeAt(colIndex);
  }
}

// Renombrar columnas
addRenamedColumn(fileIndex: number) {
  const cols = this.getRenamedColumns(fileIndex);
  cols.push(this.fb.group({
    originalName: [''],
    newName: ['']
  }));
}

removeRenamedColumn(fileIndex: number, colIndex: number) {
  const cols = this.getRenamedColumns(fileIndex);
  if (colIndex >= 0 && colIndex < cols.length) {
    cols.removeAt(colIndex);
  }
}

// Archivo 2
addFile2Column(fileIndex: number) {
  const cols = this.getFile2Columns(fileIndex);
  cols.push(this.fb.group({ columnName: [''] }));
}

removeFile2Column(fileIndex: number, colIndex: number) {
  const cols = this.getFile2Columns(fileIndex);
  if (colIndex >= 0 && colIndex < cols.length) {
    cols.removeAt(colIndex);
  }
}

// Toggle secciones
toggleSection(fileIndex: number, section: string) {
  const hom = this.homologationGroupAt(fileIndex);
  const currentValue = hom.get(section)?.value;
  hom.get(section)?.setValue(!currentValue);
}

// Llama esto después de crear los grupos (por ejemplo dentro de updateFileNames)
// para suscribirte a cambios (opcional)
private attachFileNameListeners() {
  const files = this.getFileNames();
  files.controls.forEach((ctrl, idx) => {
  const fg = ctrl as FormGroup;

  fg.get('extension')?.valueChanges.subscribe(ext => {
    const hom = this.homologationGroupAt(idx);
    hom.get('extension')?.setValue(ext);
  });

  fg.get('name')?.valueChanges.subscribe(name => {
    const hom = this.homologationGroupAt(idx);
    hom.get('fileName')?.setValue(name);
  });
});
}


  getGmailConfig(): FormGroup {
    return this.configForm.get('gmailConfig') as FormGroup;
  }

  start() {
    this.showForm = true;
  }

  cancel() {
    this.showForm = false;
    this.sourceForm.reset();
    this.configForm.reset();
    this.stepper?.reset();
  }

  goNext(stepper: MatStepper) {
    stepper.next();
  }

  // Métodos para navegación manual con validación
  goToStep2() {
    if (this.sourceForm.valid) {
      this.stepper.next();
    }
  }

  goToStep3() {
    if (this.isConfigValid()) {
      this.stepper.next();
    }
  }

  goToStep4() {
    if (this.getAllColumnsReady()) {
      this.stepper.next();
    }
  }

  goToStep5() {
    if (this.isAllMacroFilesConfigurationComplete()) {
      this.stepper.next();
    }
  }

isConfigValid(): boolean {
  const source = this.sourceForm.value.source;
  const c = this.configForm.controls;

  switch (source) {
    case 'gmail':
      const gmailConfig = c['gmailConfig'];
      return gmailConfig ? gmailConfig.valid : false;
    case 'ftp':
      return (
        !!c['ftpHost']?.value &&
        !!c['ftpUser']?.value &&
        !!c['ftpPass']?.value
      );
    case 'http':
      return !!c['httpEndpoint']?.value;
    case 'drive':
      return !!c['driveFolderId']?.value;
    default:
      return false;
  }
}


buildJson() {
  const source = this.sourceForm.value.source;

  // Si es gmail devolvemos el workflow completo listo para importar en n8n
  if (source === 'gmail') {
    return this.buildN8nWorkflowJson();
  }

  // Si no es gmail (ftp/http/drive) devolvemos la forma compacta que ya tenías
  const payload: any = { source, config: {} };

  switch (source) {
    case 'ftp':
      payload.config = {
        ftpHost: this.configForm.get('ftpHost')?.value,
        ftpUser: this.configForm.get('ftpUser')?.value,
        ftpPass: this.configForm.get('ftpPass')?.value,
      };
      break;
    case 'http':
      payload.config = {
        httpEndpoint: this.configForm.get('httpEndpoint')?.value,
      };
      break;
    case 'drive':
      payload.config = {
        driveFolderId: this.configForm.get('driveFolderId')?.value,
      };
      break;
    default:
      payload.config = {};
  }

  return payload;
}


/** json para el back */
buildN8nWorkflowJson(): any {
  const cfg: any = this.getGmailConfig().value || {};

  // Normalizaciones
  const senderEmail = String(cfg.senderEmail || '').trim();
  const fileCountNum = Number(cfg.fileCount) || 0;
    // Obtener array de objetos { fileName, extension }
  const fileNamesMeta: Array<{fileName: string, extension: string}> =
    (this.getFileNames()?.controls || [])
      .map((c: any) => ({
         fileName: String(c.get('fileName')?.value || '').trim(),
         extension: String(c.get('extension')?.value || '').trim().toLowerCase()
      }))
      .filter(f => f.fileName); // quitar vacíos si los hay


  const keywordsArr: string[] = cfg.keywords
    ? String(cfg.keywords).split(',').map((s: string) => s.trim()).filter(Boolean)
    : [];

  const urgentArr: string[] = cfg.urgentKeywords
    ? String(cfg.urgentKeywords).split(',').map((s: string) => s.trim()).filter(Boolean)
    : [];

  const fromDomainArr: string[] = cfg.fromDomainWhitelist
    ? String(cfg.fromDomainWhitelist).split(',').map((s: string) => s.trim().toLowerCase()).filter(Boolean)
    : [];

  const attachmentSizeBytes: number = (Number(cfg.attachmentSizeMB) || 0) * 1024 * 1024;
  const subjectRegexRaw: string = String(cfg.subjectRegex || 'invoice|factura|pago');

  // ----------------------
  // Primer Code node (adaptado desde tu JSON original)
  // ----------------------
  const codeNodeJs = `// Mode: Run Once for All Items
const items = $input.all();
const out = [];

const KEYWORDS = ${JSON.stringify(keywordsArr)};
const URGENT_KEYWORDS = ${JSON.stringify(urgentArr)};
const ATTACHMENT_SIZE_THRESHOLD_BYTES = ${attachmentSizeBytes};
const FROM_DOMAIN_WHITELIST = ${JSON.stringify(fromDomainArr)};
const SUBJECT_REGEX = new RegExp(${JSON.stringify(subjectRegexRaw)}, 'i');

/* ---------- Funciones auxiliares ---------- */
function normalizeTextFields(json) {
  const plainCandidates = ['text','body','plain','textPlain','bodyPlain'];
  const htmlCandidates = ['html','bodyHtml','body_html','textHtml'];

  let plain = '';
  let html = '';

  for (let i = 0; i < plainCandidates.length; i++) {
    const k = plainCandidates[i];
    if (json[k] && typeof json[k] === 'string' && json[k].trim()) { plain = json[k]; break; }
  }
  for (let i = 0; i < htmlCandidates.length; i++) {
    const k = htmlCandidates[i];
    if (json[k] && typeof json[k] === 'string' && json[k].trim()) { html = json[k]; break; }
  }

  if (!plain && html) {
    plain = html.replace(/<\\/?[^>]+(>|$)/g, ' ').replace(/\\s+/g, ' ').trim();
  }

  return { plain, html };
}

function findAttachmentsFromItem(item) {
  const attachments = [];
  if (item.binary && typeof item.binary === 'object') {
    for (const k of Object.keys(item.binary)) {
      const b = item.binary[k];
      if (!b) continue;
      const fileName = b.fileName || b.file || k;
      const mimeType = b.mimeType || b.type || null;
      let size = b.fileSize || null;
      attachments.push({ fileName, mimeType, size, binaryProperty: k });
    }
  }
  return attachments;
}

function containsKeywords(text, list) {
  if (!text) return [];
  const lc = text.toLowerCase();
  return list.filter(function(k) { return lc.includes(k.toLowerCase()); });
}

/* ---------- Procesamiento ---------- */
for (let idx = 0; idx < items.length; idx++) {
  const it = items[idx];
  const js = it.json || {};
  const from = (js.from && js.from.text) ? js.from.text : (js.from || js.sender || null);
  const subject = js.subject || '';
  const date = js.date || null;

  const norm = normalizeTextFields(js);
  const bodyPlain = norm.plain;
  const bodyHtml = norm.html;

  const attachments = findAttachmentsFromItem(it);
  const hasAttachments = attachments.length > 0;
  const totalAttachmentSize = attachments.reduce(function(s,a){ return s + (a.size || 0); }, 0);

  // concatenación en vez de template-string para evitar conflictos al incrustar el código
  const aggregatedText = subject + '\\n' + bodyPlain + '\\n' + bodyHtml;
  const keywordsFound = containsKeywords(aggregatedText, KEYWORDS);
  const urgentFound = containsKeywords(aggregatedText, URGENT_KEYWORDS);
  const subjectRegexMatch = SUBJECT_REGEX.test(subject);

  let fromAddress = null;
  if (typeof from === 'string') {
    const m = from.match(/<([^>]+)>/);
    fromAddress = m ? m[1] : from;
  } else if (from && from.address) {
    fromAddress = from.address;
  }

  const fromDomain = fromAddress ? (String(fromAddress).split('@').pop() || '').toLowerCase() : null;
  const fromDomainWhitelisted = fromDomain ? FROM_DOMAIN_WHITELIST.indexOf(fromDomain) !== -1 : false;

  // --- Lógica de banderas (igual que en original) ---
  const isMatched = (keywordsFound.length > 0) || (urgentFound.length > 0) || subjectRegexMatch || fromDomainWhitelisted;
  const isOnlyAttachment = hasAttachments && !isMatched;

  out.push({
    json: {
      messageId: js.messageId || js.id || null,
      subject: subject,
      from: fromAddress,
      date: date,
      bodyPlain: bodyPlain,
      attachments: attachments,
      hasAttachments: hasAttachments,
      isMatched: isMatched,
      isOnlyAttachment: isOnlyAttachment,
      trigger: {
        by_keyword: keywordsFound.length > 0,
        by_urgent_keyword: urgentFound.length > 0,
        by_attachment: hasAttachments,
        by_attachment_size: totalAttachmentSize > ATTACHMENT_SIZE_THRESHOLD_BYTES,
        by_subject_regex: subjectRegexMatch,
        by_from_domain: fromDomainWhitelisted
      }
    },
    binary: it.binary
  });
}

return out;`;

  // ----------------------
  // Segundo Code node (adaptado desde tu JSON original)
  // ----------------------
  const codeNodeJs2 = `// Mode: Run Once for All Items
const items = $input.all();
const out = [];

for (let i = 0; i < items.length; i++) {
  const item = items[i];
  const binaryData = item.binary || {};
  const json = item.json || {};

  // 1. OBTENER CLIENTE DESDE EL REMITENTE (FROM)
  let rawFrom = json.from || "desconocido@sin-correo.com";

  // Limpiar: A veces viene como "Juan Perez <juan@gmail.com>"
  const emailMatch = (typeof rawFrom === 'string') ? rawFrom.match(/<([^>]+)>/) : null;
  let senderEmail = emailMatch ? emailMatch[1] : rawFrom;

  senderEmail = String(senderEmail || '').trim().toLowerCase();

  // Usar solo la parte antes del @ como posible carpeta cliente (opcional)
  let clientFolder = senderEmail;
  // clientFolder = clientFolder.split('@')[0];

  if (json.attachments && Array.isArray(json.attachments)) {
    json.attachments.forEach(function(attachment) {
      const propertyName = attachment.binaryProperty;

      if (binaryData[propertyName]) {
        const extension = (attachment.fileName && attachment.fileName.indexOf('.') !== -1)
          ? attachment.fileName.split('.').pop().toLowerCase()
          : 'bin';

        out.push({
          json: {
            id: json.messageId,
            name: attachment.fileName,
            fileName: attachment.fileName,
            clientFolder: clientFolder,
            mimeType: attachment.mimeType,
            extension: extension,
            route: "email_inbox",
            folderId: "email_trigger",
            parents: ["email_attachment"],
            emailSubject: json.subject
          },
          binary: {
            data: binaryData[propertyName]
          }
        });
      }
    });
  }
}

return out;`;

  // ----------------------
  // Construcción del workflow (IDs generadas dinámicamente)
  // ----------------------
  const workflow: any = {
    name: `Email import (${senderEmail || 'unnamed'})`,
    nodes: [
      {
        parameters: {
          format: 'resolved',
          dataPropertyAttachmentsPrefixName: '',
          options: {
            forceReconnect: 30,
            trackLastMessageId: true
          }
        },
        type: 'n8n-nodes-base.emailReadImap',
        typeVersion: 2.1,
        position: [0, 0],
        id: this.generateId(),
        name: 'Email Trigger (IMAP)',
        credentials: {
          imap: {
            id: 'IMAP_ACCOUNT_CRED_ID',
            name: 'IMAP account'
          }
        }
      },
      {
        parameters: {
          jsCode: codeNodeJs
        },
        type: 'n8n-nodes-base.code',
        typeVersion: 2,
        position: [208, 0],
        id: this.generateId(),
        name: 'Code in JavaScript'
      },
      {
        parameters: {
          rules: {
            values: [
              {
                conditions: {
                  options: { caseSensitive: false, leftValue: '', typeValidation: 'strict', version: 3 },
                  conditions: [
                    { leftValue: '={{ $json.isMatched }}', rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }
                  ],
                  combinator: 'and'
                },
                renameOutput: true,
                outputKey: 'matched_rules'
              },
              {
                conditions: {
                  options: { caseSensitive: false, leftValue: '', typeValidation: 'strict', version: 3 },
                  conditions: [
                    { leftValue: '={{ $json.isOnlyAttachment }}', rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }
                  ],
                  combinator: 'and'
                },
                renameOutput: true,
                outputKey: 'with_attachments'
              }
            ]
          },
          options: {
            fallbackOutput: 'extra',
            ignoreCase: true,
            renameFallbackOutput: 'others',
            allMatchingOutputs: false
          }
        },
        type: 'n8n-nodes-base.switch',
        typeVersion: 3.4,
        position: [400, -16],
        id: this.generateId(),
        name: 'Switch'
      },
      {
        parameters: {
          jsCode: codeNodeJs2
        },
        type: 'n8n-nodes-base.code',
        typeVersion: 2,
        position: [672, -32],
        id: this.generateId(),
        name: 'Code in JavaScript1'
      }
    ],
    connections: {
      'Email Trigger (IMAP)': { main: [ [ { node: 'Code in JavaScript', type: 'main', index: 0 } ] ] },
      'Code in JavaScript': { main: [ [ { node: 'Switch', type: 'main', index: 0 } ] ] },
      'Switch': { main: [ [ { node: 'Code in JavaScript1', type: 'main', index: 0 } ] ] }
    },
    
    settings: { executionOrder: 'v1' },
    // meta con info adicional útil (expected files, etc.)
    meta: {
        meta: {
    expectedFileNames: fileNamesMeta.map(f => f.fileName),
    expectedFileCount: fileCountNum,
    filesMeta: fileNamesMeta
  },

      expectedFileCount: fileCountNum
    },
    pinData: {}
  };
// ========== GENERAR CÓDIGO DE TRANSFORMACIÓN DINÁMICA ==========
// Construir configuraciones de archivos de macro desde el cuestionario
const homologations: any[] = [];

// Iterar sobre cada archivo de macro configurado
for (let i = 0; i < this.macroFileCount; i++) {
  const mapping = this.columnMappingPerFile[i] || {};
  const excluded = this.excludedFromMappingPerFile[i] || [];
  const macroColumns = this.macroColumnsPerFile[i] || this.macroDefaultColumns;
  
  // Construir columnas excluidas en el formato esperado
  const excludedColumns = excluded.map(colName => ({ columnName: colName }));
  
  // Construir renombres de columnas (mapeo de columna detectada -> columna de macro)
  const renamedColumns: Array<{ originalName: string; newName: string }> = [];
  for (const [detectedCol, macroCol] of Object.entries(mapping)) {
    if (macroCol) {
      renamedColumns.push({
        originalName: detectedCol,
        newName: macroCol
      });
    }
  }
  
  // Construir configuración para este archivo
  const fileConfig: any = {
    fileName: this.macroFileNames[i] || `Archivo ${i + 1}`,
    extension: 'csv', // Por defecto CSV
    fileIndex: i + 1, // Índice del archivo (1-based)
    excludedColumns: excludedColumns,
    renamedColumns: renamedColumns,
    macroColumns: macroColumns, // Columnas del formato de macro (default o custom)
    // Agregar información de concatenaciones aplicadas si existen
    appliedConcatenations: this.appliedConcatenations.length > 0 ? this.appliedConcatenations : []
  };
  
  homologations.push(fileConfig);
}


// Integrar extractors con la configuración de homologaciones
integrateExtractorsIntoWorkflow(
  workflow,
  fileNamesMeta,
  this.generateId.bind(this),
  'Code in JavaScript1',
  homologations
);

return workflow;
}



/** helper simple para generar id tipo uuid corto (reemplázalo por UUID real si quieres) */
generateId() {
  return Math.random().toString(36).slice(2, 11);
}


submit() {
    const payload = this.buildJson();
    this.isSubmitting = true;

    console.log('Enviando workflow a n8n:', payload);
    
    // Mostrar info de cada archivo de macro
    for (let i = 0; i < this.macroFileCount; i++) {
      const mapping = this.columnMappingPerFile[i] || {};
      const excluded = this.excludedFromMappingPerFile[i] || [];
      const mappedCount = Object.keys(mapping).length;
      console.log(`  - Archivo ${i + 1}:`, {
        mapeadas: mappedCount,
        excluidas: excluded.length,
        completo: this.isMacroFileConfigurationComplete(i)
      });
    }

    this.n8nService.deployWorkflow(payload)
      .pipe(
        // El bloque finalize se ejecuta al terminar la petición, sea éxito o error
        finalize(() => {
          this.isSubmitting = false;
        })
      )
      .subscribe({
        next: (response: any) => {
          Swal.fire({
            title: '¡Éxito!',
            text: 'Flujo enviado a n8n correctamente',
            icon: 'success',
            confirmButtonText: 'Entendido'
          });
          console.log('Respuesta del servidor:', response);
          this.cancel(); 
        },
        error: (error: any) => {
          console.error('Error al enviar:', error);
          Swal.fire({
            title: 'Error',
            text: error.error?.message || error.message || 'Error de conexión con el servidor',
            icon: 'error',
            confirmButtonText: 'Cerrar'
          });
        }
      });
  }

  // =============== MÉTODOS DE CARGA DE ARCHIVOS ===============
  
  triggerFileInput(fileIndex: number) {
    const fileInput = document.getElementById(`file-input-${fileIndex}`) as HTMLInputElement;
    if (fileInput) {
      fileInput.click();
    }
  }

  onFileSelected(fileIndex: number, event: any) {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validar nombre del archivo con el nombre esperado
    const fileNameControl = this.getFileNames().at(fileIndex)?.get('name');
    const expectedFileName = fileNameControl?.value || this.getFileNames().at(fileIndex)?.get('fileName')?.value;
    const expectedExt = this.getFileNames().at(fileIndex)?.get('extension')?.value;
    
    // Para archivos binarios sin extensión, no agregar '.bin' al nombre esperado
    const expectedFullName = (expectedExt === 'bin' || expectedExt === 'dat') 
      ? expectedFileName 
      : `${expectedFileName}.${expectedExt}`;

    // Validación flexible: para binarios sin extensión, verificar que coincida exactamente
    // Para otros, verificar que comience con el nombre esperado
    const isValid = (expectedExt === 'bin' || expectedExt === 'dat')
      ? file.name === expectedFileName || file.name === `${expectedFileName}.${expectedExt}`
      : file.name.startsWith(expectedFileName);

    if (!isValid) {
      const helpText = (expectedExt === 'bin' || expectedExt === 'dat')
        ? `El archivo debe llamarse exactamente "${expectedFileName}" (sin extensión) o "${expectedFileName}.${expectedExt}"`
        : `El archivo debe llamarse "${expectedFullName}" o comenzar con "${expectedFileName}"`;
      Swal.fire({
        title: 'Nombre de archivo incorrecto',
        text: helpText,
        icon: 'warning',
        confirmButtonText: 'Entendido'
      });
      return;
    }

    // Procesar el archivo
    this.processFileForMetadata(file, fileIndex);
  }

  private async processFileForMetadata(file: File, fileIndex: number) {
    try {
      const fileExt = this.getFileNames().at(fileIndex)?.get('extension')?.value?.toLowerCase();
      
      // Para archivos binarios (xlsx, xls, ods), usar métodos específicos
      let result: { columns: string[]; rows: any[]; isStructured: boolean; format?: string; reason?: string } | null = null;
      
      if (fileExt === 'xlsx') {
        result = await this.extractFromXLSX(file);
      } else if (fileExt === 'xls') {
        result = await this.extractFromXLS(file);
      } else if (fileExt === 'ods') {
        result = await this.extractFromODS(file);
      } else if (fileExt === 'docx') {
        // DOCX es un archivo binario ZIP que requiere conversión especial
        result = await this.extractFromDOCXFile(file);
      } else if (fileExt === 'doc') {
        // DOC también es binario pero no hay soporte nativo en el navegador
        // Por ahora, informar al usuario
        Swal.fire({
          title: 'Formato no soportado',
          text: 'Los archivos .DOC requieren conversión previa. Por favor, convierta el archivo a .DOCX o .TXT primero.',
          icon: 'warning',
          confirmButtonText: 'Entendido'
        });
        return;
      } else {
        // Para archivos de texto (csv, json, txt, html, xml)
        const reader = new FileReader();
        
        result = await new Promise((resolve, reject) => {
          reader.onload = (event: any) => {
            try {
              const extractedData = this.extractDataFromFile(event.target.result, fileExt);
              resolve(extractedData);
            } catch (error) {
              reject(error);
            }
          };
          reader.onerror = () => reject(new Error('Error al leer el archivo'));
          reader.readAsText(file);
        });
      }

      if (!result || result.columns.length === 0 || !result.isStructured) {
        // Limpiar el input de archivo para permitir reintento
        const inputElement = document.getElementById(`fileInput-${fileIndex}`) as HTMLInputElement;
        if (inputElement) {
          inputElement.value = '';
        }
        
        // Mensaje personalizado según el tipo de error
        let errorMsg = '❌ No se encontró un encabezado válido en el archivo.\n\n';
        
        if (result && !result.isStructured) {
          errorMsg += `El archivo fue detectado como: ${result.reason || 'texto sin estructura'}\n\n`;
          errorMsg += 'Posibles causas:\n';
          errorMsg += '• El archivo contiene texto libre sin formato tabular\n';
          errorMsg += '• No se detectaron delimitadores (comas, puntos y coma, tabs, pipes)\n';
          errorMsg += '• No hay columnas con nombres válidos\n';
          errorMsg += '• El formato no es reconocible como CSV, JSON, XML, etc.\n\n';
        } else {
          errorMsg += 'Verifica que:\n';
          errorMsg += '• El archivo contenga datos estructurados\n';
          errorMsg += '• Tenga al menos una columna con nombre\n';
          errorMsg += '• El formato sea el correcto\n\n';
        }
        
        errorMsg += 'Por favor, revisa tu archivo y vuélvelo a subir.';
        Swal.fire({
          title: 'Archivo inválido',
          html: errorMsg.replace(/\n/g, '<br>'),
          icon: 'error',
          confirmButtonText: 'Entendido'
        });
        return;
      }

      // Guardar datos del archivo
      this.uploadedFiles.set(fileIndex, { 
        file, 
        columns: result.columns, 
        sampleData: result.rows.slice(0, 2) 
      });

      // Actualizar mapa de columnas padre
      this.updateParentColumnsMap();

      // Marcar como cargado con información adicional
      Swal.fire({
        title: '¡Archivo cargado!',
        text: `${result.columns.length} columnas detectadas (${result.format})`,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      });
    } catch (error) {
      // Limpiar el input de archivo en caso de error
      const inputElement = document.getElementById(`fileInput-${fileIndex}`) as HTMLInputElement;
      if (inputElement) {
        inputElement.value = '';
      }
      
      Swal.fire({
        title: 'Error al procesar archivo',
        text: String(error),
        icon: 'error',
        confirmButtonText: 'Cerrar'
      });
    }
  }

  /**
   * Extrae datos estructurados de diferentes tipos de archivos
   * Método centralizado que usa los extractores especializados
   */
  private extractDataFromFile(fileContent: string, extension: string): { columns: string[]; rows: any[]; isStructured: boolean; format?: string; reason?: string } | null {
    const ext = extension?.toLowerCase();

    // Si no hay extensión, intentar con extractor binario
    if (!ext || ext === '' || ext === 'bin' || ext === 'dat') {
      return this.extractFromBinary(fileContent);
    }

    switch (ext) {
      case 'csv':
        return this.extractFromCSV(fileContent);
      
      case 'json':
        return this.extractFromJSON(fileContent);
      
      case 'txt':
        return this.extractFromTXT(fileContent);
      
      case 'html':
        return this.extractFromHTML(fileContent);
      
      case 'xml':
        return this.extractFromXML(fileContent);
      
      case 'xlsx':
      case 'xls':
      case 'ods':
      case 'docx':
      case 'doc':
        // Estos archivos son manejados por processFileForMetadata directamente
        return null;
      
      case 'pdf':
        // PDFs convertidos a texto se manejan con el extractor binario
        return this.extractFromBinary(fileContent);
      
      default:
        // Intentar con el extractor de texto binario por defecto
        return this.extractFromBinaryText(fileContent);
    }
  }

  /**
   * Extractor para archivos CSV (lógica existente)
   */
  private extractFromCSV(text: string): { columns: string[]; rows: any[]; isStructured: boolean; format: string } {
    const lines = text.split('\n').filter((line: string) => line.trim());
    
    // Detectar el separador automáticamente
    const headerLine = lines[0];
    let separator = ',';
    
    if (headerLine.includes('\t')) {
      separator = '\t';
    } else if (headerLine.includes('|')) {
      separator = '|';
    } else if (headerLine.includes(';') && !headerLine.includes(',')) {
      separator = ';';
    }
    
    const columns = headerLine.split(separator).map((col: string) => col.trim());
    const rows: any[] = [];
    
    // Leer solo primeras 2 filas de datos
    for (let i = 1; i < Math.min(3, lines.length); i++) {
      const rowValues = lines[i].split(separator).map((v: string) => v.trim());
      const rowObj: any = {};
      columns.forEach((col, idx) => {
        rowObj[col] = rowValues[idx] || '';
      });
      rows.push(rowObj);
    }

    return { columns, rows, isStructured: true, format: 'csv' };
  }

  /**
   * Extractor para archivos JSON (lógica existente)
   */
  private extractFromJSON(text: string): { columns: string[]; rows: any[]; isStructured: boolean; format: string } {
    const data = JSON.parse(text);
    const dataArray = Array.isArray(data) ? data : [data];
    
    if (dataArray.length > 0) {
      const columns = Object.keys(dataArray[0]);
      const rows = dataArray.slice(0, 2);
      return { columns, rows, isStructured: true, format: 'json' };
    }

    return { columns: [], rows: [], isStructured: false, format: 'json' };
  }

  /**
   * Extractor para archivos TXT
   * Replica la lógica de Code in JavaScript29 y Code in JavaScript9 de n8n
   */
  private extractFromTXT(text: string): { columns: string[]; rows: any[]; isStructured: boolean; format?: string; reason?: string } {
    // Eliminar BOM si existe
    text = text.replace(/^\uFEFF/, '').trim();

    if (!text) {
      return { columns: [], rows: [], isStructured: false, reason: 'empty_text' };
    }

    // Dividir en líneas
    const linesAll = text.split(/\r?\n/);
    const lines = linesAll.map(l => l.trim()).filter(l => l !== '');

    // regex para detectar líneas key:value (soporta letras Unicode)
    const kvLineRegex = /^[\p{L}\d _\-.]+:\s*/u;

    // 1) Detectar key:value multilinea
    const kvMatches = lines.filter(l => kvLineRegex.test(l));
    
    if (kvMatches.length >= Math.floor(lines.length * 0.6) && kvMatches.length > 0) {
      // Formato key:value detectado
      const obj: any = {};
      const columns: string[] = [];

      for (const l of kvMatches) {
        const idx = l.indexOf(':');
        if (idx === -1) continue;
        
        const key = l.slice(0, idx).trim();
        let value = l.slice(idx + 1).trim();
        
        if (value === 'null') value = '';
        
        obj[key] = value;
        if (!columns.includes(key)) {
          columns.push(key);
        }
      }

      return { columns, rows: [obj], isStructured: true, format: 'key_value_multiline' };
    }

    // 2) Detectar tablas de ancho fijo (No estructurado)
    const hasMultipleSpaces = lines.some(l => /\s{2,}/.test(l));
    const headerLine = linesAll[0] || '';
    const hasSeparators = headerLine.includes(',') || 
                          headerLine.includes(';') || 
                          headerLine.includes('\t') || 
                          headerLine.includes('|');

    if (hasMultipleSpaces && !hasSeparators) {
      return {
        columns: ['text_content'],
        rows: [{ text_content: text }],
        isStructured: false,
        reason: 'fixed_width_table_detected'
      };
    }

    // 3) Texto libre (No estructurado)
    return {
      columns: ['content'],
      rows: [{ content: text }],
      isStructured: false,
      reason: 'free_text'
    };
  }

  /**
   * Extractor para archivos HTML
   * Replica la lógica de Code in JavaScript30 y Code in JavaScript4 de n8n
   */
  private extractFromHTML(htmlText: string): { columns: string[]; rows: any[]; isStructured: boolean; format?: string; reason?: string } {
    // Eliminar BOM si existe
    htmlText = htmlText.replace(/^\uFEFF/, '');

    if (!htmlText.trim()) {
      return { columns: [], rows: [], isStructured: false, reason: 'empty_html_text' };
    }

    const lower = htmlText.toLowerCase();

    // ========== 1. LÓGICA TABLAS HTML (Prioridad 1) ==========
    if (lower.includes('<table')) {
      try {
        const trs = Array.from(htmlText.matchAll(/<tr[\s\S]*?<\/tr>/gi)).map(m => m[0]);
        const rows = trs.map(tr => {
          return Array.from(tr.matchAll(/<(td|th)[^>]*>([\s\S]*?)<\/\1>/gi)).map(c => 
            this.decodeHtmlEntities(this.stripTags(c[2]))
          );
        }).filter(r => r.length);

        if (rows.length >= 2) {
          const headers = rows[0];
          const dataRows: any[] = [];
          
          rows.slice(1).slice(0, 2).forEach(r => {
            const obj: any = {};
            headers.forEach((h, i) => {
              obj[h || `col${i + 1}`] = String(r[i] ?? '').trim();
            });
            dataRows.push(obj);
          });

          return { columns: headers, rows: dataRows, isStructured: true, format: 'html_table_row' };
        }
      } catch {
        // Si falla el parsing de tabla, continuar con otros métodos
      }
    }

    // ========== 2. LIMPIEZA PARA TEXTO PLANO ==========
    let cleaned = htmlText
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<\/(p|div|br)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ');

    cleaned = this.decodeHtmlEntities(cleaned)
      .replace(/\r\n/g, '\n')
      .replace(/\n{2,}/g, '\n')
      .trim();

    const lines = cleaned.split('\n').map(l => l.trim()).filter(Boolean);

    if (!lines.length) {
      return {
        columns: ['content'],
        rows: [{ content: htmlText }],
        isStructured: false,
        reason: 'no_text_after_cleaning'
      };
    }

    // ========== 3. DETECTAR SEPARADOR Y PROBAR KEY-VALUE INLINE (Prioridad 2) ==========
    const headerLine = lines[0];
    const seps = [',', ';', '\t', '|'];
    let bestSep: string | null = null;
    let max = -1;

    for (const s of seps) {
      const regex = new RegExp(`\\${s}`, 'g');
      const count = (headerLine.match(regex) || []).length;
      if (count > max) {
        max = count;
        bestSep = s;
      }
    }

    // Si no hay separador claro, o si hay uno, intentamos KV Inline
    const trySep = bestSep || seps.find(s => headerLine.includes(s));
    if (trySep) {
      const tokens = headerLine.split(trySep).map(t => t.trim());
      const kv = this.tryParseKeyValueWithNumericJoin(tokens);
      if (kv) {
        const columns = Object.keys(kv);
        return { columns, rows: [kv], isStructured: true, format: 'key_value_inline' };
      }
    }

    // ========== 4. SI NO ES KV, PROBAR TABLA CSV-LIKE ==========
    if (bestSep && max > 0) {
      const csvRows = this.parseSimpleCSVLines(lines, bestSep);
      if (csvRows && csvRows.length >= 2) {
        const headers = csvRows[0];
        const dataRows: any[] = [];

        csvRows.slice(1).slice(0, 2).forEach(r => {
          const obj: any = {};
          headers.forEach((h, i) => {
            obj[h || `col${i + 1}`] = String(r[i] ?? '').trim();
          });
          dataRows.push(obj);
        });

        return { columns: headers, rows: dataRows, isStructured: true, format: 'table_row' };
      }
    }

    // ========== 5. SI TODO FALLA -> FREE TEXT ==========
    return {
      columns: ['content'],
      rows: [{ content: cleaned }],
      isStructured: false,
      reason: 'unable_to_parse_table'
    };
  }

  // ========== MÉTODOS AUXILIARES PARA HTML ==========

  private stripTags(s: string): string {
    return s.replace(/<[^>]+>/g, '').trim();
  }

  private parseSimpleCSVLines(linesArr: string[], delim: string): string[][] {
    const joined = linesArr.join('\n');
    const rows: string[][] = [];
    let cur = '';
    let row: string[] = [];
    let inQuotes = false;
    let i = 0;

    while (i < joined.length) {
      const ch = joined[i];
      
      if (ch === '"') {
        if (inQuotes && joined[i + 1] === '"') {
          cur += '"';
          i += 2;
          continue;
        }
        inQuotes = !inQuotes;
        i++;
        continue;
      }
      
      if (!inQuotes && ch === delim) {
        row.push(cur);
        cur = '';
        i++;
        continue;
      }
      
      if (!inQuotes && ch === '\n') {
        row.push(cur);
        rows.push(row);
        row = [];
        cur = '';
        i++;
        continue;
      }
      
      if (!inQuotes && ch === '\r') {
        if (joined[i + 1] === '\n') i++;
        row.push(cur);
        rows.push(row);
        row = [];
        cur = '';
        i++;
        continue;
      }
      
      cur += ch;
      i++;
    }

    if (cur !== '' || row.length) {
      row.push(cur);
      rows.push(row);
    }

    return rows;
  }

  private tryParseKeyValueWithNumericJoin(tokens: string[]): any | null {
    const obj: any = {};
    let i = 0;
    const n = tokens.length;

    while (i < n) {
      const rawKey = (tokens[i] ?? '').trim();
      if (rawKey === '') return null;

      const j = i + 1;
      if (j >= n) return null;

      let valueParts = [(tokens[j] ?? '').trim()];
      let k = j;

      while (k + 1 < n) {
        const look = (tokens[k + 1] ?? '').trim();
        
        // Si el siguiente token es un número pequeño (1-3 dígitos)
        if (/^\d{1,3}$/.test(look)) {
          valueParts.push(look);
          k++;
          continue;
        }
        
        // Si ambos son numéricos con comas/puntos
        if (/^[\d.,]+$/.test(look) && /^[\d.,]+$/.test(valueParts[valueParts.length - 1])) {
          valueParts.push(look);
          k++;
          continue;
        }
        
        break;
      }

      const value = valueParts.join(',');
      obj[rawKey] = value;
      i = k + 1;
    }

    return obj;
  }

  /**
   * Extractor para archivos XML
   * Replica la lógica de Code in JavaScript31 y Code in JavaScript5 de n8n
   */
  private extractFromXML(xmlText: string): { columns: string[]; rows: any[]; isStructured: boolean; format?: string; reason?: string } {
    // Eliminar BOM si existe
    xmlText = xmlText.replace(/^\uFEFF/, '');

    if (!xmlText || !xmlText.trim()) {
      return { columns: [], rows: [], isStructured: false, reason: 'empty_xml' };
    }

    // 1) Buscar etiquetas <registro>
    const registros = Array.from(xmlText.matchAll(/<registro\b[^>]*>([\s\S]*?)<\/registro>/gi));

    if (!registros.length) {
      return {
        columns: ['content'],
        rows: [{ content: xmlText.substring(0, 1000) }], // Guardamos un fragmento
        isStructured: false,
        reason: 'xml_no_records'
      };
    }

    // 2) Extraer campos por cada registro
    const rows: any[] = [];
    const columnsSet = new Set<string>();

    for (const r of registros) {
      const inner = r[1] ?? '';
      const fields = Array.from(inner.matchAll(/<([^>\s\/]+)[^>]*>([\s\S]*?)<\/\1>/g));
      const obj: any = {};

      for (const f of fields) {
        const key = f[1];
        const value = f[2];
        obj[key] = value;
        columnsSet.add(key);
      }

      // Solo tomar los primeros 2 registros para sample
      if (rows.length < 2) {
        rows.push(obj);
      }
    }

    const columns = Array.from(columnsSet);

    return {
      columns: columns,
      rows: rows,
      isStructured: true,
      format: 'xml_record'
    };
  }

  /**
   * Extrae datos de archivos ODS (OpenDocument Spreadsheet)
   * Replica la lógica de Extract from File9 y Code in JavaScript11
   * Nota: Usa la librería xlsx para parsear el archivo
   */
  private async extractFromODS(file: File): Promise<{ columns: string[]; rows: any[]; isStructured: boolean; format?: string; reason?: string } | null> {
    try {
      // Importar xlsx dinámicamente
      const XLSX = await import('xlsx');
      
      // Leer el archivo como array buffer
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      
      // Obtener la primera hoja
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      
      // Convertir a JSON
      const jsonData = XLSX.utils.sheet_to_json(worksheet);
      
      if (!jsonData || jsonData.length === 0) {
        return { columns: [], rows: [], isStructured: false, reason: 'empty_ods' };
      }
      
      const rows: any[] = [];
      const columnsSet = new Set<string>();
      
      for (const rowData of jsonData) {
        // Limpiar metadatos si existen
        const { source, ...pureData } = rowData as any;
        
        // Validación de fila vacía
        const isEmpty = Object.values(pureData).every(val => 
          val === '' || val === null || val === undefined
        );
        
        if (Object.keys(pureData).length === 0 || isEmpty) {
          continue; // Saltamos filas vacías
        }
        
        // Agregar columnas
        Object.keys(pureData).forEach(key => columnsSet.add(key));
        
        // Solo tomar las primeras 2 filas para sample
        if (rows.length < 2) {
          rows.push(pureData);
        }
      }
      
      const columns = Array.from(columnsSet);
      
      return {
        columns: columns,
        rows: rows,
        isStructured: true,
        format: 'tabular_row'
      };
    } catch (error) {
      console.error('Error leyendo archivo ODS:', error);
      return null;
    }
  }

  /**
   * Extrae datos de archivos XLS (Excel 97-2003)
   * Replica la lógica de Extract from File7 y Code in JavaScript12
   * Nota: Usa la librería xlsx para parsear el archivo
   */
  private async extractFromXLS(file: File): Promise<{ columns: string[]; rows: any[]; isStructured: boolean; format?: string; reason?: string } | null> {
    try {
      // Importar xlsx dinámicamente
      const XLSX = await import('xlsx');
      
      // Leer el archivo como array buffer
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      
      // Obtener la primera hoja
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      
      // Convertir a JSON
      const jsonData = XLSX.utils.sheet_to_json(worksheet);
      
      if (!jsonData || jsonData.length === 0) {
        return { columns: [], rows: [], isStructured: false, reason: 'empty_xls' };
      }
      
      const rows: any[] = [];
      const columnsSet = new Set<string>();
      
      for (const rowData of jsonData) {
        // Limpiar metadatos si existen
        const { source, ...pureData } = rowData as any;
        
        // Validación de fila vacía (Excel es famoso por generar filas con celdas vacías)
        const isEmpty = Object.values(pureData).every(val => 
          val === '' || val === null || val === undefined
        );
        
        if (Object.keys(pureData).length === 0 || isEmpty) {
          continue; // Saltamos filas vacías
        }
        
        // Agregar columnas
        Object.keys(pureData).forEach(key => columnsSet.add(key));
        
        // Solo tomar las primeras 2 filas para sample
        if (rows.length < 2) {
          rows.push(pureData);
        }
      }
      
      const columns = Array.from(columnsSet);
      
      return {
        columns: columns,
        rows: rows,
        isStructured: true,
        format: 'tabular_row'
      };
    } catch (error) {
      console.error('Error leyendo archivo XLS:', error);
      return null;
    }
  }

  /**
   * Extrae datos de archivos XLSX (Excel 2007+)
   * Replica la lógica de Extract from File8 y Code in JavaScript13
   * Nota: Usa la librería xlsx para parsear el archivo
   */
  private async extractFromXLSX(file: File): Promise<{ columns: string[]; rows: any[]; isStructured: boolean; format?: string; reason?: string } | null> {
    try {
      // Importar xlsx dinámicamente
      const XLSX = await import('xlsx');
      
      // Leer el archivo como array buffer
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      
      // Obtener la primera hoja
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      
      // Convertir a JSON
      const jsonData = XLSX.utils.sheet_to_json(worksheet);
      
      if (!jsonData || jsonData.length === 0) {
        return { columns: [], rows: [], isStructured: false, reason: 'empty_xlsx' };
      }
      
      const rows: any[] = [];
      const columnsSet = new Set<string>();
      
      for (const rowData of jsonData) {
        // Extraemos solo los datos reales de la fila, omitiendo 'source' si ya viniera
        const { source, ...pureData } = rowData as any;
        
        // Validación de fila vacía (Evita filas fantasma de Excel)
        const isEmpty = Object.values(pureData).every(val => 
          val === '' || val === null || val === undefined
        );
        
        if (Object.keys(pureData).length === 0 || isEmpty) {
          continue; // Saltamos filas vacías
        }
        
        // Agregar columnas
        Object.keys(pureData).forEach(key => columnsSet.add(key));
        
        // Solo tomar las primeras 2 filas para sample
        if (rows.length < 2) {
          rows.push(pureData);
        }
      }
      
      const columns = Array.from(columnsSet);
      
      return {
        columns: columns,
        rows: rows,
        isStructured: true,
        format: 'tabular_row'
      };
    } catch (error) {
      console.error('Error leyendo archivo XLSX:', error);
      return null;
    }
  }

  /**
   * Extrae datos de archivos binarios sin extensión o PDF convertidos a texto
   * Replica la lógica de Code in JavaScript32
   */
  private extractFromBinary(text: string): { columns: string[]; rows: any[]; isStructured: boolean; format?: string; reason?: string } {
    // Eliminar BOM si existe
    text = text.replace(/^\uFEFF/, '').trim();

    if (!text) {
      return { columns: [], rows: [], isStructured: false, reason: 'empty_text' };
    }

    const linesAll = text.split(/\r?\n/);
    const lines = linesAll.map(l => l.trim()).filter(l => l !== '');

    // 1) Detectar key:value multilínea (60% threshold)
    const kvLineRegex = /^[\p{L}\d _\-.]+:\s*/u;
    const threshold = Math.max(1, Math.ceil(lines.length * 0.6));
    const kvMatches = lines.filter(l => kvLineRegex.test(l));

    if (kvMatches.length >= threshold) {
      const obj: any = {};

      for (const l of kvMatches) {
        const idx = l.indexOf(':');
        if (idx === -1) continue;
        
        const k = l.slice(0, idx).trim();
        const v = l.slice(idx + 1).trim();
        
        // Ignorar valores vacíos o 'null' literal
        if (v === '' || v === 'null') continue;
        
        obj[k] = v;
      }

      if (Object.keys(obj).length === 0) {
        return {
          columns: ['content'],
          rows: [{ content: text }],
          isStructured: false,
          reason: 'free_text_or_empty_kv'
        };
      }

      console.log('[DEBUG BINARY] KV format detected! Columns:', Object.keys(obj));
      // Las columnas se extraen de las claves del objeto
      return {
        columns: Object.keys(obj),
        rows: [obj],
        isStructured: true,
        format: 'key_value_multiline'
      };
    }

    // 2) Intentar detectar key-value inline con delimitadores (como en DOCX)
    if (lines.length === 1) {
      // Detectar delimitador
      const candidates = [',', ';', '\t', '|'];
      let bestSep = null;
      let bestCount = 0;
      
      for (const sep of candidates) {
        const count = (lines[0].match(new RegExp(`\\${sep}`, 'g')) || []).length;
        if (count > bestCount) {
          bestCount = count;
          bestSep = sep;
        }
      }
      
      if (bestSep && bestCount >= 2) {
        const values = lines[0].split(bestSep).map(v => v.trim());
        
        // Si hay número par de valores, intentar como key-value inline
        if (values.length >= 2 && values.length % 2 === 0) {
          const obj: any = {};
          for (let i = 0; i < values.length; i += 2) {
            const k = values[i] || `col${i}`;
            const v = values[i + 1] || "";
            if (k && v !== "") {
              obj[k] = v;
            }
          }
          
          if (Object.keys(obj).length > 0) {
            return {
              columns: Object.keys(obj),
              rows: [obj],
              isStructured: true,
              format: 'key_value_inline'
            };
          }
        }
      }
    }
    
    // 3) Detectar tablas de ancho fijo o texto libre
    const hasMultipleSpaces = lines.some(l => /\s{2,}/.test(l));
    const headerLine = linesAll[0] || '';
    const hasSeparators = headerLine.includes(',') || headerLine.includes(';') || 
                         headerLine.includes('\t') || headerLine.includes('|');

    if (hasMultipleSpaces && !hasSeparators) {
      return {
        columns: ['content'],
        rows: [{ content: text }],
        isStructured: false,
        reason: 'fixed_width_table_detected'
      };
    }

    console.log('[DEBUG BINARY] Returning as free_text');
    return {
      columns: ['content'],
      rows: [{ content: text }],
      isStructured: false,
      reason: 'free_text'
    };
  }

  /**
   * Extrae datos de archivos binarios con texto estructurado
   * Replica la lógica de Code in JavaScript2
   * Maneja CSV-like, key:value inline y formatos tabulares
   */
  private extractFromBinaryText(text: string): { columns: string[]; rows: any[]; isStructured: boolean; format?: string; reason?: string } {
    // Eliminar BOM si existe
    text = text.replace(/^\uFEFF/, '').trim();

    if (!text) {
      return { columns: [], rows: [], isStructured: false, reason: 'empty_payload' };
    }

    // Función auxiliar para parsear valores numéricos
    const parseValue = (value: any): any => {
      if (value === undefined || value === null) return null;
      const s = value.toString().trim();
      if (s === '') return null;
      if (!/[0-9]/.test(s)) return s;
      
      // Formatos numéricos: 1.234,56 o 1,234.56
      if (/^\d{1,3}(\.\d{3})+,\d+$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'));
      if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ''));
      if (/^\d+(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''));
      if (/^\d+,\d+$/.test(s)) return Number(s.replace(',', '.'));
      if (!isNaN(Number(s))) return Number(s);
      
      return s;
    };

    // Función para unir fragmentos numéricos separados por coma (1,234,567)
    const mergeNumericFragments = (tokens: string[], sep: string): string[] => {
      if (sep !== ',') return tokens;
      
      const outArr: string[] = [];
      let i = 0;
      
      while (i < tokens.length) {
        const t = tokens[i];
        if (/^\d{1,3}$/.test(t) && i + 1 < tokens.length && /^\d{1,3}$/.test(tokens[i + 1])) {
          let j = i + 1;
          while (j < tokens.length && /^\d{1,3}$/.test(tokens[j])) j++;
          outArr.push(tokens.slice(i, j).join(','));
          i = j;
        } else {
          outArr.push(t);
          i++;
        }
      }
      
      return outArr;
    };

    // Normalizar líneas
    const normalizedText = text.replace(/\r\n/g, '\n').trim();
    const lines = normalizedText.split('\n').map(l => l.trim()).filter(l => l.length > 0);

    // Heurística narrativa: detectar texto libre
    const wordCount = normalizedText.split(/\s+/).length;
    if (wordCount > 20 && /[.!?]/.test(normalizedText)) {
      return {
        columns: ['content'],
        rows: [{ content: normalizedText }],
        isStructured: false,
        reason: 'free_text_detected'
      };
    }

    // Detectar mejor delimitador
    const candidates = [',', ';', '\t', '|'];
    let bestSep: string | null = null;
    let maxCount = -1;

    for (const sep of candidates) {
      const count = (lines[0]?.split(sep).length || 1) - 1;
      if (count > maxCount) {
        maxCount = count;
        bestSep = sep;
      }
    }

    if (!bestSep || maxCount === 0) {
      return {
        columns: ['content'],
        rows: [{ content: normalizedText }],
        isStructured: false,
        reason: 'no_structure_found'
      };
    }

    // Procesar filas con el delimitador detectado
    const rows = lines.map(l => l.split(bestSep!).map(v => v.trim()));
    const processedRows = (bestSep === ',') 
      ? rows.map(r => mergeNumericFragments(r, bestSep!)) 
      : rows;

    // Caso 1: Key:Value Inline (una sola fila con pares)
    if (processedRows.length === 1 && processedRows[0].length >= 2 && processedRows[0].length % 2 === 0) {
      const obj: any = {};

      for (let i = 0; i < processedRows[0].length; i += 2) {
        const key = processedRows[0][i] || `col${i}`;
        const value = parseValue(processedRows[0][i + 1]);
        obj[key] = value;
      }

      // Las columnas se extraen de las claves del objeto
      return {
        columns: Object.keys(obj),
        rows: [obj],
        isStructured: true,
        format: 'key_value_inline'
      };
    }

    // Caso 2: Tabular (múltiples filas) - Solo tomar las primeras 2 filas como sample
    if (processedRows.length >= 2) {
      const headers = processedRows[0].map((h, i) => (h || `col${i + 1}`).toString().trim());
      const dataRows: any[] = [];
      
      processedRows.slice(1, 3).forEach(values => {  // Solo tomar 2 filas de datos
        const rowObj: any = {};
        headers.forEach((h, i) => {
          rowObj[h] = parseValue(values[i]);
        });
        dataRows.push(rowObj);
      });

      return {
        columns: headers,
        rows: dataRows,
        isStructured: true,
        format: 'tabular_row'
      };
    }

    return {
      columns: ['content'],
      rows: [{ content: normalizedText }],
      isStructured: false,
      reason: 'unknown_format'
    };
  }

  private updateParentColumnsMap() {
    this.allParentColumns.clear();
    
    this.uploadedFiles.forEach((fileData, fileIndex) => {
      fileData.columns.forEach(col => {
        if (!this.allParentColumns.has(col)) {
          this.allParentColumns.set(col, new Set());
        }
        this.allParentColumns.get(col)!.add(fileIndex);
      });
    });

    // Mapear automáticamente columnas que coincidan exactamente
    this.autoMapMatchingColumns();
  }

  isFileUploaded(fileIndex: number): boolean {
    return this.uploadedFiles.has(fileIndex);
  }

  getUploadedFilesCount(): number {
    return this.uploadedFiles.size;
  }

  getAllColumnsReady(): boolean {
    return this.getUploadedFilesCount() === this.fileCount;
  }

  // Modal de previsualización de columnas
  openColumnsPreview() {
    this.showColumnsPreview = true;
  }

  closeColumnsPreview() {
    this.showColumnsPreview = false;
  }

  openFinalColumnsPreview() {
    this.showFinalColumnsPreview = true;
    this.finalColumnsViewed = true; // Marcar como visto para quitar el parpadeo
  }

  closeFinalColumnsPreview() {
    this.showFinalColumnsPreview = false;
  }

  // =============== MÉTODOS PARA MAPEO DE COLUMNAS DE MACRO ===============
  
  openCustomHeaderFileInput() {
    const input = document.getElementById('custom-header-input') as HTMLInputElement;
    if (input) {
      input.click();
    }
  }

  onCustomHeaderFileSelected(event: any) {
    const file = event.target.files?.[0];
    if (!file) return;

    this.customHeaderFile = file;
    const reader = new FileReader();
    
    reader.onload = (e: any) => {
      try {
        const text = e.target.result;
        const lines = text.split('\n').filter((line: string) => line.trim().length > 0);
        
        if (lines.length === 0) {
          Swal.fire({
            title: 'Encabezado no encontrado',
            text: 'No se encontró encabezado. Revisa tu documento e inténtalo nuevamente.',
            icon: 'error',
            confirmButtonText: 'Entendido'
          });
          this.customHeaderFilesPerMacroFile[this.selectedMacroFileTab] = null;
          event.target.value = ''; // Reset input
          return;
        }
        
        // Tomar solo la primera línea (encabezado)
        const headerLine = lines[0].trim();
        
        // Intentar detectar el separador (coma, punto y coma, pipe, tabulación)
        let separator = ',';
        if (headerLine.includes('\t')) {
          separator = '\t';
        } else if (headerLine.includes('|')) {
          separator = '|';
        } else if (headerLine.includes(';') && !headerLine.includes(',')) {
          separator = ';';
        }
        
        const customColumns = headerLine.split(separator).map((col: string) => col.trim()).filter(Boolean);
        
        if (customColumns.length === 0) {
          Swal.fire({
            title: 'Encabezado inválido',
            text: 'No se encontró encabezado válido. Revisa tu documento e inténtalo nuevamente.',
            icon: 'error',
            confirmButtonText: 'Entendido'
          });
          this.customHeaderFilesPerMacroFile[this.selectedMacroFileTab] = null;
          event.target.value = ''; // Reset input
          return;
        }
        
        // Asignar columnas al archivo de macro activo
        this.macroColumnsPerFile[this.selectedMacroFileTab] = customColumns;
        this.customHeaderFilesPerMacroFile[this.selectedMacroFileTab] = file;
        
        // Limpiar mapeos anteriores y exclusiones para empezar con el nuevo encabezado (archivo actual)
        if (this.columnMappingPerFile[this.selectedMacroFileTab]) {
          this.columnMappingPerFile[this.selectedMacroFileTab] = {};
          this.excludedFromMappingPerFile[this.selectedMacroFileTab] = [];
        }
        
        // Mapear automáticamente columnas que coincidan con el nuevo encabezado
        const autoMapped = this.autoMapMatchingColumns();
        
        if (autoMapped > 0) {
          Swal.fire({
            title: '¡Encabezado cargado!',
            html: `<strong>${customColumns.length}</strong> columnas detectadas<br><strong>${autoMapped}</strong> columnas mapeadas automáticamente`,
            icon: 'success',
            confirmButtonText: 'Entendido'
          });
        } else {
          Swal.fire({
            title: '¡Encabezado cargado!',
            text: `${customColumns.length} columnas detectadas`,
            icon: 'success',
            timer: 2000,
            showConfirmButton: false
          });
        }
        
      } catch (error) {
        Swal.fire({
          title: 'Error al leer archivo',
          text: 'Error al leer el archivo de encabezados. Verifica que el archivo sea legible.',
          icon: 'error',
          confirmButtonText: 'Cerrar'
        });
        console.error(error);
        this.customHeaderFilesPerMacroFile[this.selectedMacroFileTab] = null;
        event.target.value = ''; // Reset input
      }
    };
    
    reader.onerror = () => {
      Swal.fire({
        title: 'Error al leer archivo',
        text: 'No se pudo leer el archivo. Verifica que el formato sea válido.',
        icon: 'error',
        confirmButtonText: 'Cerrar'
      });
      this.customHeaderFilesPerMacroFile[this.selectedMacroFileTab] = null;
      event.target.value = ''; // Reset input
    };
    
    reader.readAsText(file);
  }

  resetToDefaultMacroColumns() {
    // Resetear las columnas del archivo activo al default
    this.macroColumnsPerFile[this.selectedMacroFileTab] = [...this.macroDefaultColumns];
    this.customHeaderFilesPerMacroFile[this.selectedMacroFileTab] = null;
    
    // Resetear el input de archivo para permitir cargar otro encabezado
    const input = document.getElementById('custom-header-input') as HTMLInputElement;
    if (input) {
      input.value = '';
    }
    
    // Limpiar mapeos anteriores y exclusiones para empezar de cero (archivo actual)
    if (this.columnMappingPerFile[this.selectedMacroFileTab]) {
      this.columnMappingPerFile[this.selectedMacroFileTab] = {};
      this.excludedFromMappingPerFile[this.selectedMacroFileTab] = [];
    }
    
    // Mapear automáticamente columnas que coincidan con el formato predeterminado
    const autoMapped = this.autoMapMatchingColumns();
    
    if (autoMapped > 0) {
      Swal.fire({
        title: '¡Formato restaurado!',
        html: `Restaurado al formato predeterminado<br><strong>${autoMapped}</strong> columnas mapeadas automáticamente`,
        icon: 'success',
        confirmButtonText: 'Entendido'
      });
    } else {
      Swal.fire({
        title: '¡Formato restaurado!',
        text: 'Restaurado al formato predeterminado',
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      });
    }
  }

  // ============ M\u00c9TODOS PARA M\u00daLTIPLES ARCHIVOS DE MACRO ============
  
  onMacroFileCountChange(count: number) {
    this.macroFileCount = count;
    
    // Inicializar arrays para cada archivo
    this.columnMappingPerFile = [];
    this.excludedFromMappingPerFile = [];
    this.macroFileNames = [];
    this.macroColumnsPerFile = [];
    this.customHeaderFilesPerMacroFile = [];
    
    for (let i = 0; i < count; i++) {
      this.columnMappingPerFile.push({});
      this.excludedFromMappingPerFile.push([]);
      this.macroFileNames.push(`Archivo ${i + 1}`);
      this.macroColumnsPerFile.push([...this.macroDefaultColumns]); // Cada archivo inicia con default
      this.customHeaderFilesPerMacroFile.push(null); // Sin archivo personalizado
    }
    
    // Seleccionar el primer archivo por defecto
    this.selectedMacroFileTab = 0;
  }
  
  selectMacroFileTab(index: number) {
    this.selectedMacroFileTab = index;
  }
  
  getMacroFileIndexes(): number[] {
    return Array.from({ length: this.macroFileCount }, (_, i) => i);
  }
  
  // Métodos adaptados para trabajar con el archivo actual seleccionado
  mapDetectedColumnToMacro(detectedColumn: string, macroColumn: string) {
    if (this.columnMappingPerFile[this.selectedMacroFileTab]) {
      this.columnMappingPerFile[this.selectedMacroFileTab][detectedColumn] = macroColumn;
    }
  }

  unmapDetectedColumn(detectedColumn: string) {
    if (this.columnMappingPerFile[this.selectedMacroFileTab]) {
      delete this.columnMappingPerFile[this.selectedMacroFileTab][detectedColumn];
    }
  }

  /**
   * Mapea automáticamente las columnas detectadas que coincidan exactamente
   * con las columnas de la macro (predeterminadas o personalizadas)
   */
  autoMapMatchingColumns() {
    let autoMappedCount = 0;
    const detectedColumns = Array.from(this.allParentColumns.keys());
    const currentMapping = this.columnMappingPerFile[this.selectedMacroFileTab] || {};
    const currentExcluded = this.excludedFromMappingPerFile[this.selectedMacroFileTab] || [];
    
    detectedColumns.forEach(detectedCol => {
      // Solo mapear si:
      // 1. No está ya mapeada
      // 2. No está excluida
      // 3. Existe una columna de macro con el mismo nombre exacto
      const activeMacroColumns = this.macroColumnsPerFile[this.selectedMacroFileTab] || this.macroDefaultColumns;
      if (!currentMapping[detectedCol] && 
          !currentExcluded.includes(detectedCol) &&
          activeMacroColumns.includes(detectedCol)) {
        currentMapping[detectedCol] = detectedCol;
        autoMappedCount++;
      }
    });

    if (autoMappedCount > 0) {
    }

    return autoMappedCount;
  }

  getMappedMacroColumn(detectedColumn: string): string | null {
    const currentMapping = this.columnMappingPerFile[this.selectedMacroFileTab] || {};
    return currentMapping[detectedColumn] || null;
  }

  toggleExcludeFromMapping(columnName: string) {
    const currentExcluded = this.excludedFromMappingPerFile[this.selectedMacroFileTab] || [];
    const currentMapping = this.columnMappingPerFile[this.selectedMacroFileTab] || {};
    
    const index = currentExcluded.indexOf(columnName);
    if (index >= 0) {
      currentExcluded.splice(index, 1);
    } else {
      currentExcluded.push(columnName);
      // Si estaba mapeada, eliminar el mapeo
      delete currentMapping[columnName];
    }
  }

  isExcludedFromMapping(columnName: string): boolean {
    const currentExcluded = this.excludedFromMappingPerFile[this.selectedMacroFileTab] || [];
    return currentExcluded.includes(columnName);
  }

  getAvailableMacroColumnsForMapping(): string[] {
    // Obtener columnas de macro que aún no están asignadas (archivo actual)
    const currentMapping = this.columnMappingPerFile[this.selectedMacroFileTab] || {};
    const mappedMacroColumns = new Set(Object.values(currentMapping));
    const activeMacroColumns = this.macroColumnsPerFile[this.selectedMacroFileTab] || this.macroDefaultColumns;
    return activeMacroColumns.filter(col => !mappedMacroColumns.has(col));
  }

  getMappingCompletionPercentage(): number {
    const currentMapping = this.columnMappingPerFile[this.selectedMacroFileTab] || {};
    const currentExcluded = this.excludedFromMappingPerFile[this.selectedMacroFileTab] || [];
    
    const detectedColumns = Array.from(this.allParentColumns.keys());
    const nonExcluded = detectedColumns.filter(col => !currentExcluded.includes(col));
    if (nonExcluded.length === 0) return 100;
    
    const mapped = nonExcluded.filter(col => currentMapping[col]).length;
    return Math.round((mapped / nonExcluded.length) * 100);
  }

  // Devuelve las columnas de macro disponibles para una columna detectada específica
  // (excluye las ya asignadas a otras columnas, pero incluye la actualmente asignada a esta)
  getAvailableMacroColumns(detectedColumnName: string): string[] {
    const currentMapping = this.columnMappingPerFile[this.selectedMacroFileTab] || {};
    const currentAssignment = currentMapping[detectedColumnName];
    const usedColumns = new Set<string>();
    const activeMacroColumns = this.macroColumnsPerFile[this.selectedMacroFileTab] || this.macroDefaultColumns;
    
    // Recopilar todas las columnas macro ya asignadas (excepto la actual)
    for (const [detectedCol, macroCol] of Object.entries(currentMapping)) {
      if (detectedCol !== detectedColumnName && macroCol) {
        usedColumns.add(macroCol);
      }
    }
    
    // Retornar columnas no usadas + la columna actualmente asignada (si existe)
    return activeMacroColumns.filter(col => !usedColumns.has(col) || col === currentAssignment);
  }
  
  // Métodos auxiliares para el template
  getCurrentMacroColumns(): string[] {
    return this.macroColumnsPerFile[this.selectedMacroFileTab] || this.macroDefaultColumns;
  }
  
  hasCustomHeaderForCurrentFile(): boolean {
    return this.customHeaderFilesPerMacroFile[this.selectedMacroFileTab] !== null;
  }
  
  getCurrentCustomHeaderFileName(): string {
    const file = this.customHeaderFilesPerMacroFile[this.selectedMacroFileTab];
    return file ? file.name : '';
  }
  
  // Valida que todos los archivos de macro tengan su configuración completa
  isAllMacroFilesConfigurationComplete(): boolean {
    // Debe haber al menos 1 archivo de macro seleccionado
    if (this.macroFileCount === 0) {
      return false;
    }
    
    // Validar cada archivo de macro
    for (let i = 0; i < this.macroFileCount; i++) {
      const mapping = this.columnMappingPerFile[i] || {};
      const excluded = this.excludedFromMappingPerFile[i] || [];
      
      const detectedColumns = Array.from(this.allParentColumns.keys());
      const nonExcluded = detectedColumns.filter(col => !excluded.includes(col));
      
      // Si hay columnas no excluidas, todas deben estar mapeadas
      if (nonExcluded.length > 0) {
        const mapped = nonExcluded.filter(col => mapping[col]).length;
        if (mapped !== nonExcluded.length) {
          return false; // Este archivo no está completo
        }
      }
    }
    
    return true; // Todos los archivos están completos
  }
  
  // Obtiene información de progreso de todos los archivos de macro
  getGlobalMacroConfigurationStatus(): { completed: number; total: number; percentage: number } {
    if (this.macroFileCount === 0) {
      return { completed: 0, total: 0, percentage: 0 };
    }
    
    let completedFiles = 0;
    
    for (let i = 0; i < this.macroFileCount; i++) {
      const mapping = this.columnMappingPerFile[i] || {};
      const excluded = this.excludedFromMappingPerFile[i] || [];
      
      const detectedColumns = Array.from(this.allParentColumns.keys());
      const nonExcluded = detectedColumns.filter(col => !excluded.includes(col));
      
      if (nonExcluded.length === 0) {
        completedFiles++; // No hay columnas que mapear
      } else {
        const mapped = nonExcluded.filter(col => mapping[col]).length;
        if (mapped === nonExcluded.length) {
          completedFiles++;
        }
      }
    }
    
    const percentage = Math.round((completedFiles / this.macroFileCount) * 100);
    return { completed: completedFiles, total: this.macroFileCount, percentage };
  }
  
  // Verifica si un archivo de macro específico está completo
  isMacroFileConfigurationComplete(fileIndex: number): boolean {
    if (fileIndex < 0 || fileIndex >= this.macroFileCount) {
      return false;
    }
    
    const mapping = this.columnMappingPerFile[fileIndex] || {};
    const excluded = this.excludedFromMappingPerFile[fileIndex] || [];
    
    const detectedColumns = Array.from(this.allParentColumns.keys());
    const nonExcluded = detectedColumns.filter(col => !excluded.includes(col));
    
    if (nonExcluded.length === 0) {
      return true; // No hay columnas que mapear
    }
    
    const mapped = nonExcluded.filter(col => mapping[col]).length;
    return mapped === nonExcluded.length;
  }
  
  // Métodos para el modal de columnas finales
  getMappedColumns(): Array<{detectedName: string, macroName: string}> {
    const currentMapping = this.columnMappingPerFile[this.selectedMacroFileTab] || {};
    return Object.entries(currentMapping)
      .filter(([_, macroCol]) => macroCol)
      .map(([detectedCol, macroCol]) => ({
        detectedName: detectedCol,
        macroName: macroCol
      }));
  }
  
  getUnmappedColumns(): string[] {
    const currentMapping = this.columnMappingPerFile[this.selectedMacroFileTab] || {};
    const currentExcluded = this.excludedFromMappingPerFile[this.selectedMacroFileTab] || [];
    const detectedColumns = Array.from(this.allParentColumns.keys());
    
    return detectedColumns.filter(col => 
      !currentMapping[col] && !currentExcluded.includes(col)
    );
  }
  
  getExcludedColumns(): string[] {
    return this.excludedFromMappingPerFile[this.selectedMacroFileTab] || [];
  }

  getParentColumnsArray(): Array<{name: string, fileIndexes: number[]}> {
    return Array.from(this.allParentColumns.entries()).map(([name, indexes]) => ({
      name,
      fileIndexes: Array.from(indexes).sort()
    }));
  }

  trackByColumnName(index: number, col: {name: string, fileIndexes: number[]}): string {
    return col.name;
  }

  // ====== MÉTODOS PARA CONCATENACIÓN DE COLUMNAS ======
  
  addConcatenation(): void {
    this.concatenations.push({
      columns: [],
      newColumnName: '',
      separator: ' '
    });
  }

  removeConcatenation(index: number): void {
    this.concatenations.splice(index, 1);
  }

  getAvailableColumnsForConcatenation(): string[] {
    // Retornar solo las columnas detectadas de los archivos (sin las concatenadas ya aplicadas)
    return Array.from(this.allParentColumns.keys());
  }

  isConcatenationValid(concat: { columns: string[]; newColumnName: string; separator: string }): boolean {
    return concat.columns.length >= 2 && concat.newColumnName.trim().length > 0;
  }

  hasValidConcatenations(): boolean {
    return this.concatenations.some(c => this.isConcatenationValid(c));
  }

  getValidConcatenationsCount(): number {
    return this.concatenations.filter(c => this.isConcatenationValid(c)).length;
  }

  applyConcatenations(): void {
    // Filtrar solo las concatenaciones válidas
    const validConcats = this.concatenations.filter(c => this.isConcatenationValid(c));
    
    if (validConcats.length === 0) {
      return;
    }

    // Aplicar cada concatenación
    validConcats.forEach(concat => {
      // 1. Agregar la nueva columna concatenada a allParentColumns
      // La columna concatenada aparecerá en todos los archivos donde están las columnas originales
      const fileIndexesSet = new Set<number>();
      concat.columns.forEach(colName => {
        const indexes = this.allParentColumns.get(colName);
        if (indexes) {
          indexes.forEach(idx => fileIndexesSet.add(idx));
        }
      });
      
      this.allParentColumns.set(concat.newColumnName, fileIndexesSet);

      // 2. Eliminar las columnas originales que fueron concatenadas
      concat.columns.forEach(colName => {
        this.allParentColumns.delete(colName);
      });

      // 3. Guardar la concatenación aplicada
      this.appliedConcatenations.push({ ...concat });
    });

    // Limpiar las concatenaciones pendientes
    this.concatenations = [];

    // Notificar al usuario (podrías agregar un toast o mensaje aquí)
    console.log('Concatenaciones aplicadas:', this.appliedConcatenations);
    
    // Forzar detección de cambios
    this.cdr.detectChanges();
  }

  getFileNameForIndex(fileIndex: number): string {
    const fileGroup = this.getFileNames().at(fileIndex);
    const fileName = fileGroup?.get('name')?.value || fileGroup?.get('fileName')?.value || `Archivo ${fileIndex + 1}`;
    return String(fileName).trim();
  }

  /**
   * Extractor para archivos DOCX usando librería mammoth
   * Convierte DOCX a texto y luego aplica la lógica de extracción
   */
  private async extractFromDOCXFile(file: File): Promise<{ columns: string[]; rows: any[]; isStructured: boolean; format?: string; reason?: string }> {
    try {
      // Importar mammoth dinámicamente
      const mammoth = await import('mammoth');
      
      // Leer el archivo como ArrayBuffer
      const arrayBuffer = await file.arrayBuffer();
      
      // Convertir DOCX a HTML
      const result = await mammoth.convertToHtml({ arrayBuffer });
      const htmlText = result.value;
      
      // Ahora procesar el HTML extraído
      return this.extractFromDOCX(htmlText);
    } catch (error) {
      console.error('[ERROR DOCX] Failed to extract:', error);
      return {
        columns: [],
        rows: [],
        isStructured: false,
        reason: 'docx_extraction_error'
      };
    }
  }

  /**
   * Extractor para archivos DOC/DOCX convertidos
   * Replica la lógica de Code in JavaScript33 (conversion_fallback)
   */
  private extractFromDOCX(rawText: string): { columns: string[]; rows: any[]; isStructured: boolean; format?: string; reason?: string } {
    // Eliminar BOM
    rawText = rawText.replace(/^\uFEFF/, '').trim();

    if (!rawText) {
      return {
        columns: [],
        rows: [],
        isStructured: false,
        reason: 'empty'
      };
    }

    let text = rawText;

    // Siempre limpiar etiquetas HTML (mammoth retorna HTML con <p>, etc)
    if (text.includes('<')) {
      text = text
        .replace(/<\/(p|div|br|h[1-6]|li|tr|td|th)>/gi, '\n')
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<[^>]+>/g, " ");
      text = this.decodeHtmlEntities(text).trim();
    }

    const linesAll = text.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim());
    const nonEmptyLines = linesAll.filter(l => l.length > 0);

    if (!nonEmptyLines.length) {
      return {
        columns: ['content'],
        rows: [{ content: rawText.substring(0, 1000) }],
        isStructured: false,
        reason: 'free_text_after_cleaning'
      };
    }

    const { sep, headerIndex } = this.detectDelimiterFromLines(nonEmptyLines);
    
    if (!sep) {
      return {
        columns: ['content'],
        rows: [{ content: text }],
        isStructured: false,
        reason: 'free_text'
      };
    }

    const rowsLines = nonEmptyLines.slice(Math.max(0, headerIndex));
    const rows = rowsLines.map(l => l.split(sep).map(v => (v ?? '').trim()));

    // KEY/VALUE inline (una sola fila con pares)
    if (rows.length === 1 && rows[0].length >= 2 && rows[0].length % 2 === 0) {
      const obj: any = {};
      for (let i = 0; i < rows[0].length; i += 2) {
        const k = rows[0][i] ?? `col${i}`;
        const v = rows[0][i + 1] ?? "";
        if (k && v !== "") {
          obj[k] = v;
        }
      }

      if (Object.keys(obj).length === 0) {
        return {
          columns: ['content'],
          rows: [{ content: text }],
          isStructured: false,
          reason: 'empty_key_value_inline'
        };
      }

      return {
        columns: Object.keys(obj),
        rows: [obj],
        isStructured: true,
        format: 'key_value_inline'
      };
    }

    // Tabla con encabezados
    if (rows.length > 1) {
      const headers = rows[0].map(h => (h ?? '').toString().trim()).filter(h => h !== '');
      const expectedCols = headers.length;
      
      // Filtrar filas vacías o que solo tienen espacios
      const validRows = rows.slice(1).filter(r => 
        r.some(cell => (cell ?? '').trim() !== '')
      );
      
      // Verificar consistencia permitiendo cierta tolerancia
      const rowLengths = validRows.map(r => r.length);
      const minLength = Math.min(...rowLengths);
      const maxLength = Math.max(...rowLengths);
      
      // Si la diferencia es muy grande, es inconsistente
      if (maxLength - minLength > 2 || minLength < expectedCols * 0.5) {
        return {
          columns: ['content'],
          rows: [{ content: text }],
          isStructured: false,
          reason: 'inconsistent_table'
        };
      }

      // Procesar filas ajustando al número esperado de columnas
      const result = validRows.map(r => {
        const obj: any = {};
        for (let i = 0; i < expectedCols; i++) {
          const key = headers[i] || `col${i + 1}`;
          obj[key] = (r[i] ?? "").trim();
        }
        return obj;
      });

      return {
        columns: headers,
        rows: result,
        isStructured: true,
        format: 'table_row'
      };
    }

    return {
      columns: ['content'],
      rows: [{ content: text }],
      isStructured: false,
      reason: 'unknown_format'
    };
  }

  /**
   * Decodifica entidades HTML básicas
   */
  private decodeHtmlEntities(str: string): string {
    if (!str) return "";
    return str.replace(/&(#x?)?([^;]+);/g, (m, h, code) => {
      if (h) {
        try {
          return h === '#x'
            ? String.fromCharCode(parseInt(code, 16))
            : String.fromCharCode(parseInt(code, 10));
        } catch { return m; }
      }
      const map: { [key: string]: string } = {
        amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
        nbsp: " ", aacute: "á", eacute: "é", iacute: "í",
        oacute: "ó", uacute: "ú", ntilde: "ñ",
        Aacute:"Á", Eacute:"É", Iacute:"Í",
        Oacute:"Ó", Uacute:"Ú", Ntilde:"Ñ"
      };
      return map[code] || m;
    });
  }

  /**
   * Detecta el delimitador más probable en un conjunto de líneas
   */
  private detectDelimiterFromLines(lines: string[]): { sep: string | null, headerIndex: number } {
    const candidates = [',', ';', '\t', '|'];
    let best: string | null = null;
    let bestCount = -1;
    let bestIdx = -1;

    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx] || '';
      
      for (const c of candidates) {
        // Usar split para contar en lugar de regex (evita problemas de escape)
        const count = line.split(c).length - 1;
        
        if (count > bestCount) {
          bestCount = count;
          best = c;
          bestIdx = idx;
        }
      }
    }

    return bestCount > 0 ? { sep: best, headerIndex: bestIdx } : { sep: null, headerIndex: -1 };
  }

  // =============== FIN DE LA CLASE ===============
}

