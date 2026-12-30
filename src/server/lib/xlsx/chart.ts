import { escapeXml, type Sheet } from './xlsx';

/* Real Excel charts: they follow the cells, so they change when a figure is corrected. */
type Cells = { sheet: Sheet; col: number; from: number; to: number; format?: string };
type Series = { name: string; values: Cells; color: string };
export type Chart = {
  kind: 'donut' | 'columns' | 'bars';
  title: string;
  labels: Cells;
  series: Series[];
  /** Donuts only: a colour for each slice. */
  colors?: string[];
  /** How the scale is written. */
  format?: string;
  /** First column and row, then the column and row where it ends (not included). */
  place: [number, number, number, number];
};

const INK = '3D4A44';
const isLight = (color: string) => [0, 2, 4].reduce((n, i) => n + parseInt(color.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][i / 2], 0) > 140;
const fill = (color: string) => `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`;
const text = (size: number, color: string, bold = false) => `<a:defRPr sz="${size * 100}" b="${bold ? 1 : 0}">${fill(color)}<a:latin typeface="Arial"/></a:defRPr>`;
const textBox = (size: number, color: string) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr>${text(size, color)}</a:pPr><a:endParaRPr lang="en-GB"/></a:p></c:txPr>`;

function cells(tag: 'cat' | 'val', { sheet, col, from, to, format }: Cells) {
  const shown = Array.from({ length: to - from + 1 }, (_, i) => sheet.shown(from + i, col));
  const numbers = shown.every((v) => typeof v === 'number');
  const kind = numbers ? 'num' : 'str';
  return `<c:${tag}><c:${kind}Ref><c:f>${escapeXml(sheet.range(col, from, to))}</c:f><c:${kind}Cache>${numbers ? `<c:formatCode>${escapeXml(format ?? 'General')}</c:formatCode>` : ''}<c:ptCount val="${shown.length}"/>${shown.map((v, i) => `<c:pt idx="${i}"><c:v>${escapeXml(String(v))}</c:v></c:pt>`).join('')}</c:${kind}Cache></c:${kind}Ref></c:${tag}>`;
}

export function chartXml({ kind, title, labels, series, colors = [], format = '#,##0' }: Chart): string {
  const name = (s: Series) => `<c:tx><c:v>${escapeXml(s.name)}</c:v></c:tx>`;
  let plot: string;
  if (kind === 'donut') {
    const [s] = series;
    const slices = Array.from({ length: s.values.to - s.values.from + 1 }, (_, i) => `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/><c:spPr>${fill(colors[i % colors.length])}<a:ln w="25400">${fill('FFFFFF')}</a:ln></c:spPr></c:dPt>`).join('');
    // Slices too thin for their label have it in the table beside the chart only. Dark letters on light colours.
    const letters = (color: string) => `<c:numFmt formatCode="[&lt;0.05]&quot;&quot;;0%" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr>${text(9, color, true)}</a:pPr><a:endParaRPr lang="en-GB"/></a:p></c:txPr><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/>`;
    const labelled = `<c:dLbls>${Array.from({ length: s.values.to - s.values.from + 1 }, (_, i) => i).filter((i) => isLight(colors[i % colors.length])).map((i) => `<c:dLbl><c:idx val="${i}"/>${letters(INK)}</c:dLbl>`).join('')}${letters('FFFFFF')}<c:showLeaderLines val="0"/></c:dLbls>`;
    plot = `<c:doughnutChart><c:varyColors val="1"/><c:ser><c:idx val="0"/><c:order val="0"/>${name(s)}${slices}${labelled}${cells('cat', labels)}${cells('val', s.values)}</c:ser><c:firstSliceAng val="0"/><c:holeSize val="58"/></c:doughnutChart>`;
  } else {
    const flat = kind === 'bars';
    const list = series.map((s, i) => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>${name(s)}<c:spPr>${fill(s.color)}</c:spPr><c:invertIfNegative val="0"/>${cells('cat', labels)}${cells('val', s.values)}</c:ser>`).join('');
    const line = `<c:spPr><a:ln w="9525">${fill('D3DAD6')}</a:ln></c:spPr>`;
    plot = `<c:barChart><c:barDir val="${flat ? 'bar' : 'col'}"/><c:grouping val="clustered"/><c:varyColors val="0"/>${list}<c:gapWidth val="50"/><c:axId val="1"/><c:axId val="2"/></c:barChart>`
      + `<c:catAx><c:axId val="1"/><c:scaling><c:orientation val="${flat ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${flat ? 'l' : 'b'}"/><c:numFmt formatCode="${escapeXml(labels.format ?? 'General')}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>${line}${textBox(9, INK)}<c:crossAx val="2"/><c:crosses val="autoZero"/><c:auto val="0"/><c:noMultiLvlLbl val="1"/></c:catAx>`
      + `<c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${flat ? 't' : 'l'}"/><c:majorGridlines><c:spPr><a:ln w="6350">${fill('E3E8E5')}</a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="${escapeXml(format)}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${textBox(9, '6B7670')}<c:crossAx val="1"/><c:crosses val="${flat ? 'max' : 'autoZero'}"/></c:valAx>`;
  }
  const legend = kind === 'donut' || series.length > 1 ? `<c:legend><c:legendPos val="${kind === 'donut' ? 'r' : 't'}"/><c:overlay val="0"/>${textBox(10, INK)}</c:legend>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr>${text(11, '15211B', true)}</a:pPr><a:r><a:rPr lang="en-GB" sz="1100" b="1">${fill('15211B')}<a:latin typeface="Arial"/></a:rPr><a:t>${escapeXml(title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}</c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr>${fill('FFFFFF')}<a:ln w="9525">${fill('E3E8E5')}</a:ln></c:spPr></c:chartSpace>`;
}
