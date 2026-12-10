'use client';

/**
 * Vista previa de la receta sobre la hoja membretada, con las mismas medidas que el PDF (receta-hoja.ts).
 * La hoja se dibuja a tamaño real (210 × 297 mm a 96 ppp) y se escala al ancho disponible.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { HOJA, bodyLines, type HojaReceta } from './receta-hoja';

const PX = 96 / 25.4; // px por mm
const PT = 96 / 72; // px por punto tipográfico
const SHEET_W = HOJA.width * PX;
const SHEET_H = HOJA.height * PX;
const FONT = 'Helvetica, Arial, sans-serif';
const rgb = (c: readonly number[]) => `rgb(${c.join(',')})`;
/** Con interlineado 1, la línea base queda a ~0,85 del tamaño de letra desde arriba */
const topFor = (baselineMm: number, sizePt: number) => baselineMm * PX - 0.85 * sizePt * PT;
/** Línea base dentro de una línea de alto `lineMm` con letra de `sizePt` (Arial: ascenso 0,905, alto 1,117) */
const baselineIn = (lineMm: number, sizePt: number) => (lineMm * PX - 1.117 * sizePt * PT) / 2 + 0.905 * sizePt * PT;

function Label({ children, color = HOJA.color.teal }: { children: ReactNode; color?: readonly number[] }) {
  return (
    <span style={{ fontSize: HOJA.size.label * PT, fontWeight: 700, letterSpacing: 0.15 * PX, color: rgb(color), textTransform: 'uppercase', flexShrink: 0 }}>
      {children}
    </span>
  );
}

function Row({ x, baseline, size, width, children, align = 'left' }: { x: number; baseline: number; size: number; width: number; children: ReactNode; align?: 'left' | 'right' }) {
  const style: CSSProperties = {
    position: 'absolute',
    top: topFor(baseline, size),
    width: width * PX,
    display: 'flex',
    alignItems: 'baseline',
    gap: 2.5 * PX,
    lineHeight: 1,
    whiteSpace: 'nowrap',
    justifyContent: align === 'right' ? 'flex-end' : 'flex-start',
    ...(align === 'right' ? { right: (HOJA.width - x) * PX } : { left: x * PX }),
  };
  return <div style={style}>{children}</div>;
}

function Value({ size, bold, children }: { size: number; bold?: boolean; children: ReactNode }) {
  return (
    <span style={{ fontSize: size * PT, fontWeight: bold ? 700 : 400, color: rgb(HOJA.color.ink), overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
      {children}
    </span>
  );
}

export function HojaPreview({ hoja, scale = 1, pages = 1 }: { hoja: HojaReceta; scale?: number; pages?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const update = () => setZoom(el.clientWidth / SHEET_W);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { left, right, size, lineHeight, gap, color } = HOJA;
  const lines = bodyLines(hoja.body);
  const firstKind = lines.find((l) => l.kind !== 'blank')?.kind ?? 'title';
  const firstSize = (firstKind === 'title' ? size.title : size.line) * scale;
  const firstLine = (firstKind === 'title' ? lineHeight.title : lineHeight.line) * scale;
  const bodyStart = hoja.showRp ? HOJA.bodyY : HOJA.rpY - 2;
  const columnTop = bodyStart * PX - baselineIn(firstLine, firstSize);
  const columnBottom = (HOJA.bottom + 2) * PX;
  let seenText = false;

  return (
    <div ref={box} className="relative w-full overflow-hidden rounded-md bg-white shadow-lg ring-1 ring-slate-900/10" style={{ aspectRatio: `${HOJA.width} / ${HOJA.height}` }}>
      <div
        className="absolute left-0 top-0 origin-top-left select-none"
        style={{ width: SHEET_W, height: SHEET_H, transform: `scale(${zoom})`, fontFamily: FONT, visibility: zoom ? 'visible' : 'hidden' }}
        aria-label="Vista previa de la receta"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/api/admin/membrete" alt="" draggable={false} className="absolute inset-0 h-full w-full" />

        {/* Fecha y número de receta */}
        <Row x={left} baseline={HOJA.headerY} size={size.header} width={110}>
          <span style={{ fontSize: size.header * PT, color: rgb(color.soft) }}>{hoja.date}</span>
        </Row>
        {hoja.folio && (
          <Row x={right} baseline={HOJA.headerY} size={size.patient} width={60} align="right">
            <Label color={color.purple}>Receta</Label>
            <Value size={size.patient} bold>
              {hoja.folio}
            </Value>
          </Row>
        )}

        {/* Paciente · C.I. · Edad */}
        <Row x={left} baseline={HOJA.patientY} size={size.patient} width={124 - left}>
          <Label>Paciente</Label>
          <Value size={size.patient} bold>
            {hoja.patient}
          </Value>
        </Row>
        <Row x={128} baseline={HOJA.patientY} size={size.header} width={160 - 128}>
          <Label>C.I.</Label>
          <Value size={size.header}>{hoja.cedula}</Value>
        </Row>
        <Row x={163} baseline={HOJA.patientY} size={size.header} width={right - 163}>
          <Label>Edad</Label>
          <Value size={size.header}>{hoja.age}</Value>
        </Row>
        <Row x={left} baseline={HOJA.diagnosisY} size={size.header} width={right - left}>
          <Label>Diagnóstico</Label>
          <Value size={size.header}>{hoja.diagnosis}</Value>
        </Row>
        <div style={{ position: 'absolute', left: left * PX, width: (right - left) * PX, top: HOJA.ruleY * PX, height: 0.3 * PX, background: rgb(color.rule) }} />

        {hoja.showRp && (
          <div
            style={{
              position: 'absolute',
              left: left * PX,
              top: topFor(HOJA.rpY, size.rp),
              fontFamily: '"Times New Roman", Times, serif',
              fontStyle: 'italic',
              fontWeight: 700,
              fontSize: size.rp * PT,
              lineHeight: 1,
              color: rgb(color.purple),
            }}
          >
            Rp.
          </div>
        )}

        {/* Medicamentos, indicaciones y próximo control */}
        <div style={{ position: 'absolute', left: left * PX, width: (right - left) * PX, top: columnTop, maxHeight: columnBottom - columnTop, overflow: 'hidden', overflowWrap: 'anywhere' }}>
          {lines.map((line, i) => {
            if (line.kind === 'blank') return <div key={i} style={{ height: gap.blank * scale * PX }} />;
            const title = line.kind === 'title';
            const style: CSSProperties = {
              margin: 0,
              marginTop: title && seenText ? gap.title * scale * PX : 0,
              paddingLeft: line.kind === 'detail' ? HOJA.indent * PX : 0,
              fontSize: (title ? size.title : size.line) * scale * PT,
              lineHeight: `${(title ? lineHeight.title : lineHeight.line) * scale * PX}px`,
              fontWeight: title ? 700 : 400,
              color: rgb(line.kind === 'detail' ? color.soft : color.ink),
            };
            seenText = true;
            return (
              <p key={i} style={style}>
                {line.text}
              </p>
            );
          })}

          {hoja.instructions.trim() && (
            <div style={{ marginTop: gap.beforeInstructions * scale * PX }}>
              <div style={{ lineHeight: `${gap.afterLabel * scale * PX}px` }}>
                <Label>Indicaciones</Label>
              </div>
              <p style={{ margin: 0, whiteSpace: 'pre-line', fontSize: size.instructions * scale * PT, lineHeight: `${lineHeight.instructions * scale * PX}px`, color: rgb(color.ink) }}>
                {hoja.instructions.trim()}
              </p>
            </div>
          )}

          {hoja.nextVisit.trim() && (
            <div style={{ marginTop: gap.beforeNext * scale * PX, display: 'flex', alignItems: 'baseline', gap: 2.5 * PX, lineHeight: 1.4 }}>
              <Label>Próximo control</Label>
              <span style={{ fontSize: size.instructions * scale * PT, color: rgb(color.ink) }}>{hoja.nextVisit.trim()}</span>
            </div>
          )}
        </div>

        {pages > 1 && (
          <div
            style={{ position: 'absolute', left: left * PX, width: (right - left) * PX, top: (HOJA.bottom + 2.5) * PX, borderTop: `${0.4 * PX}px dashed rgb(220,38,38)` }}
            className="text-center"
          >
            <span style={{ fontSize: 8 * PT, color: 'rgb(220,38,38)', background: 'white', padding: `0 ${2 * PX}px` }}>Continúa en una segunda hoja</span>
          </div>
        )}

        {/* Firma */}
        <div
          style={{
            position: 'absolute',
            left: HOJA.signature.x1 * PX,
            width: (HOJA.signature.x2 - HOJA.signature.x1) * PX,
            top: HOJA.signature.y * PX,
            borderTop: `${0.25 * PX}px solid ${rgb(color.muted)}`,
            textAlign: 'center',
            fontSize: 8 * PT,
            // línea base 4 mm debajo de la raya, como en el PDF
            lineHeight: `${2 * (4 * PX - 0.905 * 8 * PT) + 1.117 * 8 * PT}px`,
            color: rgb(color.muted),
          }}
        >
          Firma y sello
        </div>
      </div>
    </div>
  );
}
