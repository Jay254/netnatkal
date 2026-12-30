import { chartXml, type Chart } from './chart';
import { zip } from './zip';

/*
 * Writes Excel workbooks: styled cells, formulas, filterable tables, links, colours by value, pictures and live charts.
 * Only what our reports need. Every formula carries its result, because phones and Excel's Protected View don't calculate.
 */
export type Calc = { f: string; v: number | string };
export type Value = string | number | Calc | null;
export type Style = {
  bold?: boolean; italic?: boolean; underline?: boolean; size?: number; color?: string; fill?: string; format?: string;
  align?: 'left' | 'center' | 'right'; middle?: boolean; wrap?: boolean; indent?: number;
  /** Lines around the cell, each a style and a colour. */
  top?: [string, string]; bottom?: [string, string]; box?: [string, string];
};
export type Look = Pick<Style, 'color' | 'fill' | 'bold'>;
type Rule = { ref: string } & ({ equal: string; look: Look } | { above: number; look: Look } | { scale: string[] });
type Table = { name: string; ref: string; heads: string[] };
type Cell = { value: Value; style: number };

const xml = (s: string) => s
  // Characters XML doesn't allow at all would make Excel refuse the file.
   
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '')
  .slice(0, 32_000).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const escapeXml = xml;
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';

/** 1 = A. */
export function colName(c: number): string {
  let name = '';
  for (; c > 0; c = Math.floor((c - 1) / 26)) name = String.fromCharCode(65 + ((c - 1) % 26)) + name;
  return name;
}
export const at = (r: number, c: number) => `${colName(c)}${r}`;
const quoted = (sheet: string) => `'${sheet.replace(/'/g, "''")}'`;
const resultOf = (v: Value) => (v !== null && typeof v === 'object' ? v.v : v);

/** Numbers things in the order they first appear: strings, fonts, fills and so on. */
class Numbered {
  readonly list: string[] = [];
  private seen = new Map<string, number>();
  of(item: string) {
    let n = this.seen.get(item);
    if (n === undefined) { n = this.list.push(item) - 1; this.seen.set(item, n); }
    return n;
  }
}

class Styles {
  private fonts = new Numbered();
  private fills = new Numbered();
  private borders = new Numbered();
  private formats = new Numbered();
  private xfs = new Numbered();
  private known = new Map<Style, number>();
  readonly looks = new Numbered();

  constructor() {
    this.fills.of('<fill><patternFill patternType="none"/></fill>');
    this.fills.of('<fill><patternFill patternType="gray125"/></fill>');
    this.of({});
  }

  of(s: Style): number {
    const before = this.known.get(s);
    if (before !== undefined) return before;
    const font = this.fonts.of(`<font>${s.bold ? '<b/>' : ''}${s.italic ? '<i/>' : ''}${s.underline ? '<u/>' : ''}<sz val="${s.size ?? 10}"/><color rgb="FF${s.color ?? '15211B'}"/><name val="Arial"/><family val="2"/></font>`);
    const fill = s.fill ? this.fills.of(`<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const line = (side: string, l?: [string, string]) => (l ? `<${side} style="${l[0]}"><color rgb="FF${l[1]}"/></${side}>` : `<${side}/>`);
    const border = this.borders.of(`<border>${line('left', s.box)}${line('right', s.box)}${line('top', s.top ?? s.box)}${line('bottom', s.bottom ?? s.box)}<diagonal/></border>`);
    const format = s.format ? 164 + this.formats.of(s.format) : 0;
    const alignment = `<alignment vertical="${s.middle === false ? 'top' : 'center'}"${s.align ? ` horizontal="${s.align}"` : ''}${s.wrap ? ' wrapText="1"' : ''}${s.indent ? ` indent="${s.indent}"` : ''}/>`;
    const n = this.xfs.of(`<xf numFmtId="${format}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${alignment}</xf>`);
    this.known.set(s, n);
    return n;
  }

  look = (l: Look) => this.looks.of(`<dxf><font>${l.bold ? '<b/>' : ''}${l.color ? `<color rgb="FF${l.color}"/>` : ''}</font>${l.fill ? `<fill><patternFill patternType="solid"><fgColor rgb="FF${l.fill}"/><bgColor rgb="FF${l.fill}"/></patternFill></fill>` : ''}</dxf>`);

  xml(stripe: number) {
    const all = (tag: string, n: Numbered) => `<${tag} count="${n.list.length}">${n.list.join('')}</${tag}>`;
    return `${HEAD}<styleSheet xmlns="${MAIN}"><numFmts count="${this.formats.list.length}">${this.formats.list.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xml(f)}"/>`).join('')}</numFmts>${all('fonts', this.fonts)}${all('fills', this.fills)}${all('borders', this.borders)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${all('cellXfs', this.xfs)}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>${all('dxfs', this.looks)}<tableStyles count="1" defaultTableStyle="Rows"><tableStyle name="Rows" pivot="0" count="1"><tableStyleElement type="secondRowStripe" dxfId="${stripe}"/></tableStyle></tableStyles></styleSheet>`;
  }
}

export class Sheet {
  widths: number[] = [];
  charts: Chart[] = [];
  /** Rows and columns that stay in view, and are repeated on every printed page. */
  freeze: { row: number; col: number } | null = null;
  /** Pages side by side when printed. With `scale` the page is printed at that size instead, and `breaks` are kept. */
  pagesWide = 1;
  scale: number | null = null;
  breaks: number[] = [];
  table: Table | null = null;
  rules: Rule[] = [];
  picture: { data: Buffer; col: number; row: number; size: number } | null = null;
  /** Cells that take a number of zero or more and nothing else. */
  amounts: { ref: string; title: string; text: string }[] = [];
  private rows = new Map<number, { height?: number; cells: Map<number, Cell> }>();
  private merges: string[] = [];
  private links: string[] = [];

  constructor(private book: Workbook, readonly name: string, readonly tab: string) {}

  private row(r: number) {
    let row = this.rows.get(r);
    if (!row) this.rows.set(r, (row = { cells: new Map() }));
    return row;
  }
  set(r: number, c: number, value: Value, style: Style = {}) {
    this.row(r).cells.set(c, { value, style: this.book.styles.of(style) });
  }
  height(r: number, points: number) { this.row(r).height = points; }
  merge(r: number, c1: number, c2: number) { if (c2 > c1) this.merges.push(`${at(r, c1)}:${at(r, c2)}`); }
  link(r: number, c: number, sheet: string) { this.links.push(`<hyperlink ref="${at(r, c)}" location="${xml(`${quoted(sheet)}!A1`)}" display="${xml(sheet)}"/>`); }

  /** What a cell shows: the text, the number, or a formula's result. */
  shown(r: number, c: number): string | number { return resultOf(this.rows.get(r)?.cells.get(c)?.value ?? null) ?? 0; }
  /** A cell for use in a formula: `here` on this sheet, `far` from any other. */
  here(r: number, c: number): Calc { return { f: at(r, c), v: this.shown(r, c) }; }
  far(r: number, c: number): Calc { return { f: `${quoted(this.name)}!$${colName(c)}$${r}`, v: this.shown(r, c) }; }
  /** Several cells of a column, as a formula elsewhere names them. */
  range(c: number, r1: number, r2: number) { return `${quoted(this.name)}!$${colName(c)}$${r1}:$${colName(c)}$${r2}`; }

  xml(id: { drawing: boolean; table: boolean; first: boolean }) {
    const strings = this.book.strings;
    const rows = [...this.rows].sort((a, b) => a[0] - b[0]);
    const cellXml = (r: number, c: number, { value, style }: Cell) => {
      const start = `<c r="${at(r, c)}" s="${style}"`;
      if (value === null || value === '') return `${start}/>`;
      if (typeof value === 'number') return `${start}><v>${value}</v></c>`;
      if (typeof value === 'string') return `${start} t="s"><v>${strings.of(value)}</v></c>`;
      return `${start}${typeof value.v === 'string' ? ' t="str"' : ''}><f>${xml(value.f)}</f><v>${typeof value.v === 'string' ? xml(value.v) : value.v}</v></c>`;
    };
    const data = rows.map(([r, { height, cells }]) => `<row r="${r}" ht="${height ?? 16.5}" customHeight="1">${[...cells].sort((a, b) => a[0] - b[0]).map(([c, cell]) => cellXml(r, c, cell)).join('')}</row>`).join('');
    const rules = this.rules.map((rule, i) => {
      const start = `<conditionalFormatting sqref="${rule.ref}"><cfRule priority="${i + 1}"`;
      const end = '</cfRule></conditionalFormatting>';
      if ('scale' in rule) {
        const points = rule.scale.length === 2 ? ['min', 'max'] : ['min', 'percentile" val="50', 'max'];
        return `${start} type="colorScale"><colorScale>${points.map((p) => `<cfvo type="${p}"/>`).join('')}${rule.scale.map((c) => `<color rgb="FF${c}"/>`).join('')}</colorScale>${end}`;
      }
      const [operator, formula] = 'equal' in rule ? ['equal', `"${rule.equal}"`] : ['greaterThan', String(rule.above)];
      return `${start} type="cellIs" dxfId="${this.book.styles.look(rule.look)}" operator="${operator}"><formula>${xml(formula)}</formula>${end}`;
    }).join('');
    const { freeze } = this;
    const pane = freeze ? `<pane${freeze.col ? ` xSplit="${freeze.col}"` : ''} ySplit="${freeze.row}" topLeftCell="${at(freeze.row + 1, freeze.col + 1)}" activePane="${freeze.col ? 'bottomRight' : 'bottomLeft'}" state="frozen"/><selection pane="${freeze.col ? 'bottomRight' : 'bottomLeft'}" activeCell="${at(freeze.row + 1, freeze.col + 1)}" sqref="${at(freeze.row + 1, freeze.col + 1)}"/>` : '<selection activeCell="A1" sqref="A1"/>';
    const footer = `&L&8${this.book.owner.replace(/&/g, '&&')}&C&8&A&R&8Page &P of &N`;
    return `${HEAD}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetPr><tabColor rgb="FF${this.tab}"/><pageSetUpPr${this.scale ? '' : ' fitToPage="1"'}/></sheetPr><sheetViews><sheetView showGridLines="0"${id.first ? ' tabSelected="1"' : ''} workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="16.5" customHeight="1"/><cols>${this.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${data}</sheetData>${this.merges.length ? `<mergeCells count="${this.merges.length}">${this.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}${rules}${this.amounts.length ? `<dataValidations count="${this.amounts.length}">${this.amounts.map((a) => `<dataValidation type="decimal" operator="greaterThanOrEqual" allowBlank="1" showInputMessage="1" showErrorMessage="1" promptTitle="${xml(a.title)}" prompt="${xml(a.text)}" sqref="${a.ref}"><formula1>0</formula1></dataValidation>`).join('')}</dataValidations>` : ''}${this.links.length ? `<hyperlinks>${this.links.join('')}</hyperlinks>` : ''}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.7" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" ${this.scale ? `scale="${this.scale}"` : `fitToWidth="${this.pagesWide}" fitToHeight="0"`}/><headerFooter><oddFooter>${xml(footer)}</oddFooter></headerFooter>${this.breaks.length ? `<rowBreaks count="${this.breaks.length}" manualBreakCount="${this.breaks.length}">${this.breaks.map((b) => `<brk id="${b}" max="16383" man="1"/>`).join('')}</rowBreaks>` : ''}${id.drawing ? '<drawing r:id="rId1"/>' : ''}${id.table ? '<tableParts count="1"><tablePart r:id="rId2"/></tableParts>' : ''}</worksheet>`;
  }
}

export class Workbook {
  readonly sheets: Sheet[] = [];
  readonly styles = new Styles();
  readonly strings = new Numbered();

  /** `owner` is in the footer of every page. `stripe` colours every other row of the tables. */
  constructor(readonly owner: string, private title: string, private stripe: string) {}

  add(name: string, tab: string) {
    const sheet = new Sheet(this, name, tab);
    this.sheets.push(sheet);
    return sheet;
  }

  async file(made: Date): Promise<Buffer> {
    const files: [string, Buffer | string][] = [];
    const types: string[] = [];
    const put = (path: string, type: string, content: string) => { files.push([path, content]); types.push(`<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-${type}+xml"/>`); };
    const rels = (list: [id: string, type: string, target: string][]) => `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.includes('/') ? type : `${REL}/${type}`}" Target="${target}"/>`).join('')}</Relationships>`;
    const stripe = this.styles.look({ fill: this.stripe });

    let charts = 0;
    this.sheets.forEach((s, i) => {
      const n = i + 1;
      const drawing = s.charts.length > 0 || s.picture !== null;
      put(`xl/worksheets/sheet${n}.xml`, 'officedocument.spreadsheetml.worksheet', s.xml({ drawing, table: s.table !== null, first: i === 0 }));
      if (drawing || s.table) files.push([`xl/worksheets/_rels/sheet${n}.xml.rels`, rels([...(drawing ? [['rId1', 'drawing', `../drawings/drawing${n}.xml`] as [string, string, string]] : []), ...(s.table ? [['rId2', 'table', `../tables/table${n}.xml`] as [string, string, string]] : [])])]);
      if (s.table) {
        const { name, ref, heads } = s.table;
        put(`xl/tables/table${n}.xml`, 'officedocument.spreadsheetml.table', `${HEAD}<table xmlns="${MAIN}" id="${n}" name="${name}" displayName="${name}" ref="${ref}" totalsRowShown="0"><autoFilter ref="${ref}"/><tableColumns count="${heads.length}">${heads.map((h, c) => `<tableColumn id="${c + 1}" name="${xml(h)}"/>`).join('')}</tableColumns><tableStyleInfo name="Rows" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>`);
      }
      if (!drawing) return;
      const anchors: string[] = [];
      const links: [string, string, string][] = [];
      // A few points inside the cell, so a frame's edge never prints on the page before.
      const point = (tag: string, col: number, row: number, right = 0) => `<xdr:${tag}><xdr:col>${col - 1}</xdr:col><xdr:colOff>${right}</xdr:colOff><xdr:row>${row - 1}</xdr:row><xdr:rowOff>${tag === 'from' ? 38_100 : 0}</xdr:rowOff></xdr:${tag}>`;
      s.charts.forEach((chart, k) => {
        charts += 1;
        links.push([`rId${k + 1}`, 'chart', `../charts/chart${charts}.xml`]);
        put(`xl/charts/chart${charts}.xml`, 'officedocument.drawingml.chart', chartXml(chart));
        const [c1, r1, c2, r2] = chart.place;
        anchors.push(`<xdr:twoCellAnchor editAs="oneCell">${point('from', c1, r1)}${point('to', c2, r2)}<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${k + 2}" name="Chart ${k + 1}" descr="${xml(chart.title)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId${k + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`);
      });
      if (s.picture) {
        const { data, col, row, size } = s.picture;
        files.push([`xl/media/image${n}.png`, data]);
        links.push(['rId99', 'image', `../media/image${n}.png`]);
        anchors.push(`<xdr:oneCellAnchor>${point('from', col, row, 190_500)}<xdr:ext cx="${size * 9525}" cy="${size * 9525}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="99" name="Logo" descr="Logo"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId99"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${size * 9525}" cy="${size * 9525}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`);
      }
      put(`xl/drawings/drawing${n}.xml`, 'officedocument.drawing', `${HEAD}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}">${anchors.join('')}</xdr:wsDr>`);
      files.push([`xl/drawings/_rels/drawing${n}.xml.rels`, rels(links)]);
    });

    const names = this.sheets.flatMap((s, i) => (s.freeze ? [`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${xml(`${s.freeze.col ? `${quoted(s.name)}!$A:$${colName(s.freeze.col)},` : ''}${quoted(s.name)}!$${s.freeze.row}:$${s.freeze.row}`)}</definedName>`] : []));
    put('xl/workbook.xml', 'officedocument.spreadsheetml.sheet.main', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000" tabRatio="850"/></bookViews><sheets>${this.sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${names.length ? `<definedNames>${names.join('')}</definedNames>` : ''}<calcPr calcId="191029"/></workbook>`);
    files.push(['xl/_rels/workbook.xml.rels', rels([...this.sheets.map((_, i): [string, string, string] => [`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`]), ['rId900', 'styles', 'styles.xml'], ['rId901', 'sharedStrings', 'sharedStrings.xml']])]);
    put('xl/styles.xml', 'officedocument.spreadsheetml.styles', this.styles.xml(stripe));
    put('xl/sharedStrings.xml', 'officedocument.spreadsheetml.sharedStrings', `${HEAD}<sst xmlns="${MAIN}" uniqueCount="${this.strings.list.length}">${this.strings.list.map((s) => `<si><t xml:space="preserve">${xml(s)}</t></si>`).join('')}</sst>`);
    files.push(['docProps/core.xml', `${HEAD}<cp:coreProperties xmlns:cp="${PACKAGE}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(this.title)}</dc:title><dc:creator>${xml(this.owner)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${made.toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`]);
    files.push(['_rels/.rels', rels([['rId1', 'officeDocument', 'xl/workbook.xml'], ['rId2', `${PACKAGE}/relationships/metadata/core-properties`, 'docProps/core.xml']])]);
    files.unshift(['[Content_Types].xml', `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${types.join('')}</Types>`]);
    return zip(files);
  }
}
