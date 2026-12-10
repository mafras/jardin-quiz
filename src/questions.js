const ExcelJS = require('exceljs');
const { Readable } = require('stream');

function normalizeKey(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function normalizeText(str) {
  return String(str === null || str === undefined ? '' : str).trim();
}

function parseCsvLine(line, delimiter) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvBuffer(buffer) {
  let text = buffer.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
  }
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error('El archivo CSV debe tener una fila de encabezados y al menos una pregunta.');
  }

  // Detect delimiter (; is common in Spanish Excel CSVs, or ,)
  const firstLine = lines[0];
  const semicolonCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = semicolonCount > commaCount ? ';' : ',';

  const headers = parseCsvLine(firstLine, delimiter).map(normalizeKey);
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i], delimiter);
    const rowObj = {};
    headers.forEach((h, idx) => {
      if (h) rowObj[h] = values[idx] !== undefined ? values[idx] : '';
    });
    rows.push(rowObj);
  }
  return rows;
}

async function parseXlsxBuffer(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new Error('El archivo Excel no contiene ninguna hoja.');
  }

  const headers = [];
  const headerRow = sheet.getRow(1);
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    headers[colNumber] = normalizeKey(cell.text || cell.value);
  });

  const rows = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const rowObj = {};
    let hasValue = false;
    headers.forEach((h, colNumber) => {
      if (!h) return;
      const cell = row.getCell(colNumber);
      let val = cell.value;
      if (val && typeof val === 'object') {
        if (val.richText) val = val.richText.map((r) => r.text).join('');
        else if (val.text) val = val.text;
        else if (val.result !== undefined) val = val.result;
      }
      const strVal = normalizeText(val);
      if (strVal) hasValue = true;
      rowObj[h] = strVal;
    });
    if (hasValue) rows.push(rowObj);
  });

  return rows;
}

function pickField(row, candidates) {
  for (const key of candidates) {
    if (row[key] !== undefined && normalizeText(row[key]) !== '') {
      return normalizeText(row[key]);
    }
  }
  return '';
}

function detectQuestionType(rawType, options, rawCorrect) {
  const t = normalizeKey(rawType);
  if (['vf', 'v_f', 'verdadero_falso', 'verdadero_o_falso', 'boolean', 'bool', 'true_false', 'tf'].includes(t)) {
    return 'vf';
  }
  if (['test', 'multiple', 'opcion_multiple', 'quiz', 'abcd'].includes(t)) {
    return 'test';
  }
  // Auto-detect when type column is blank
  const c = normalizeKey(rawCorrect);
  if (options.length <= 2 && ['v', 'f', 'verdadero', 'falso', 'true', 'false', 'si', 'no'].includes(c)) {
    return 'vf';
  }
  if (options.length === 2 && normalizeKey(options[0]) === 'verdadero' && normalizeKey(options[1]) === 'falso') {
    return 'vf';
  }
  return 'test';
}

function resolveCorrectIndex(rawCorrect, type, options) {
  const val = normalizeText(rawCorrect);
  const key = normalizeKey(val);

  if (type === 'vf') {
    if (['v', 'verdadero', 'true', '1', 'a', 'si', 's'].includes(key)) return 0;
    if (['f', 'falso', 'false', '2', 'b', 'no'].includes(key)) return 1;
    throw new Error(`Respuesta correcta inválida para Verdadero/Falso: "${val}". Usa Verdadero/Falso o V/F.`);
  }

  const letterMap = { a: 0, b: 1, c: 2, d: 3, '1': 0, '2': 1, '3': 2, '4': 3 };
  if (letterMap[key] !== undefined && letterMap[key] < options.length) {
    return letterMap[key];
  }

  // Also allow matching the exact option text
  const textIdx = options.findIndex((opt) => normalizeKey(opt) === key);
  if (textIdx !== -1) return textIdx;

  throw new Error(`Respuesta correcta inválida: "${val}". Usa A, B, C, D (o 1-4).`);
}

function normalizeRowToQuestion(row, rowIdx) {
  const questionText = pickField(row, ['pregunta', 'question', 'enunciado', 'texto']);
  if (!questionText) {
    throw new Error(`Fila ${rowIdx}: falta el texto de la pregunta.`);
  }

  const rawType = pickField(row, ['tipo', 'type', 'formato']);
  const optA = pickField(row, ['opcion_a', 'opcion_1', 'a', 'respuesta_a', 'option_a']);
  const optB = pickField(row, ['opcion_b', 'opcion_2', 'b', 'respuesta_b', 'option_b']);
  const optC = pickField(row, ['opcion_c', 'opcion_3', 'c', 'respuesta_c', 'option_c']);
  const optD = pickField(row, ['opcion_d', 'opcion_4', 'd', 'respuesta_d', 'option_d']);
  const rawCorrect = pickField(row, ['correcta', 'respuesta_correcta', 'correct', 'answer', 'solucion']);
  const explanation = pickField(row, ['explicacion', 'explanation', 'nota', 'comentario', 'dato']);

  let rawOptions = [optA, optB, optC, optD].filter(Boolean);
  const type = detectQuestionType(rawType, rawOptions, rawCorrect);

  let options;
  if (type === 'vf') {
    options = ['Verdadero', 'Falso'];
  } else {
    options = rawOptions;
    if (options.length < 2) {
      throw new Error(`Fila ${rowIdx} ("${questionText.slice(0, 30)}..."): una pregunta tipo test necesita al menos 2 opciones (A y B).`);
    }
  }

  if (!rawCorrect) {
    throw new Error(`Fila ${rowIdx} ("${questionText.slice(0, 30)}..."): falta indicar la respuesta correcta.`);
  }

  const correctIndex = resolveCorrectIndex(rawCorrect, type, options);

  return {
    id: `custom_${rowIdx}`,
    type,
    question: questionText,
    options,
    correctIndex,
    explanation
  };
}

function normalizeJsonQuestions(parsed) {
  const list = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.questions) ? parsed.questions : null;
  if (!list || list.length === 0) {
    throw new Error('El JSON debe ser un array de preguntas o un objeto con la propiedad "questions".');
  }

  return list.map((item, idx) => {
    const rowIdx = idx + 1;
    // Support both structured JSON ({ question, type, options, correctIndex }) and flat row JSON
    if (Array.isArray(item.options) && (item.question || item.pregunta)) {
      const qText = normalizeText(item.question || item.pregunta);
      if (!qText) throw new Error(`Pregunta ${rowIdx}: falta el texto.`);
      const rawType = item.type || item.tipo || '';
      const type = detectQuestionType(rawType, item.options, item.correcta || '');
      const options = type === 'vf' ? ['Verdadero', 'Falso'] : item.options.map(normalizeText).filter(Boolean);
      if (options.length < 2) {
        throw new Error(`Pregunta ${rowIdx}: se necesitan al menos 2 opciones.`);
      }
      let correctIndex = Number.isInteger(item.correctIndex) ? item.correctIndex : null;
      if (correctIndex === null && item.correcta !== undefined) {
        correctIndex = resolveCorrectIndex(String(item.correcta), type, options);
      }
      if (correctIndex === null && typeof item.correct === 'boolean' && type === 'vf') {
        correctIndex = item.correct ? 0 : 1;
      }
      if (correctIndex === null || correctIndex < 0 || correctIndex >= options.length) {
        throw new Error(`Pregunta ${rowIdx}: "correctIndex" o "correcta" no es válido.`);
      }
      return {
        id: item.id || `json_${rowIdx}`,
        type,
        question: qText,
        options,
        correctIndex,
        explanation: normalizeText(item.explanation || item.explicacion)
      };
    }

    // Flat JSON object matching spreadsheet columns
    const normalizedRow = {};
    for (const [k, v] of Object.entries(item)) {
      normalizedRow[normalizeKey(k)] = normalizeText(v);
    }
    return normalizeRowToQuestion(normalizedRow, rowIdx);
  });
}

async function parseQuestionsFile(filename, buffer) {
  const ext = String(filename || '').toLowerCase().split('.').pop();
  if (ext === 'json') {
    let parsed;
    try {
      parsed = JSON.parse(buffer.toString('utf8'));
    } catch (e) {
      throw new Error('El archivo JSON no tiene un formato válido: ' + e.message);
    }
    return normalizeJsonQuestions(parsed);
  }

  let rows;
  if (ext === 'xlsx') {
    rows = await parseXlsxBuffer(buffer);
  } else if (ext === 'csv') {
    rows = parseCsvBuffer(buffer);
  } else {
    throw new Error('Formato no soportado. Usa un archivo .xlsx, .csv o .json.');
  }

  if (!rows || rows.length === 0) {
    throw new Error('No se encontraron preguntas en el archivo.');
  }

  return rows.map((row, idx) => normalizeRowToQuestion(row, idx + 2));
}

const TEMPLATE_ROWS = [
  {
    tipo: 'test',
    pregunta: '¿Qué nutriente de la tierra ayuda sobre todo a que crezcan hojas verdes y fuertes?',
    opcion_a: 'Nitrógeno (N)',
    opcion_b: 'Calcio puro',
    opcion_c: 'Sal común',
    opcion_d: 'Arena fina',
    correcta: 'A',
    explicacion: 'El nitrógeno es esencial para el desarrollo de tallos y hojas verdes.'
  },
  {
    tipo: 'vf',
    pregunta: 'Cortar las flores marchitas de algunas plantas estimula que salgan flores nuevas.',
    opcion_a: 'Verdadero',
    opcion_b: 'Falso',
    opcion_c: '',
    opcion_d: '',
    correcta: 'Verdadero',
    explicacion: '¡Verdadero! Así la planta no gasta energía en semillas y produce más flores.'
  },
  {
    tipo: 'test',
    pregunta: '¿Cuál de estas plantas produce sus frutos bajo tierra?',
    opcion_a: 'El tomate',
    opcion_b: 'La patata',
    opcion_c: 'El girasol',
    opcion_d: 'La fresa',
    correcta: 'B',
    explicacion: 'La patata es un tubérculo comestible que crece bajo el suelo.'
  },
  {
    tipo: 'vf',
    pregunta: 'Las plantas realizan la respiración celular únicamente cuando hace sol.',
    opcion_a: 'Verdadero',
    opcion_b: 'Falso',
    opcion_c: '',
    opcion_d: '',
    correcta: 'Falso',
    explicacion: '¡Falso! Las plantas respiran día y noche; es la fotosíntesis la que necesita luz.'
  }
];

async function buildXlsxTemplateBuffer() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Jardín Quiz';

  const sheet = workbook.addWorksheet('Preguntas', {
    views: [{ state: 'frozen', ySplit: 1 }]
  });

  sheet.columns = [
    { header: 'tipo', key: 'tipo', width: 12 },
    { header: 'pregunta', key: 'pregunta', width: 52 },
    { header: 'opcion_a', key: 'opcion_a', width: 26 },
    { header: 'opcion_b', key: 'opcion_b', width: 26 },
    { header: 'opcion_c', key: 'opcion_c', width: 26 },
    { header: 'opcion_d', key: 'opcion_d', width: 26 },
    { header: 'correcta', key: 'correcta', width: 14 },
    { header: 'explicacion', key: 'explicacion', width: 46 }
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF2E7D32' }
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.height = 24;

  TEMPLATE_ROWS.forEach((row) => sheet.addRow(row));

  const guide = workbook.addWorksheet('Instrucciones');
  guide.columns = [
    { header: 'Columna', key: 'col', width: 18 },
    { header: 'Cómo rellenarla', key: 'desc', width: 72 }
  ];
  guide.getRow(1).font = { bold: true };
  guide.addRows([
    { col: 'tipo', desc: 'Escribe "test" para opción múltiple (2-4 opciones) o "vf" para Verdadero/Falso.' },
    { col: 'pregunta', desc: 'Texto de la pregunta que verán los alumnos.' },
    { col: 'opcion_a .. opcion_d', desc: 'Respuestas posibles. En preguntas "vf" puedes dejarlas vacías o poner Verdadero / Falso.' },
    { col: 'correcta', desc: 'Para tipo "test": A, B, C o D (también vale 1, 2, 3, 4). Para "vf": Verdadero o Falso (o V / F).' },
    { col: 'explicacion', desc: 'Opcional: curiosidad o explicación que aparece al cerrar la pregunta.' }
  ]);

  return await workbook.xlsx.writeBuffer();
}

function buildCsvTemplateBuffer() {
  const headers = ['tipo', 'pregunta', 'opcion_a', 'opcion_b', 'opcion_c', 'opcion_d', 'correcta', 'explicacion'];
  const esc = (v) => `"${String(v || '').replace(/"/g, '""')}"`;
  const lines = [headers.join(';')];
  for (const r of TEMPLATE_ROWS) {
    lines.push([r.tipo, r.pregunta, r.opcion_a, r.opcion_b, r.opcion_c, r.opcion_d, r.correcta, r.explicacion].map(esc).join(';'));
  }
  return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
}

function buildJsonTemplateBuffer() {
  const items = TEMPLATE_ROWS.map((r, idx) => ({
    id: `ejemplo_${idx + 1}`,
    type: r.tipo,
    question: r.pregunta,
    options: r.tipo === 'vf' ? ['Verdadero', 'Falso'] : [r.opcion_a, r.opcion_b, r.opcion_c, r.opcion_d].filter(Boolean),
    correctIndex:
      r.tipo === 'vf'
        ? r.correcta.toLowerCase().startsWith('v')
          ? 0
          : 1
        : { A: 0, B: 1, C: 2, D: 3 }[r.correcta.toUpperCase()],
    explanation: r.explicacion
  }));
  return Buffer.from(JSON.stringify(items, null, 2), 'utf8');
}

module.exports = {
  parseQuestionsFile,
  buildXlsxTemplateBuffer,
  buildCsvTemplateBuffer,
  buildJsonTemplateBuffer
};
