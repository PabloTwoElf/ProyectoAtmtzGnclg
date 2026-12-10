'use client';

/**
 * PDFs del consultorio, generados en el navegador (no pasan por el servidor):
 *  - Receta médica (A4) sobre la hoja membretada del doctor, con espacio para la firma (ver receta-hoja.ts).
 *  - Pre-factura (A4): comprobante interno, sin validez tributaria.
 * jsPDF se carga solo cuando se pide un PDF.
 */
import type { jsPDF as JsPDF } from 'jspdf';
import Logo from '@/assets/logo.svg';
import { DOCTOR } from '@/config/clinic';
import { folio, formatDateFull, formatUsd } from '@/lib/medical/format';
import { BUYER_ID_LABEL, PAYMENT_METHOD_LABEL, type Charge, type Prescription } from '@/lib/medical/types';
import { todayInClinic } from '@/lib/schedule';
import { downloadBlob } from './files';
import { waLink } from '@/lib/medical/whatsapp';
import { HOJA, bodyLines, hojaOf, type HojaReceta } from './receta-hoja';

const PURPLE: [number, number, number] = [106, 76, 147];
const TEAL: [number, number, number] = [42, 157, 143];
const INK: [number, number, number] = [30, 41, 59];
const MUTED: [number, number, number] = [100, 116, 139];
const LINE: [number, number, number] = [226, 232, 240];

let logoCache: Promise<string | null> | null = null;

/** El logo (SVG) se convierte a PNG una sola vez para incrustarlo en el PDF. */
function logoPng(): Promise<string | null> {
  logoCache ??= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 400;
      canvas.getContext('2d')!.drawImage(img, 0, 0, 400, 400);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(null);
    img.src = (Logo as { src: string }).src;
  });
  return logoCache;
}

async function newDoc(format: 'a4' | 'a5') {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format });
  doc.setProperties({ creator: 'GYNE-AC', author: DOCTOR.name });
  return doc;
}

function letterhead(doc: JsPDF, logo: string | null, right: { title: string; folio: string; date: string }) {
  const width = doc.internal.pageSize.getWidth();
  const margin = 12;
  doc.setFillColor(...PURPLE);
  doc.rect(0, 0, width, 3, 'F');
  doc.setFillColor(...TEAL);
  doc.rect(width * 0.62, 0, width * 0.38, 3, 'F');

  let x = margin;
  if (logo) {
    doc.addImage(logo, 'PNG', margin, 8, 15, 15, 'logo', 'FAST');
    x = margin + 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...PURPLE);
  doc.text(DOCTOR.brand, x, 13);
  doc.setFontSize(9.5);
  doc.setTextColor(...INK);
  doc.text(DOCTOR.name, x, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(DOCTOR.specialty + (DOCTOR.registration ? ` · Reg. ${DOCTOR.registration}` : ''), x, 22);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...TEAL);
  doc.text(right.title, width - margin, 11, { align: 'right' });
  doc.setFontSize(10.5);
  doc.setTextColor(...INK);
  doc.text(right.folio, width - margin, 16, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(right.date, width - margin, 20.5, { align: 'right' });

  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.3);
  doc.line(margin, 27, width - margin, 27);
  return 33;
}

function footer(doc: JsPDF, note?: string) {
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LINE);
    doc.line(12, height - 13, width - 12, height - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...MUTED);
    const contact = `${DOCTOR.address} · ${DOCTOR.phone} · ${DOCTOR.email}`;
    doc.text(doc.splitTextToSize(contact, width - 24)[0], width / 2, height - 9, { align: 'center' });
    if (note) doc.text(note, width / 2, height - 5.5, { align: 'center' });
    if (pages > 1) doc.text(`${i}/${pages}`, width - 12, height - 5.5, { align: 'right' });
  }
}

function label(doc: JsPDF, text: string, x: number, y: number) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...MUTED);
  doc.text(text.toUpperCase(), x, y);
}

function value(doc: JsPDF, text: string, x: number, y: number, maxWidth?: number, size = 9.5) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(size);
  doc.setTextColor(...INK);
  const lines = maxWidth ? doc.splitTextToSize(text, maxWidth) : [text];
  doc.text(lines, x, y);
  return lines.length;
}

// ---------------------------------------------------------------------------
// Receta sobre la hoja membretada (A4)
// ---------------------------------------------------------------------------

let membreteCache: Promise<Uint8Array> | null = null;

/** La imagen de la hoja membretada (solo con sesión del panel). */
function membrete(): Promise<Uint8Array> {
  membreteCache ??= fetch('/api/admin/membrete')
    .then((res) => {
      if (!res.ok) throw new Error('No se pudo cargar la hoja membretada.');
      return res.arrayBuffer();
    })
    .then((buffer) => new Uint8Array(buffer));
  membreteCache.catch(() => {
    membreteCache = null;
  });
  return membreteCache;
}

/** Ajusta un texto de una línea al ancho: achica la letra hasta 8 pt y, si aún no entra, lo corta con "…". */
function fitLine(doc: JsPDF, text: string, maxWidth: number, size: number): { text: string; size: number } {
  let current = size;
  doc.setFontSize(current);
  while (current > 8 && doc.getTextWidth(text) > maxWidth) doc.setFontSize((current -= 0.5));
  if (doc.getTextWidth(text) <= maxWidth) return { text, size: current };
  let cut = text;
  while (cut.length > 1 && doc.getTextWidth(`${cut}…`) > maxWidth) cut = cut.slice(0, -1);
  return { text: `${cut.trimEnd()}…`, size: current };
}

function labelAt(doc: JsPDF, text: string, x: number, y: number, align: 'left' | 'right' = 'left') {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(HOJA.size.label);
  doc.setTextColor(...HOJA.color.teal);
  doc.text(text.toUpperCase(), x, y, { align, charSpace: 0.15 });
  return doc.getTextWidth(text.toUpperCase()) + text.length * 0.15;
}

function drawHeader(doc: JsPDF, hoja: HojaReceta) {
  const { left, right, size, color } = HOJA;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(size.header);
  doc.setTextColor(...color.soft);
  doc.text(hoja.date, left, HOJA.headerY);
  if (hoja.folio) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(size.patient);
    doc.setTextColor(...color.ink);
    doc.text(hoja.folio, right, HOJA.headerY, { align: 'right' });
    const folioWidth = doc.getTextWidth(hoja.folio);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(HOJA.size.label);
    doc.setTextColor(...color.purple);
    doc.text('RECETA', right - folioWidth - 2.5, HOJA.headerY, { align: 'right', charSpace: 0.15 });
  }

  // Paciente · C.I. · Edad
  const y = HOJA.patientY;
  const patientX = left + labelAt(doc, 'Paciente', left, y) + 2.5;
  doc.setFont('helvetica', 'bold');
  const name = fitLine(doc, hoja.patient, 124 - patientX, size.patient);
  doc.setFontSize(name.size);
  doc.setTextColor(...color.ink);
  doc.text(name.text, patientX, y);

  const ciX = 128 + labelAt(doc, 'C.I.', 128, y) + 2.5;
  doc.setFont('helvetica', 'normal');
  const ci = fitLine(doc, hoja.cedula, 160 - ciX, size.header);
  doc.setFontSize(ci.size);
  doc.setTextColor(...color.ink);
  doc.text(ci.text, ciX, y);

  const ageX = 163 + labelAt(doc, 'Edad', 163, y) + 2.5;
  doc.setFont('helvetica', 'normal');
  const age = fitLine(doc, hoja.age, right - ageX, size.header);
  doc.setFontSize(age.size);
  doc.setTextColor(...color.ink);
  doc.text(age.text, ageX, y);

  // Diagnóstico
  const dxX = left + labelAt(doc, 'Diagnóstico', left, HOJA.diagnosisY) + 2.5;
  doc.setFont('helvetica', 'normal');
  const dx = fitLine(doc, hoja.diagnosis, right - dxX, size.header);
  doc.setFontSize(dx.size);
  doc.setTextColor(...color.ink);
  doc.text(dx.text, dxX, HOJA.diagnosisY);

  doc.setDrawColor(...color.rule);
  doc.setLineWidth(0.3);
  doc.line(left, HOJA.ruleY, right, HOJA.ruleY);

  if (hoja.showRp) {
    doc.setFont('times', 'bolditalic');
    doc.setFontSize(size.rp);
    doc.setTextColor(...color.purple);
    doc.text('Rp.', left, HOJA.rpY);
  }
}

function drawSignature(doc: JsPDF) {
  const { x1, x2, y } = HOJA.signature;
  doc.setDrawColor(...HOJA.color.muted);
  doc.setLineWidth(0.25);
  doc.line(x1, y, x2, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...HOJA.color.muted);
  doc.text('Firma y sello', (x1 + x2) / 2, y + 4, { align: 'center' });
}

/**
 * Coloca los medicamentos, las indicaciones y el próximo control a partir de la línea `startY`.
 * Con `draw` = false solo mide: devuelve cuántas hojas harían falta a esa escala.
 */
function flowHoja(doc: JsPDF, hoja: HojaReceta, scale: number, draw: boolean, onNewPage: () => void): number {
  const { left, right, size, lineHeight, gap, color } = HOJA;
  const width = right - left;
  let pages = 1;
  let y = hoja.showRp ? HOJA.bodyY : HOJA.rpY - 2;
  const place = () => {
    if (y > HOJA.bottom) {
      pages += 1;
      if (draw) onNewPage();
      y = HOJA.continueY;
    }
  };

  // Cada renglón ya partido al ancho de la columna
  const lines = bodyLines(hoja.body).map((line) => {
    const bold = line.kind === 'title';
    const pt = (bold ? size.title : size.line) * scale;
    const x = left + (line.kind === 'detail' ? HOJA.indent : 0);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(pt);
    const parts: string[] = line.kind === 'blank' ? [] : doc.splitTextToSize(line.text, width - (x - left));
    return { ...line, bold, pt, x, parts, step: (bold ? lineHeight.title : lineHeight.line) * scale };
  });

  let first = true;
  lines.forEach((line, i) => {
    if (line.kind === 'blank') {
      y += gap.blank * scale;
      return;
    }
    if (line.kind === 'title') {
      if (!first) y += gap.title * scale;
      // Un medicamento no se parte entre dos hojas: su nombre va junto con sus indicaciones
      let height = line.parts.length * line.step;
      let lastStep = line.step;
      for (let j = i + 1; j < lines.length && lines[j].kind === 'detail'; j++) {
        height += lines[j].parts.length * lines[j].step;
        lastStep = lines[j].step;
      }
      // última línea base del bloque = y + height - lastStep
      if (y + height - lastStep > HOJA.bottom && height - lastStep <= HOJA.bottom - HOJA.continueY) {
        y = HOJA.bottom + 1;
        place();
      }
    }
    first = false;
    for (const part of line.parts) {
      place();
      if (draw) {
        doc.setFont('helvetica', line.bold ? 'bold' : 'normal');
        doc.setFontSize(line.pt);
        doc.setTextColor(...(line.kind === 'detail' ? color.soft : color.ink));
        doc.text(part, line.x, y);
      }
      y += line.step;
    }
  });

  if (hoja.instructions.trim()) {
    y += gap.beforeInstructions * scale;
    place();
    if (draw) labelAt(doc, 'Indicaciones', left, y);
    y += gap.afterLabel * scale;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size.instructions * scale);
    const wrapped: string[] = doc.splitTextToSize(hoja.instructions.trim(), width);
    for (const part of wrapped) {
      place();
      if (draw) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(size.instructions * scale);
        doc.setTextColor(...color.ink);
        doc.text(part, left, y);
      }
      y += lineHeight.instructions * scale;
    }
  }

  if (hoja.nextVisit.trim()) {
    y += gap.beforeNext * scale;
    place();
    if (draw) {
      const x = left + labelAt(doc, 'Próximo control', left, y) + 2.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(size.instructions * scale);
      doc.setTextColor(...color.ink);
      doc.text(hoja.nextVisit.trim(), x, y);
    }
  }
  return pages;
}

let measureDoc: Promise<JsPDF> | null = null;

/** Tamaño de letra con el que la receta entra en una hoja (o el mínimo, si necesita más). */
export async function measureHoja(hoja: HojaReceta): Promise<{ scale: number; pages: number }> {
  measureDoc ??= newDoc('a4');
  const doc = await measureDoc;
  for (const scale of HOJA.scales) {
    const pages = flowHoja(doc, hoja, scale, false, () => undefined);
    if (pages === 1) return { scale, pages };
  }
  const scale = HOJA.scales[HOJA.scales.length - 1];
  return { scale, pages: flowHoja(doc, hoja, scale, false, () => undefined) };
}

export async function hojaPdf(hoja: HojaReceta): Promise<Blob> {
  const [doc, background, fit] = await Promise.all([newDoc('a4'), membrete(), measureHoja(hoja)]);
  doc.setProperties({ title: hoja.folio ? `Receta ${hoja.folio}` : 'Receta', subject: hoja.patient });
  const paintBackground = () => doc.addImage(background, 'JPEG', 0, 0, HOJA.width, HOJA.height, 'membrete', 'FAST');
  paintBackground();
  drawHeader(doc, hoja);
  flowHoja(doc, hoja, fit.scale, true, () => {
    drawSignature(doc);
    doc.addPage();
    paintBackground();
  });
  drawSignature(doc);
  return doc.output('blob');
}

/** Receta en la hoja membretada, con los cambios hechos en este equipo si los hay. */
export async function prescriptionPdf(rx: Prescription): Promise<Blob> {
  return hojaPdf(hojaOf(rx));
}

export function prescriptionFileName(rx: Pick<Prescription, 'folio' | 'patientName'>) {
  return `Receta-${folio('R', rx.folio)}-${rx.patientName.split(' ')[0]}.pdf`;
}

/** ¿Este navegador no imprime un PDF dentro de la página? (celulares y Safari): se abre en otra pestaña. */
export function printNeedsNewTab() {
  const ua = navigator.userAgent;
  return /Android|iPhone|iPad|iPod/i.test(ua) || (/Safari/i.test(ua) && !/Chrome|Chromium|Edg|Firefox/i.test(ua));
}

/**
 * Abre el diálogo de impresión con el PDF tal cual (mismo resultado que el archivo descargado).
 * `tab` es una pestaña abierta antes de generar el PDF (los navegadores bloquean las que se abren después).
 */
export function printPdf(blob: Blob, tab: Window | null = null) {
  const url = URL.createObjectURL(blob);
  if (tab || printNeedsNewTab()) {
    if (tab) tab.location.href = url;
    else window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
    return;
  }
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;';
  frame.onload = () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      window.open(url, '_blank');
    }
    setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 5 * 60_000);
  };
  frame.src = url;
  document.body.appendChild(frame);
}

// ---------------------------------------------------------------------------
// Pre-factura
// ---------------------------------------------------------------------------

export interface Emisor {
  ruc: string;
  razonSocial: string;
  nombreComercial: string;
  direccionMatriz: string;
  obligadoContabilidad: string;
}

export async function invoicePdf(charge: Charge, emisor: Emisor): Promise<Blob> {
  const [doc, logo] = await Promise.all([newDoc('a4'), logoPng()]);
  const width = doc.internal.pageSize.getWidth();
  const margin = 12;
  const content = width - margin * 2;
  let y = letterhead(doc, logo, { title: 'PRE-FACTURA', folio: folio('C', charge.folio), date: formatDateFull(charge.chargedOn) });

  // Emisor y cliente
  const col = content / 2 - 3;
  doc.setDrawColor(...LINE);
  doc.roundedRect(margin, y - 4, col, 34, 2, 2, 'S');
  doc.roundedRect(margin + col + 6, y - 4, col, 34, 2, 2, 'S');

  label(doc, 'Emisor', margin + 4, y + 1);
  let ey = y + 6.5;
  ey += value(doc, emisor.razonSocial, margin + 4, ey, col - 8) * 4.6;
  ey += value(doc, `RUC: ${emisor.ruc || 'por registrar'}`, margin + 4, ey, col - 8, 8.5) * 4.2;
  ey += value(doc, emisor.direccionMatriz, margin + 4, ey, col - 8, 8.5) * 4.2;
  value(doc, `Obligado a llevar contabilidad: ${emisor.obligadoContabilidad}`, margin + 4, ey, col - 8, 8);

  const b = charge.billing;
  const cx = margin + col + 10;
  label(doc, 'Cliente', cx, y + 1);
  let cy = y + 6.5;
  if (b) {
    cy += value(doc, b.name, cx, cy, col - 8) * 4.6;
    cy += value(doc, `${BUYER_ID_LABEL[b.idType]}: ${b.idType === 'CONSUMIDOR_FINAL' ? '9999999999999' : b.idNumber}`, cx, cy, col - 8, 8.5) * 4.2;
    if (b.address) cy += value(doc, b.address, cx, cy, col - 8, 8.5) * 4.2;
    const contact = [b.email, b.phone].filter(Boolean).join(' · ');
    if (contact) value(doc, contact, cx, cy, col - 8, 8);
  } else {
    cy += value(doc, charge.patientName ?? 'Consumidor final', cx, cy, col - 8) * 4.6;
    value(doc, 'Consumidor final', cx, cy, col - 8, 8.5);
  }
  y += 38;

  // Detalle
  const cols = [margin, margin + content * 0.58, margin + content * 0.7, margin + content * 0.85];
  doc.setFillColor(246, 242, 251);
  doc.rect(margin, y, content, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...PURPLE);
  doc.text('DESCRIPCIÓN', cols[0] + 3, y + 5.2);
  doc.text('CANT.', cols[1] + 3, y + 5.2);
  doc.text('P. UNITARIO', cols[3] - 3, y + 5.2, { align: 'right' });
  doc.text('TOTAL', width - margin - 3, y + 5.2, { align: 'right' });
  y += 13;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...INK);
  const desc = doc.splitTextToSize(charge.concept, content * 0.55);
  doc.text(desc, cols[0] + 3, y);
  doc.text('1', cols[1] + 3, y);
  doc.text(formatUsd(charge.amount), cols[3] - 3, y, { align: 'right' });
  doc.text(formatUsd(charge.amount), width - margin - 3, y, { align: 'right' });
  y += desc.length * 4.6 + 3;
  doc.setDrawColor(...LINE);
  doc.line(margin, y, width - margin, y);
  y += 7;

  // Totales
  const tx = width - margin - 70;
  const row = (name: string, amount: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 11 : 9);
    doc.setTextColor(...(bold ? INK : MUTED));
    doc.text(name, tx, y);
    doc.setTextColor(...INK);
    doc.text(amount, width - margin - 3, y, { align: 'right' });
    y += bold ? 7 : 5.5;
  };
  row('Subtotal 0 %', formatUsd(charge.amount));
  row('Subtotal 15 %', formatUsd(0));
  row('IVA 15 %', formatUsd(0));
  doc.line(tx, y - 3, width - margin, y - 3);
  y += 1;
  row('TOTAL', formatUsd(charge.amount), true);

  // Pago
  y += 4;
  label(doc, 'Forma de pago', margin, y);
  value(doc, `${PAYMENT_METHOD_LABEL[charge.method]} · ${charge.status === 'PAGADO' ? 'Pagado' : 'Pendiente de pago'}`, margin, y + 5, undefined, 9);
  if (charge.notes) {
    label(doc, 'Observaciones', margin, y + 13);
    value(doc, charge.notes, margin, y + 18, content, 8.5);
  }

  // Aviso
  const height = doc.internal.pageSize.getHeight();
  doc.setFillColor(255, 251, 235);
  doc.roundedRect(margin, height - 38, content, 16, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(146, 64, 14);
  doc.text('Documento interno sin validez tributaria', margin + 4, height - 31.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text(
    doc.splitTextToSize(
      'Esta pre-factura no reemplaza a la factura electrónica autorizada por el SRI. La tarifa de IVA de los servicios de salud debe confirmarse con su contador.',
      content - 8
    ),
    margin + 4,
    height - 27
  );

  footer(doc, `Generado el ${formatDateFull(todayInClinic())}`);
  return doc.output('blob');
}

export function invoiceFileName(charge: Charge) {
  return `Prefactura-${folio('C', charge.folio)}.pdf`;
}

// ---------------------------------------------------------------------------
// Compartir
// ---------------------------------------------------------------------------

/**
 * Comparte el PDF. En el celular abre el menú de compartir (WhatsApp incluido) con el archivo adjunto.
 * En la computadora descarga el PDF y abre WhatsApp con el mensaje para adjuntarlo.
 */
export async function sharePdf(blob: Blob, fileName: string, phone: string | null, message: string): Promise<'shared' | 'fallback'> {
  const file = new File([blob], fileName, { type: 'application/pdf' });
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobile && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: message, title: fileName });
      return 'shared';
    } catch (err) {
      if ((err as Error).name === 'AbortError') return 'shared';
    }
  }
  downloadBlob(blob, fileName);
  const href = waLink(phone, `${message}\n\n(Le adjunto el archivo ${fileName})`) ?? `https://wa.me/?text=${encodeURIComponent(message)}`;
  window.open(href, '_blank', 'noopener');
  return 'fallback';
}
