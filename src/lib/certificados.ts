// Utilidades del certificado (solo servidor): QR en SVG, fechas, textos del documento y el PDF.
// El QR lleva al enlace público de verificación: {origen}/verificar?codigo=XXXXXXXXXX
//
// Diseño (A4 horizontal, 842 × 595 pt): el PDF se dibuja con las medidas de DISENO y la vista de
// Mis certificados (src/components/Certificado.astro) usa las mismas medidas en cqw (pt ÷ 8,42), así que los
// dos se ven iguales. Si cambias una medida aquí, cámbiala también allí.
// El documento es siempre en español (es el certificado emitido); su descripción para lector sí se traduce.
import QRCode from 'qrcode';
import { PDFDocument, StandardFonts, LineCapStyle, rgb, degrees, type PDFFont, type PDFPage } from 'pdf-lib';
import type { CertificadoVista } from './repositorio';
import { formatearFecha, formatearNumero, LOCALE, t, type Idioma } from '../i18n';

export function enlaceVerificacion(origen: string, codigo: string): string {
  return `${origen}/verificar?codigo=${codigo}`;
}

/** "28 de octubre de 2026" / "October 28, 2026" (hora de Perú). El PDF y la vista del certificado: siempre en español. */
export function fechaLarga(fecha: Date, idioma: Idioma = 'es'): string {
  return new Intl.DateTimeFormat(LOCALE[idioma], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Lima' }).format(fecha);
}

export async function qrSVG(texto: string): Promise<string> {
  return QRCode.toString(texto, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#17153B', light: '#FFFFFF' } });
}

/** "Básico · Diseño · 1 hora académica · Nota final 20/20" (plurales con t(), como en todo el sitio).
    La nota es la mejor de la evaluación final; si no hay intento enviado, no se muestra. */
export function datosCertificado(c: CertificadoVista, idioma: Idioma = 'es'): string {
  const partes = [
    t(idioma, `catalogo.niveles.${c.curso.nivel}`),
    t(idioma, `catalogo.categorias.${c.curso.categoria}`),
    t(idioma, 'certificadoDoc.horas', { n: c.curso.horas }),
  ];
  if (c.notaFinal !== null) partes.push(t(idioma, 'certificadoDoc.nota', { nota: formatearNumero(c.notaFinal, idioma) }));
  return partes.join(' · ');
}

/** Lo que recibe el navegador en Mis certificados. `emitido` / `anulado` / `datos`: como en el documento
    (español, igual que el PDF); `emitidoUI` / `anuladoUI` / `datosUI`: en el idioma de la pantalla. */
export async function aJSONCertificado(c: CertificadoVista, origen: string, idioma: Idioma = 'es') {
  const enlace = enlaceVerificacion(origen, c.codigo);
  return {
    codigo: c.codigo,
    nombre: c.nombre,
    estado: c.estado,
    emitido: t('es', 'certificadoDoc.emitido', { fecha: fechaLarga(c.emitidoEn) }),
    anulado: c.anuladoEn ? fechaLarga(c.anuladoEn) : null,
    emitidoUI: formatearFecha(c.emitidoEn, idioma),
    anuladoUI: c.anuladoEn ? formatearFecha(c.anuladoEn, idioma) : null,
    datos: datosCertificado(c, 'es'),
    datosUI: datosCertificado(c, idioma),
    curso: { titulo: c.curso.titulo, horas: c.curso.horas, color: c.curso.color, icono: c.curso.icono, slug: c.curso.slug, categoria: c.curso.categoria },
    enlace,
    qr: await qrSVG(enlace),
  };
}

// ─── Diseño compartido (pt; origen arriba a la izquierda, como en la pantalla) ──────────────────
export const DISENO = {
  ancho: 842,
  alto: 595,
  /** Anillos del marco desde el borde: índigo 0–14, papel, amarillo 22–23,5, papel, línea índigo 27–27,6. */
  marco: { indigo: 14, amarillo: [22, 23.5], linea: [27, 27.6], rombo: 9 },
  /** Patrón de rombos: líneas a ±45° cada 16,84 pt (2 cqw), 0,6 pt de grosor. */
  patron: { paso: 16.84, grosor: 0.6 },
  logo: { arriba: 50, icono: 30, texto: 20 },
  titulo: { base: 130, tam: 28, espacio: 2.5 },
  raya: { arriba: 143, ancho: 56, alto: 3 },
  otorga: { base: 188, tam: 13 },
  nombre: { base: 234, tam: 34, min: 18, ancho: 640, raya: 249, rayaAncho: 360 },
  por: { base: 278, tam: 13 },
  curso: { base: 312, tam: 22, min: 13, ancho: 680 },
  datos: { base: 338, tam: 13 },
  emitido: { base: 358, tam: 11.5 },
  firma: { linea: 474, x: [55, 315], base: 492, tam: 13, detalle: [508, 520], tamDetalle: 9.5 },
  medalla: { x: 371, arriba: 398, r: 50 },
  qr: { x: 702, arriba: 410, lado: 100, margen: 4 },
  codigo: { derecha: 690, etiqueta: 488, valor: 510, tamEtiqueta: 8.5, tam: 17, espacio: 1.5 },
  franja: { arriba: 530, alto: 28, margen: 40, tam: 10 },
} as const;

// Colores = tokens.css (tema Claro; el certificado es siempre claro: .siempre-claro en la vista).
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const COLOR = {
  ink: hex('#17153B'),
  ink2: hex('#4B4A63'),
  ink3: hex('#6E6D85'),
  indigo: hex('#1B1750'),
  indigo3: hex('#3B34B0'),
  indigoT: hex('#E8E6F7'),
  yellow: hex('#FFD23F'),
  papel: hex('#FBFAF6'),
  papelRaya: hex('#DCDBE8'),
  white: hex('#FFFFFF'),
  red: hex('#9B1C1C'),
};

/** Las fuentes estándar del PDF usan WinAnsi: se quitan los caracteres que no puede dibujar
    (se conservan los de WinAnsi fuera de Latin-1 que usamos: comillas, guiones, «›», «…»). */
const seguro = (t: string) => t.replace(/[^\x20-\xFF–—‘’“”…‹›]/g, '');

/** Texto con espaciado entre letras (pdf-lib no lo trae): letra por letra. */
function anchoEspaciado(texto: string, font: PDFFont, tam: number, espacio: number): number {
  return font.widthOfTextAtSize(texto, tam) + espacio * Math.max(0, [...texto].length - 1);
}
function textoEspaciado(p: PDFPage, texto: string, x: number, y: number, font: PDFFont, tam: number, espacio: number, color = COLOR.ink) {
  for (const letra of texto) {
    p.drawText(letra, { x, y, size: tam, font, color });
    x += font.widthOfTextAtSize(letra, tam) + espacio;
  }
}

/** Mayor tamaño (de `tam` hacia abajo, hasta `min`) con el que el texto cabe en `ancho`. */
function tamanoQueCabe(texto: string, font: PDFFont, tam: number, min: number, ancho: number): number {
  let s = tam;
  while (s > min && font.widthOfTextAtSize(texto, s) > ancho) s -= 0.5;
  return s;
}

/** PDF A4 horizontal con el mismo diseño que la vista de Mis certificados. */
export async function pdfCertificado(c: CertificadoVista, origen: string): Promise<Uint8Array> {
  const D = DISENO;
  const W = D.ancho;
  const H = D.alto;
  const es = (clave: string, v?: Record<string, string | number>) => seguro(t('es', `certificadoDoc.${clave}`, v));

  const pdf = await PDFDocument.create();
  pdf.setTitle(seguro(`Certificado ${c.codigo} · ${c.curso.titulo}`));
  pdf.setAuthor('AulaViva');
  pdf.setSubject(seguro(`Certificado de aprobación de ${c.nombre}`));
  pdf.setLanguage('es-PE');
  const p = pdf.addPage([W, H]);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  /** y desde arriba (como la pantalla) → y del PDF (desde abajo). */
  const Y = (arriba: number) => H - arriba;
  const centrado = (texto: string, base: number, tam: number, font = normal, color = COLOR.ink2) => {
    const s = seguro(texto);
    p.drawText(s, { x: (W - font.widthOfTextAtSize(s, tam)) / 2, y: Y(base), size: tam, font, color });
  };

  // ── Marco: índigo, papel, línea amarilla, línea índigo fina y rombos amarillos en las esquinas ──
  const M = D.marco;
  p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: COLOR.indigo });
  p.drawRectangle({ x: M.indigo, y: M.indigo, width: W - 2 * M.indigo, height: H - 2 * M.indigo, color: COLOR.papel });

  // Patrón de rombos muy suave, solo dentro de la línea índigo fina
  const x0 = M.linea[1];
  const x1 = W - M.linea[1];
  const y0 = M.linea[1];
  const y1 = H - M.linea[1];
  const paso = D.patron.paso * Math.SQRT2; // separación horizontal entre líneas a 45°
  for (const signo of [1, -1]) {
    // líneas y = signo·x + k (coordenadas de arriba hacia abajo), recortadas al rectángulo
    const kMin = signo === 1 ? y0 - x1 : y0 + x0;
    const kMax = signo === 1 ? y1 - x0 : y1 + x1;
    for (let k = Math.ceil(kMin / paso) * paso; k <= kMax; k += paso) {
      const puntos: [number, number][] = [];
      for (const x of [x0, x1]) {
        const y = signo * x + k;
        if (y >= y0 && y <= y1) puntos.push([x, y]);
      }
      for (const y of [y0, y1]) {
        const x = (y - k) * signo;
        if (x > x0 && x < x1) puntos.push([x, y]);
      }
      if (puntos.length < 2) continue;
      p.drawLine({ start: { x: puntos[0][0], y: Y(puntos[0][1]) }, end: { x: puntos[1][0], y: Y(puntos[1][1]) }, thickness: D.patron.grosor, color: COLOR.indigoT, opacity: 0.8 });
    }
  }
  const anillo = ([a, b]: readonly [number, number], color: ReturnType<typeof rgb>) =>
    p.drawRectangle({ x: (a + b) / 2, y: (a + b) / 2, width: W - a - b, height: H - a - b, borderColor: color, borderWidth: b - a });
  anillo(M.amarillo, COLOR.yellow);
  anillo(M.linea, COLOR.indigo);
  const centroRombo = (M.amarillo[0] + M.amarillo[1]) / 2;
  for (const [cx, cy] of [[centroRombo, centroRombo], [W - centroRombo, centroRombo], [centroRombo, H - centroRombo], [W - centroRombo, H - centroRombo]]) {
    const l = M.rombo;
    p.drawRectangle({ x: cx - l / Math.SQRT2, y: Y(cy), width: l, height: l, color: COLOR.yellow, rotate: degrees(-45) });
  }

  // ── Logo + título ──
  const L = D.logo;
  const marca = 'AulaViva';
  const anchoLogo = L.icono + 8 + negrita.widthOfTextAtSize(marca, L.texto);
  const xl = (W - anchoLogo) / 2;
  const escala = L.icono / 40;
  p.drawRectangle({ x: xl, y: Y(L.arriba + L.icono), width: L.icono, height: L.icono, color: COLOR.yellow });
  p.drawSvgPath('M12 30 20 10l8 20', { x: xl, y: Y(L.arriba), scale: escala, borderColor: COLOR.ink, borderWidth: 3.5 * escala, borderLineCap: LineCapStyle.Round });
  p.drawCircle({ x: xl + 20 * escala, y: Y(L.arriba + 23 * escala), size: 2.6 * escala, color: COLOR.ink });
  p.drawText(marca, { x: xl + L.icono + 8, y: Y(L.arriba + L.icono / 2 + L.texto * 0.35), size: L.texto, font: negrita, color: COLOR.ink });

  const T = D.titulo;
  const titulo = es('tipo').toLocaleUpperCase('es-PE');
  textoEspaciado(p, titulo, (W - anchoEspaciado(titulo, negrita, T.tam, T.espacio)) / 2, Y(T.base), negrita, T.tam, T.espacio, COLOR.indigo);
  p.drawRectangle({ x: (W - D.raya.ancho) / 2, y: Y(D.raya.arriba + D.raya.alto), width: D.raya.ancho, height: D.raya.alto, color: COLOR.yellow });

  // ── Nombre, curso y datos ──
  centrado(es('otorga'), D.otorga.base, D.otorga.tam);
  const nombre = seguro(c.nombre);
  centrado(nombre, D.nombre.base, tamanoQueCabe(nombre, negrita, D.nombre.tam, D.nombre.min, D.nombre.ancho), negrita, COLOR.ink);
  p.drawRectangle({ x: (W - D.nombre.rayaAncho) / 2, y: Y(D.nombre.raya + 0.75), width: D.nombre.rayaAncho, height: 0.75, color: COLOR.papelRaya });
  centrado(es('por'), D.por.base, D.por.tam);
  const curso = seguro(c.curso.titulo);
  centrado(curso, D.curso.base, tamanoQueCabe(curso, negrita, D.curso.tam, D.curso.min, D.curso.ancho), negrita, COLOR.indigo3);
  centrado(datosCertificado(c, 'es'), D.datos.base, D.datos.tam, normal, COLOR.ink2);
  centrado(es('emitido', { fecha: fechaLarga(c.emitidoEn) }), D.emitido.base, D.emitido.tam, normal, COLOR.ink2);

  // ── Firma (izquierda) ──
  const F = D.firma;
  const cxFirma = (F.x[0] + F.x[1]) / 2;
  p.drawRectangle({ x: F.x[0], y: Y(F.linea + 0.75), width: F.x[1] - F.x[0], height: 0.75, color: COLOR.ink3 });
  const firma = es('firma');
  p.drawText(firma, { x: cxFirma - negrita.widthOfTextAtSize(firma, F.tam) / 2, y: Y(F.base), size: F.tam, font: negrita, color: COLOR.ink });
  es('firmaDetalle').split(' · ').forEach((linea, i) => {
    p.drawText(linea, { x: cxFirma - normal.widthOfTextAtSize(linea, F.tamDetalle) / 2, y: Y(F.detalle[i] ?? F.detalle[1]), size: F.tamDetalle, font: normal, color: COLOR.ink2 });
  });

  // ── Medalla (centro): cintas, sello amarillo, texto circular y la «A» del logo ──
  const Md = D.medalla;
  const mx = (x: number) => Md.x + x; // la medalla usa un viewBox de 100 × 128 (como su SVG en la vista)
  const my = (y: number) => Y(Md.arriba + y);
  for (const cinta of ['M30 80 L18 126 L30 118 L40 124 L46 88 Z', 'M70 80 L82 126 L70 118 L60 124 L54 88 Z']) {
    p.drawSvgPath(cinta, { x: Md.x, y: Y(Md.arriba), color: COLOR.indigo });
  }
  p.drawCircle({ x: mx(50), y: my(50), size: Md.r, color: COLOR.yellow });
  p.drawCircle({ x: mx(50), y: my(50), size: 46.5, borderColor: COLOR.indigo, borderWidth: 1.2 });
  p.drawCircle({ x: mx(50), y: my(50), size: 33, color: COLOR.indigo });
  p.drawSvgPath('M42 60 50 40l8 20', { x: Md.x, y: Y(Md.arriba), borderColor: COLOR.yellow, borderWidth: 3.5, borderLineCap: LineCapStyle.Round });
  p.drawCircle({ x: mx(50), y: my(53), size: 2.6, color: COLOR.yellow });
  // Texto circular: empieza arriba y gira en el sentido del reloj, repartido en toda la circunferencia
  const circular = `${es('medalla').toLocaleUpperCase('es-PE')} · `;
  const rTexto = 40;
  const tamCirc = 7.2;
  const letras = [...circular];
  const anchos = letras.map((l) => negrita.widthOfTextAtSize(l, tamCirc));
  const espacio = (2 * Math.PI * rTexto - anchos.reduce((a, b) => a + b, 0)) / letras.length;
  let arco = 0;
  letras.forEach((letra, i) => {
    const phi = arco / rTexto;
    p.drawText(letra, {
      x: mx(50 + rTexto * Math.sin(phi)),
      y: my(50 - rTexto * Math.cos(phi)),
      size: tamCirc,
      font: negrita,
      color: COLOR.indigo,
      rotate: degrees((-phi * 180) / Math.PI),
    });
    arco += anchos[i] + espacio;
  });

  // ── Código + QR (abajo a la derecha) ──
  const Q = D.qr;
  p.drawRectangle({ x: Q.x - Q.margen, y: Y(Q.arriba + Q.lado + Q.margen), width: Q.lado + 2 * Q.margen, height: Q.lado + 2 * Q.margen, color: COLOR.white });
  const qr = await QRCode.toDataURL(enlaceVerificacion(origen, c.codigo), { margin: 0, width: 400, color: { dark: '#17153B', light: '#FFFFFF' } });
  p.drawImage(await pdf.embedPng(qr), { x: Q.x, y: Y(Q.arriba + Q.lado), width: Q.lado, height: Q.lado });
  const C = D.codigo;
  const etiqueta = es('codigo').toLocaleUpperCase('es-PE');
  textoEspaciado(p, etiqueta, C.derecha - anchoEspaciado(etiqueta, negrita, C.tamEtiqueta, 1), Y(C.etiqueta), negrita, C.tamEtiqueta, 1, COLOR.ink2);
  textoEspaciado(p, c.codigo, C.derecha - anchoEspaciado(c.codigo, negrita, C.tam, C.espacio), Y(C.valor), negrita, C.tam, C.espacio, COLOR.ink);

  // ── Franja inferior: cómo verificar ──
  const Fr = D.franja;
  p.drawRectangle({ x: Fr.margen, y: Y(Fr.arriba + Fr.alto), width: W - 2 * Fr.margen, height: Fr.alto, color: COLOR.indigoT });
  centrado(es('verifica'), Fr.arriba + Fr.alto / 2 + Fr.tam * 0.35, Fr.tam, normal, COLOR.ink);

  if (c.estado === 'anulado') {
    p.drawRectangle({ x: 0, y: H / 2 - 30, width: W, height: 60, color: COLOR.red, opacity: 0.88 });
    const anulado = es('anulado').toLocaleUpperCase('es-PE');
    textoEspaciado(p, anulado, (W - anchoEspaciado(anulado, negrita, 28, 3)) / 2, H / 2 - 10, negrita, 28, 3, COLOR.white);
  }
  return pdf.save();
}
