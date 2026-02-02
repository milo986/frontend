/**
 * Dynamic Data Transformer
 * 
 * Transforma datos de archivos CSV/Excel basándose en una configuración flexible
 * proporcionada por el usuario, sin depender de listas hardcodeadas.
 */

export interface ColumnConfig {
  originalName: string;
  mappedName: string;
  include: boolean;
  datosNoUtilizados: boolean;
}

export interface HomologationConfig {
  fileName: string;
  extension: string;
  concatPattern?: string;
  columns: ColumnConfig[];
}

export interface TransformationConfig {
  homologations: HomologationConfig[];
}

/**
 * Reemplaza placeholders en un patrón de concatenación
 * Ej: "{nombres} {apellidos}" -> "Juan Pérez"
 */
export function replaceConcatPattern(pattern: string, rowData: Record<string, any>): string {
  if (!pattern) return '';
  
  let result = pattern;
  
  // Encuentra todos los placeholders {key} en el patrón
  const placeholderRegex = /\{([^}]+)\}/g;
  let match;
  
  while ((match = placeholderRegex.exec(pattern)) !== null) {
    const key = match[1];
    const value = rowData[key] || '';
    result = result.replace(`{${key}}`, String(value).trim());
  }
  
  // Limpia espacios múltiples
  result = result.replace(/\s+/g, ' ').trim();
  return result;
}

/**
 * Transforma una fila de datos según la configuración
 * 
 * @param originalRow - Fila original del CSV/JSON
 * @param config - Configuración de transformación para este archivo
 * @returns Array de objetos transformados [mainItem, idEmailItem]
 */
export function transformRow(
  originalRow: Record<string, any>,
  config: HomologationConfig
): Array<{ json: Record<string, any> }> {
  
  const output: Array<{ json: Record<string, any> }> = [];
  
  // ========== PASO 1: Concatenación Dinámica ==========
  let concatenatedValue: string | null = null;
  if (config.concatPattern) {
    concatenatedValue = replaceConcatPattern(config.concatPattern, originalRow);
  }
  
  // ========== PASO 2: Mapeo y Selección ==========
  const mainObject: Record<string, any> = {};
  const unusedData: Record<string, any> = {};
  let cedula: string = '';
  let email: string = '';
  
  for (const col of config.columns) {
    const originalValue = originalRow[col.originalName];
    
    // Si la columna está marcada como "datos no utilizados"
    if (col.datosNoUtilizados) {
      if (originalValue !== undefined && originalValue !== null) {
        unusedData[col.originalName] = originalValue;
      }
    }
    
    // Si la columna debe ser incluida
    if (col.include) {
      const mappedName = col.mappedName || col.originalName;
      mainObject[mappedName] = originalValue;
      
      // Detecta si esta columna fue mapeada a "Cédula" o "email"
      if (mappedName.toLowerCase() === 'cédula' || mappedName.toLowerCase() === 'cedula') {
        cedula = String(originalValue || '').trim();
      }
      if (mappedName.toLowerCase() === 'email' || mappedName.toLowerCase() === 'correo') {
        email = String(originalValue || '').trim();
      }
    }
  }
  
  // ========== PASO 3: Agregar campo concatenado ==========
  if (concatenatedValue) {
    mainObject['Nombre del cliente'] = concatenatedValue;
  }
  
  // ========== PASO 4: Agregar Datos No Utilizados ==========
  if (Object.keys(unusedData).length > 0) {
    mainObject['Datos no utilizados'] = JSON.stringify(unusedData);
  }
  
  // ========== PASO 5: Item Principal (_dataset: 'principal') ==========
  const mainItem: Record<string, any> = { ...mainObject };
  Object.defineProperty(mainItem, '_dataset', {
    value: 'principal',
    enumerable: false,
    configurable: true
  });
  
  output.push({ json: mainItem });
  
  // ========== PASO 6: Item ID+Email (_dataset: 'id_email') ==========
  const idEmailItem: Record<string, any> = {
    'Cédula': cedula,
    'email': email
  };
  
  Object.defineProperty(idEmailItem, '_dataset', {
    value: 'id_email',
    enumerable: false,
    configurable: true
  });
  
  output.push({ json: idEmailItem });
  
  return output;
}

/**
 * Procesa un lote de filas según la configuración
 * 
 * @param rows - Array de filas (registros del CSV/JSON)
 * @param config - Configuración de transformación
 * @returns Array de items transformados (combinados de ambos datasets)
 */
export function transformRows(
  rows: Record<string, any>[],
  config: HomologationConfig
): Array<{ json: Record<string, any> }> {
  
  const output: Array<{ json: Record<string, any> }> = [];
  
  for (const row of rows) {
    const transformed = transformRow(row, config);
    output.push(...transformed);
  }
  
  return output;
}

/**
 * Genera el código JavaScript que será insertado en el nodo "Code" de n8n
 * Este código puede ser embebido directamente en el workflow
 */
export function generateDynamicTransformerCode(config: HomologationConfig): string {
  // Serializa la configuración para incrustación en el código
  const configJson = JSON.stringify(config);
  
  return `
// ============================================
// DYNAMIC DATA TRANSFORMER - Generated Code
// ============================================
// Configuración proporcionada por el usuario
const CONFIG = ${configJson};

const items = $input.all();
const output = [];

// Función auxiliar: reemplaza placeholders en patrón
function replaceConcatPattern(pattern, rowData) {
  if (!pattern) return '';
  let result = pattern;
  const placeholderRegex = /\\{([^}]+)\\}/g;
  let match;
  while ((match = placeholderRegex.exec(pattern)) !== null) {
    const key = match[1];
    const value = rowData[key] || '';
    result = result.replace('{' + key + '}', String(value).trim());
  }
  result = result.replace(/\\s+/g, ' ').trim();
  return result;
}

// Procesa cada row
let rows = [];
if (items.length === 1 && Array.isArray(items[0].json?.data)) {
  rows = items[0].json.data || [];
} else {
  rows = items.map(it => it.json || {});
}

for (const originalRow of rows) {
  // Paso 1: Concatenación Dinámica
  let concatenatedValue = null;
  if (CONFIG.concatPattern) {
    concatenatedValue = replaceConcatPattern(CONFIG.concatPattern, originalRow);
  }
  
  // Paso 2: Mapeo y Selección
  const mainObject = {};
  const unusedData = {};
  let cedula = '';
  let email = '';
  
  for (const col of CONFIG.columns) {
    const originalValue = originalRow[col.originalName];
    
    // Si está marcada como "datos no utilizados"
    if (col.datosNoUtilizados) {
      if (originalValue !== undefined && originalValue !== null) {
        unusedData[col.originalName] = originalValue;
      }
    }
    
    // Si debe ser incluida
    if (col.include) {
      const mappedName = col.mappedName || col.originalName;
      mainObject[mappedName] = originalValue;
      
      // Detecta campos especiales
      if (mappedName.toLowerCase() === 'cédula' || mappedName.toLowerCase() === 'cedula') {
        cedula = String(originalValue || '').trim();
      }
      if (mappedName.toLowerCase() === 'email' || mappedName.toLowerCase() === 'correo') {
        email = String(originalValue || '').trim();
      }
    }
  }
  
  // Paso 3: Agregar concatenado
  if (concatenatedValue) {
    mainObject['Nombre del cliente'] = concatenatedValue;
  }
  
  // Paso 4: Agregar Datos No Utilizados
  if (Object.keys(unusedData).length > 0) {
    mainObject['Datos no utilizados'] = JSON.stringify(unusedData);
  }
  
  // Paso 5: Item Principal
  output.push({ json: mainObject, _dataset: 'principal' });
  
  // Paso 6: Item ID+Email
  output.push({ 
    json: { 
      'Cédula': cedula, 
      'email': email 
    }, 
    _dataset: 'id_email' 
  });
}

return output;
`;
}

/**
 * Validación básica de la configuración
 */
export function validateConfig(config: HomologationConfig): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  if (!config.columns || config.columns.length === 0) {
    errors.push('Se requiere al menos una columna configurada');
  }
  
  for (let i = 0; i < config.columns.length; i++) {
    const col = config.columns[i];
    if (!col.originalName) {
      errors.push(`Columna ${i + 1}: Nombre original requerido`);
    }
    if (col.include && !col.mappedName) {
      errors.push(`Columna ${i + 1}: Nombre mapeado requerido si está marcada para incluir`);
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}
