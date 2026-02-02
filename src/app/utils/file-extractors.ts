/**
 * Utilidades para extraer datos estructurados de diferentes tipos de archivos
 * Basado en la lógica de los nodos de n8n
 */

export interface FileExtractionResult {
  isStructured: boolean;
  format?: string;
  reason?: string;
  columns: string[];
  rows: any[];
  rawContent?: string;
}

/**
 * Decodifica entidades HTML básicas
 */
function decodeHtmlEntities(str: string): string {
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
function detectDelimiterFromLines(lines: string[]): { sep: string | null, headerIndex: number } {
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

/**
 * Extrae datos de archivos TXT
 * Replica la lógica de Code in JavaScript29 y Code in JavaScript9
 */
export function extractFromTXT(text: string): FileExtractionResult {
  // Eliminar BOM si existe
  text = text.replace(/^\uFEFF/, '').trim();

  if (!text) {
    return {
      isStructured: false,
      reason: 'empty_text',
      columns: [],
      rows: []
    };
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

    return {
      isStructured: true,
      format: 'key_value_multiline',
      columns: columns,
      rows: [obj]
    };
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
      isStructured: false,
      reason: 'fixed_width_table_detected',
      columns: ['text_content'],
      rows: [{ text_content: text }],
      rawContent: text
    };
  }

  // 3) Texto libre (No estructurado)
  return {
    isStructured: false,
    reason: 'free_text',
    columns: ['content'],
    rows: [{ content: text }],
    rawContent: text
  };
}

/**
 * Extrae datos de archivos HTML
 * Replica la lógica de Code in JavaScript30 y Code in JavaScript4
 */
export function extractFromHTML(htmlText: string): FileExtractionResult {
  // Eliminar BOM si existe
  htmlText = htmlText.replace(/^\uFEFF/, '');

  if (!htmlText.trim()) {
    return {
      isStructured: false,
      reason: 'empty_html_text',
      columns: [],
      rows: []
    };
  }

  const lower = htmlText.toLowerCase();

  // ========== 1. LÓGICA TABLAS HTML (Prioridad 1) ==========
  if (lower.includes('<table')) {
    try {
      const trs = Array.from(htmlText.matchAll(/<tr[\s\S]*?<\/tr>/gi)).map(m => m[0]);
      const rows = trs.map(tr => {
        return Array.from(tr.matchAll(/<(td|th)[^>]*>([\s\S]*?)<\/\1>/gi)).map(c => 
          decodeHtmlEntities(stripTags(c[2]))
        );
      }).filter(r => r.length);

      if (rows.length >= 2) {
        const headers = rows[0];
        const dataRows: any[] = [];
        
        rows.slice(1).forEach(r => {
          const obj: any = {};
          headers.forEach((h, i) => {
            obj[h || `col${i + 1}`] = String(r[i] ?? '').trim();
          });
          dataRows.push(obj);
        });

        return {
          isStructured: true,
          format: 'html_table_row',
          columns: headers,
          rows: dataRows
        };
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

  cleaned = decodeHtmlEntities(cleaned)
    .replace(/\r\n/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();

  const lines = cleaned.split('\n').map(l => l.trim()).filter(Boolean);

  if (!lines.length) {
    return {
      isStructured: false,
      reason: 'no_text_after_cleaning',
      columns: ['content'],
      rows: [{ content: htmlText }],
      rawContent: htmlText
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
    const kv = tryParseKeyValueWithNumericJoin(tokens);
    if (kv) {
      const columns = Object.keys(kv);
      return {
        isStructured: true,
        format: 'key_value_inline',
        columns: columns,
        rows: [kv]
      };
    }
  }

  // ========== 4. SI NO ES KV, PROBAR TABLA CSV-LIKE ==========
  if (bestSep && max > 0) {
    const csvRows = parseSimpleCSVLines(lines, bestSep);
    if (csvRows && csvRows.length >= 2) {
      const headers = csvRows[0];
      const dataRows: any[] = [];

      csvRows.slice(1).forEach(r => {
        const obj: any = {};
        headers.forEach((h, i) => {
          obj[h || `col${i + 1}`] = String(r[i] ?? '').trim();
        });
        dataRows.push(obj);
      });

      return {
        isStructured: true,
        format: 'table_row',
        columns: headers,
        rows: dataRows
      };
    }
  }

  // ========== 5. SI TODO FALLA -> FREE TEXT ==========
  return {
    isStructured: false,
    reason: 'unable_to_parse_table',
    columns: ['content'],
    rows: [{ content: cleaned }],
    rawContent: cleaned
  };
}

// ========== FUNCIONES AUXILIARES PARA HTML ==========

/**
 * Elimina tags HTML
 */
function stripTags(s: string): string {
  return s.replace(/<[^>]+>/g, '').trim();
}

/**
 * Parsea líneas CSV simples
 */
function parseSimpleCSVLines(linesArr: string[], delim: string): string[][] {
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

/**
 * Intenta parsear formato key-value con join numérico
 */
function tryParseKeyValueWithNumericJoin(tokens: string[]): any | null {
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
 * Extrae datos de archivos XML
 * Replica la lógica de Code in JavaScript31 y Code in JavaScript5
 */
export function extractFromXML(xmlText: string): FileExtractionResult {
  // Eliminar BOM si existe
  xmlText = xmlText.replace(/^\uFEFF/, '');

  if (!xmlText || !xmlText.trim()) {
    return {
      isStructured: false,
      reason: 'empty_xml',
      columns: [],
      rows: []
    };
  }

  // 1) Buscar etiquetas <registro>
  const registros = Array.from(xmlText.matchAll(/<registro\b[^>]*>([\s\S]*?)<\/registro>/gi));

  if (!registros.length) {
    return {
      isStructured: false,
      reason: 'xml_no_records',
      columns: ['content'],
      rows: [{ content: xmlText.substring(0, 1000) }], // Guardamos un fragmento
      rawContent: xmlText.substring(0, 1000)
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

    rows.push(obj);
  }

  const columns = Array.from(columnsSet);

  return {
    isStructured: true,
    format: 'xml_record',
    columns: columns,
    rows: rows
  };
}

/**
 * Extrae datos de archivos ODS (OpenDocument Spreadsheet)
 * Replica la lógica de Extract from File9 y Code in JavaScript11
 * Nota: Requiere librería externa para parsear archivos ODS
 */
export function extractFromODS(data: any[]): FileExtractionResult {
  // Los archivos ODS ya vienen parseados por n8n o por una librería externa
  // Aquí solo validamos y normalizamos las filas
  
  if (!data || data.length === 0) {
    return {
      isStructured: false,
      reason: 'empty_ods',
      columns: [],
      rows: []
    };
  }

  const rows: any[] = [];
  const columnsSet = new Set<string>();

  for (const rowData of data) {
    // Limpiar metadatos si existen
    const { source, ...pureData } = rowData;

    // Validación de fila vacía (importante en ODS)
    const isEmpty = Object.values(pureData).every(val => 
      val === '' || val === null || val === undefined
    );

    if (!pureData || Object.keys(pureData).length === 0 || isEmpty) {
      continue; // Saltamos filas vacías
    }

    // Agregar columnas
    Object.keys(pureData).forEach(key => columnsSet.add(key));
    rows.push(pureData);
  }

  const columns = Array.from(columnsSet);

  return {
    isStructured: true,
    format: 'tabular_row',
    columns: columns,
    rows: rows
  };
}

/**
 * Extrae datos de archivos XLS (Excel 97-2003)
 * Replica la lógica de Extract from File7 y Code in JavaScript12
 * Nota: Requiere librería externa para parsear archivos XLS
 */
export function extractFromXLS(data: any[]): FileExtractionResult {
  // Los archivos XLS ya vienen parseados por n8n o por una librería externa
  // Aquí solo validamos y normalizamos las filas
  
  if (!data || data.length === 0) {
    return {
      isStructured: false,
      reason: 'empty_xls',
      columns: [],
      rows: []
    };
  }

  const rows: any[] = [];
  const columnsSet = new Set<string>();

  for (const rowData of data) {
    // Limpiar metadatos si existen
    const { source, ...pureData } = rowData;

    // Validación de fila vacía (Excel es famoso por generar filas con celdas vacías)
    const isEmpty = Object.values(pureData).every(val => 
      val === '' || val === null || val === undefined
    );

    if (!pureData || Object.keys(pureData).length === 0 || isEmpty) {
      continue; // Saltamos filas vacías
    }

    // Agregar columnas
    Object.keys(pureData).forEach(key => columnsSet.add(key));
    rows.push(pureData);
  }

  const columns = Array.from(columnsSet);

  return {
    isStructured: true,
    format: 'tabular_row',
    columns: columns,
    rows: rows
  };
}

/**
 * Extrae datos de archivos XLSX (Excel 2007+)
 * Replica la lógica de Extract from File8 y Code in JavaScript13
 * Nota: Requiere librería externa para parsear archivos XLSX
 */
export function extractFromXLSX(data: any[]): FileExtractionResult {
  // Los archivos XLSX ya vienen parseados por n8n o por una librería externa
  // Aquí solo validamos y normalizamos las filas
  
  if (!data || data.length === 0) {
    return {
      isStructured: false,
      reason: 'empty_xlsx',
      columns: [],
      rows: []
    };
  }

  const rows: any[] = [];
  const columnsSet = new Set<string>();

  for (const rowData of data) {
    // Extraemos solo los datos reales de la fila, omitiendo 'source' si ya viniera
    const { source, ...pureData } = rowData;

    // Validación de fila vacía (Evita filas fantasma de Excel)
    const isEmpty = Object.values(pureData).every(val => 
      val === '' || val === null || val === undefined
    );

    if (!pureData || Object.keys(pureData).length === 0 || isEmpty) {
      continue; // Saltamos filas vacías
    }

    // Agregar columnas
    Object.keys(pureData).forEach(key => columnsSet.add(key));
    rows.push(pureData);
  }

  const columns = Array.from(columnsSet);

  return {
    isStructured: true,
    format: 'tabular_row',
    columns: columns,
    rows: rows
  };
}

/**
 * Extrae datos de archivos binarios sin extensión o PDF convertidos a texto
 * Replica la lógica de Code in JavaScript32
 */
export function extractFromBinary(text: string): FileExtractionResult {
  // Eliminar BOM si existe
  text = text.replace(/^\uFEFF/, '').trim();

  if (!text) {
    return {
      isStructured: false,
      reason: 'empty_text',
      columns: [],
      rows: []
    };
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
        isStructured: false,
        reason: 'free_text_or_empty_kv',
        columns: ['content'],
        rows: [{ content: text }],
        rawContent: text
      };
    }

    // Las columnas se extraen de las claves del objeto
    return {
      isStructured: true,
      format: 'key_value_multiline',
      columns: Object.keys(obj),
      rows: [obj]
    };
  }

  // 2) Detectar tablas de ancho fijo o texto libre
  const hasMultipleSpaces = lines.some(l => /\s{2,}/.test(l));
  const headerLine = linesAll[0] || '';
  const hasSeparators = headerLine.includes(',') || headerLine.includes(';') || 
                       headerLine.includes('\t') || headerLine.includes('|');

  if (hasMultipleSpaces && !hasSeparators) {
    return {
      isStructured: false,
      reason: 'fixed_width_table_detected',
      columns: ['content'],
      rows: [{ content: text }],
      rawContent: text
    };
  }

  return {
    isStructured: false,
    reason: 'free_text',
    columns: ['content'],
    rows: [{ content: text }],
    rawContent: text
  };
}

/**
 * Extrae datos de archivos binarios con texto estructurado
 * Replica la lógica de Code in JavaScript2
 * Maneja CSV-like, key:value inline y formatos tabulares
 */
export function extractFromBinaryText(text: string): FileExtractionResult {
  // Eliminar BOM si existe
  text = text.replace(/^\uFEFF/, '').trim();

  if (!text) {
    return {
      isStructured: false,
      reason: 'empty_payload',
      columns: [],
      rows: []
    };
  }

  // Función auxiliar para parsear valores numéricos
  function parseValue(value: any): any {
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
  }

  // Función para unir fragmentos numéricos separados por coma (1,234,567)
  function mergeNumericFragments(tokens: string[], sep: string): string[] {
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
  }

  // Normalizar líneas
  const normalizedText = text.replace(/\r\n/g, '\n').trim();
  const lines = normalizedText.split('\n').map(l => l.trim()).filter(l => l.length > 0);

  // Heurística narrativa: detectar texto libre
  const wordCount = normalizedText.split(/\s+/).length;
  if (wordCount > 20 && /[.!?]/.test(normalizedText)) {
    return {
      isStructured: false,
      reason: 'free_text_detected',
      columns: ['content'],
      rows: [{ content: normalizedText }],
      rawContent: normalizedText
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
      isStructured: false,
      reason: 'no_structure_found',
      columns: ['content'],
      rows: [{ content: normalizedText }],
      rawContent: normalizedText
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
      isStructured: true,
      format: 'key_value_inline',
      columns: Object.keys(obj),
      rows: [obj]
    };
  }

  // Caso 2: Tabular (múltiples filas)
  if (processedRows.length >= 2) {
    const headers = processedRows[0].map((h, i) => (h || `col${i + 1}`).toString().trim());
    const dataRows: any[] = [];
    
    processedRows.slice(1).forEach(values => {
      const rowObj: any = {};
      headers.forEach((h, i) => {
        rowObj[h] = parseValue(values[i]);
      });
      dataRows.push(rowObj);
    });

    return {
      isStructured: true,
      format: 'tabular_row',
      columns: headers,
      rows: dataRows
    };
  }

  return {
    isStructured: false,
    reason: 'unknown_format',
    columns: ['content'],
    rows: [{ content: normalizedText }],
    rawContent: normalizedText
  };
}

/**
 * Extrae datos de archivos DOC/DOCX convertidos a texto/HTML
 * Replica la lógica de Code in JavaScript33 (conversion_fallback)
 */
export function extractFromDOCX(rawText: string): FileExtractionResult {
  // Eliminar BOM
  rawText = rawText.replace(/^\uFEFF/, '').trim();

  if (!rawText) {
    return {
      isStructured: false,
      reason: 'empty',
      columns: [],
      rows: []
    };
  }

  let text = rawText;

  // Siempre limpiar etiquetas HTML (no solo cuando contiene <html)
  if (text.includes('<')) {
    text = text
      .replace(/<\/(p|div|br|h[1-6]|li|tr|td|th)>/gi, '\n')
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<[^>]+>/g, " ");
    text = decodeHtmlEntities(text).trim();
  }

  const linesAll = text.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim());
  const nonEmptyLines = linesAll.filter(l => l.length > 0);

  if (!nonEmptyLines.length) {
    return {
      isStructured: false,
      reason: 'free_text_after_cleaning',
      columns: ['content'],
      rows: [{ content: rawText.substring(0, 1000) }],
      rawContent: rawText.substring(0, 1000)
    };
  }

  const { sep, headerIndex } = detectDelimiterFromLines(nonEmptyLines);
  if (!sep) {
    return {
      isStructured: false,
      reason: 'free_text',
      columns: ['content'],
      rows: [{ content: text }],
      rawContent: text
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
        isStructured: false,
        reason: 'empty_key_value_inline',
        columns: ['content'],
        rows: [{ content: text }],
        rawContent: text
      };
    }

    return {
      isStructured: true,
      format: 'key_value_inline',
      columns: Object.keys(obj),
      rows: [obj]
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
        isStructured: false,
        reason: 'inconsistent_table',
        columns: ['content'],
        rows: [{ content: text }],
        rawContent: text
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
      isStructured: true,
      format: 'table_row',
      columns: headers,
      rows: result
    };
  }

  return {
    isStructured: false,
    reason: 'unknown_format',
    columns: ['content'],
    rows: [{ content: text }],
    rawContent: text
  };
}

/**
 * Alias para DOC (usa la misma lógica que DOCX)
 */
export function extractFromDOC(rawText: string): FileExtractionResult {
  return extractFromDOCX(rawText);
}
