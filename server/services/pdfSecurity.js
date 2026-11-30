// Análisis de seguridad básico para PDFs recibidos por WhatsApp, antes de
// guardarlos en Supabase Storage. No reemplaza un antivirus real, pero
// bloquea los vectores más comunes de PDFs maliciosos: archivos que no son
// PDFs de verdad (ejecutables/scripts disfrazados con extensión .pdf) y
// PDFs con acciones peligrosas embebidas (JavaScript, lanzar programas,
// archivos incrustados, envío de formularios).
//
// IMPORTANTE (falsos positivos): antes se buscaban los tokens en TODO el
// archivo crudo y sin distinguir mayúsculas. Los datos comprimidos de las
// imágenes (una receta escaneada pesa varios MB) contienen secuencias como
// "/js" o "/AA" por puro azar, y se bloqueaban recetas legítimas. Ahora:
//  - solo se mira la estructura del PDF (los diccionarios), salteando el
//    contenido binario de los streams;
//  - los streams de objetos comprimidos (/ObjStm, donde un PDF moderno puede
//    guardar diccionarios) sí se descomprimen y se revisan;
//  - los nombres se comparan respetando mayúsculas, como dice la norma PDF,
//    y decodificando escapes "#xx" (ej. /J#53 = /JS) para que no se cuelen;
//  - /OpenAction y /AA ya no bloquean por sí solos: los usan muchos sistemas
//    para fijar el zoom o la página al abrir. Lo peligroso es la acción que
//    disparan (JavaScript, Launch, SubmitForm), y esa se sigue detectando.

import zlib from 'zlib';

const FIRMA_PDF = '%PDF-';

// Un nombre PDF termina en espacio o en un delimitador del formato.
const FIN_NOMBRE = '(?=[\\s/\\[\\]<>(){}%]|$)';

const PATRONES_PELIGROSOS = [
  { patron: new RegExp('/JavaScript' + FIN_NOMBRE), motivo: 'contiene JavaScript embebido (/JavaScript)' },
  { patron: new RegExp('/JS' + FIN_NOMBRE), motivo: 'contiene JavaScript embebido (/JS)' },
  { patron: new RegExp('/Launch' + FIN_NOMBRE), motivo: 'intenta lanzar un programa o comando externo (/Launch)' },
  { patron: new RegExp('/EmbeddedFile' + FIN_NOMBRE), motivo: 'contiene un archivo incrustado (/EmbeddedFile)' },
  { patron: new RegExp('/RichMedia' + FIN_NOMBRE), motivo: 'contiene contenido Flash/RichMedia embebido' },
  { patron: new RegExp('/SubmitForm' + FIN_NOMBRE), motivo: 'envía datos del formulario a una URL externa (/SubmitForm)' }
];

// Decodifica los escapes hexadecimales de nombres PDF (/J#53 -> /JS).
const decodificarNombres = (texto) =>
  texto.replace(/\/[^\s/\[\]<>(){}%]*#[0-9A-Fa-f]{2}[^\s/\[\]<>(){}%]*/g, (nombre) =>
    nombre.replace(/#([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))));

const inflar = (datos) => {
  try { return zlib.inflateSync(datos); } catch { /* sigue */ }
  try { return zlib.inflateSync(datos, { finishFlush: zlib.constants.Z_SYNC_FLUSH }); } catch { return null; }
};

// Separa el archivo en "estructura" (todo lo que no es contenido de stream)
// y descomprime los streams de objetos (/ObjStm), que contienen diccionarios.
const extraerEstructura = (buffer) => {
  const texto = buffer.toString('latin1');
  const partes = [];
  let cursor = 0;
  let streamsSalteados = 0;
  let objStmRevisados = 0;
  const reInicio = /stream\r?\n/g;

  while (cursor < texto.length) {
    reInicio.lastIndex = cursor;
    let m = reInicio.exec(texto);
    // Saltear el "stream" que forma parte de "endstream".
    while (m && texto.slice(Math.max(0, m.index - 3), m.index) === 'end') {
      m = reInicio.exec(texto);
    }
    if (!m) {
      partes.push(texto.slice(cursor));
      break;
    }
    const dicc = texto.slice(cursor, m.index);
    partes.push(dicc);
    const inicioDatos = m.index + m[0].length;
    const fin = texto.indexOf('endstream', inicioDatos);
    if (fin === -1) {
      // Stream sin cerrar (archivo truncado): revisamos el resto como texto
      // para no dejar pasar nada escondido ahí.
      partes.push(texto.slice(inicioDatos));
      break;
    }

    // Diccionario de este stream: lo que hay desde el último "obj".
    const ultimoObj = dicc.lastIndexOf('obj');
    const diccStream = ultimoObj === -1 ? dicc.slice(-2000) : dicc.slice(ultimoObj);
    if (/\/Type\s*\/ObjStm/.test(diccStream)) {
      const datos = buffer.subarray(inicioDatos, fin);
      let legible = null;
      if (/\/FlateDecode/.test(diccStream)) legible = inflar(datos);
      else if (!/\/Filter/.test(diccStream)) legible = datos;
      // Si no se pudo leer, se revisa crudo (comportamiento anterior, más estricto).
      partes.push((legible || datos).toString('latin1'));
      objStmRevisados++;
    } else {
      streamsSalteados++;
    }
    cursor = fin + 'endstream'.length;
  }

  return { estructura: decodificarNombres(partes.join('\n')), streamsSalteados, objStmRevisados };
};

// Analiza el buffer crudo del archivo. Devuelve { seguro, motivos } — si
// seguro es false, motivos siempre tiene al menos una entrada legible.
export const analizarPdf = (buffer) => {
  console.log('🔍 [DEBUG-SERVICE-PDFSECURITY] analizarPdf() — tamaño del buffer recibido (bytes):', buffer?.length);
  try {
    const motivos = [];

    // 1. Firma binaria real: un PDF legítimo empieza con "%PDF-" (dentro de los
    // primeros bytes; algunos generadores agregan un pequeño preámbulo). Esto
    // atrapa ejecutables o scripts renombrados con extensión/mime falso.
    const inicio = buffer.subarray(0, 1024).toString('latin1');
    console.log('🔍 [DEBUG-SERVICE-PDFSECURITY] analizarPdf() — análisis 1/2: verificación de firma binaria "%PDF-" en los primeros 1024 bytes');
    if (!inicio.includes(FIRMA_PDF)) {
      motivos.push('El archivo no tiene la firma binaria de un PDF real (falta "%PDF-" en la cabecera).');
      const resultado = { seguro: false, motivos };
      console.log('❌ [DEBUG-SERVICE-PDFSECURITY] analizarPdf() — BLOQUEADO — falta firma "%PDF-". resultado:', resultado);
      return resultado;
    }
    console.log('✅ [DEBUG-SERVICE-PDFSECURITY] analizarPdf() — firma "%PDF-" encontrada, el archivo es un PDF real');

    // 2. Búsqueda de acciones peligrosas en la estructura del PDF (sin el
    // contenido binario de imágenes/fuentes, que generaba falsos positivos).
    const { estructura, streamsSalteados, objStmRevisados } = extraerEstructura(buffer);
    console.log('🔍 [DEBUG-SERVICE-PDFSECURITY] analizarPdf() — análisis 2/2: búsqueda de patrones peligrosos (', PATRONES_PELIGROSOS.length, 'patrones) en la estructura. Streams de contenido salteados:', streamsSalteados, '— streams de objetos revisados:', objStmRevisados, '— caracteres analizados:', estructura.length);
    for (const { patron, motivo } of PATRONES_PELIGROSOS) {
      if (patron.test(estructura)) {
        console.log('⚠️ [DEBUG-SERVICE-PDFSECURITY] analizarPdf() — patrón peligroso detectado:', patron, '— motivo:', motivo);
        motivos.push(motivo);
      }
    }

    const resultado = { seguro: motivos.length === 0, motivos };
    if (resultado.seguro) {
      console.log('✅ [DEBUG-SERVICE-PDFSECURITY] analizarPdf() — SEGURO — sin patrones peligrosos detectados. resultado:', resultado);
    } else {
      console.log('❌ [DEBUG-SERVICE-PDFSECURITY] analizarPdf() — BLOQUEADO — motivos:', motivos, '. resultado:', resultado);
    }
    return resultado;
  } catch (err) {
    console.error('❌ [DEBUG-SERVICE-PDFSECURITY] analizarPdf() — error:', err?.message, err?.stack);
    throw err;
  }
};

// Determina si un documento entrante de WhatsApp debe tratarse como PDF,
// mirando tanto el mime type real (del header de descarga) como el nombre
// de archivo declarado por Meta.
export const esDocumentoPdf = (mimeType, filename) => {
  console.log('🔍 [DEBUG-SERVICE-PDFSECURITY] esDocumentoPdf() — mimeType:', mimeType, 'filename:', filename);
  const resultado = mimeType === 'application/pdf' || (filename || '').toLowerCase().endsWith('.pdf');
  console.log('✅ [DEBUG-SERVICE-PDFSECURITY] esDocumentoPdf() — resultado:', resultado);
  return resultado;
};
