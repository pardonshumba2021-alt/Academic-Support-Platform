/**
 * Zero-dependency browser OOXML (.xlsx) multi-sheet workbook generator.
 * Produces a valid ZIP-stored OpenXML spreadsheet package compatible with
 * Microsoft Excel, Google Sheets, LibreOffice Calc, and Apple Numbers
 * without legacy HTML-in-.xls security warnings.
 */

export type XlsxSheet = {
  name: string;
  headers: string[];
  rows: (string | number | boolean | null | undefined)[][];
  subtitle?: string;
  title?: string;
  totalsRow?: (string | number | null | undefined)[];
  numericColumns?: number[];
};

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function xmlEscape(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    // Strip invalid XML 1.0 control chars
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
}

function safeSpreadsheetText(raw: string): string {
  // Neutralize CSV/Excel formula injection (OWASP)
  if (/^[=+\-@\t\r]/.test(raw)) return `'${raw}`;
  return raw;
}

function colRef(zeroIdx: number): string {
  let n = zeroIdx + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function cleanSheetName(name: string, fallbackIndex: number): string {
  const cleaned = name
    .replace(/[\\/*?:\[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 31);
  return cleaned || `Sheet${fallbackIndex + 1}`;
}

function buildWorksheetXml(sheet: XlsxSheet): string {
  const colCount = Math.max(sheet.headers.length, 1);
  const widths = new Array<number>(colCount).fill(12);
  sheet.headers.forEach((h, i) => {
    widths[i] = Math.max(widths[i], Math.min(46, String(h).length + 4));
  });
  for (const r of sheet.rows.slice(0, 250)) {
    r.forEach((v, i) => {
      if (i >= colCount) return;
      widths[i] = Math.max(widths[i], Math.min(46, String(v ?? "").length + 3));
    });
  }

  const numericSet = new Set(sheet.numericColumns || []);
  const rowXml: string[] = [];
  const merges: string[] = [];
  let rNum = 1;

  if (sheet.title) {
    const lastCol = colRef(colCount - 1);
    rowXml.push(
      `<row r="${rNum}" ht="24" customHeight="1"><c r="A${rNum}" t="inlineStr" s="1"><is><t>${xmlEscape(safeSpreadsheetText(sheet.title))}</t></is></c></row>`,
    );
    if (colCount > 1) merges.push(`<mergeCell ref="A${rNum}:${lastCol}${rNum}"/>`);
    rNum++;
  }
  if (sheet.subtitle) {
    const lastCol = colRef(colCount - 1);
    rowXml.push(
      `<row r="${rNum}" ht="18" customHeight="1"><c r="A${rNum}" t="inlineStr" s="2"><is><t>${xmlEscape(safeSpreadsheetText(sheet.subtitle))}</t></is></c></row>`,
    );
    if (colCount > 1) merges.push(`<mergeCell ref="A${rNum}:${lastCol}${rNum}"/>`);
    rNum++;
  }
  if (sheet.title || sheet.subtitle) {
    rNum++; // Blank separator row
  }

  // Header row (style 3: dark navy fill, white bold text)
  const headerCells = sheet.headers
    .map(
      (h, c) =>
        `<c r="${colRef(c)}${rNum}" t="inlineStr" s="3"><is><t>${xmlEscape(safeSpreadsheetText(String(h)))}</t></is></c>`,
    )
    .join("");
  rowXml.push(`<row r="${rNum}" ht="22" customHeight="1">${headerCells}</row>`);
  const headerRowNum = rNum;
  rNum++;

  // Data rows
  for (const row of sheet.rows) {
    const cells: string[] = [];
    for (let c = 0; c < colCount; c++) {
      const val = row[c];
      const ref = `${colRef(c)}${rNum}`;
      if (typeof val === "number" && Number.isFinite(val)) {
        const st = numericSet.has(c) || !Number.isInteger(val) ? 5 : 4;
        cells.push(`<c r="${ref}" s="${st}"><v>${val}</v></c>`);
      } else if (typeof val === "boolean") {
        cells.push(`<c r="${ref}" t="inlineStr" s="4"><is><t>${val ? "Yes" : "No"}</t></is></c>`);
      } else if (val !== null && val !== undefined && String(val) !== "") {
        cells.push(
          `<c r="${ref}" t="inlineStr" s="4"><is><t>${xmlEscape(safeSpreadsheetText(String(val)))}</t></is></c>`,
        );
      } else {
        cells.push(`<c r="${ref}" s="4"/>`);
      }
    }
    rowXml.push(`<row r="${rNum}">${cells.join("")}</row>`);
    rNum++;
  }

  // Optional totals row (style 6 text / style 7 numeric)
  if (sheet.totalsRow && sheet.totalsRow.length > 0) {
    const cells: string[] = [];
    for (let c = 0; c < colCount; c++) {
      const val = sheet.totalsRow[c];
      const ref = `${colRef(c)}${rNum}`;
      if (typeof val === "number" && Number.isFinite(val)) {
        cells.push(`<c r="${ref}" s="7"><v>${val}</v></c>`);
      } else if (val !== null && val !== undefined && String(val) !== "") {
        cells.push(
          `<c r="${ref}" t="inlineStr" s="6"><is><t>${xmlEscape(safeSpreadsheetText(String(val)))}</t></is></c>`,
        );
      } else {
        cells.push(`<c r="${ref}" s="6"/>`);
      }
    }
    rowXml.push(`<row r="${rNum}" ht="21" customHeight="1">${cells.join("")}</row>`);
  }

  const colsXml = widths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join("");
  const lastCol = colRef(colCount - 1);
  const autoFilter =
    sheet.rows.length > 0
      ? `<autoFilter ref="A${headerRowNum}:${lastCol}${headerRowNum + sheet.rows.length}"/>`
      : "";
  const mergeXml = merges.length
    ? `<mergeCells count="${merges.length}">${merges.join("")}</mergeCells>`
    : "";

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="${headerRowNum}" topLeftCell="A${headerRowNum + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <cols>${colsXml}</cols>
  <sheetData>${rowXml.join("")}</sheetData>
  ${autoFilter}
  ${mergeXml}
  <pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="#,##0.00;(#,##0.00);&quot;-&quot;"/>
  </numFmts>
  <fonts count="4">
    <font><sz val="10"/><color rgb="FF18222F"/><name val="Calibri"/></font>
    <font><b/><sz val="14"/><color rgb="FF0E2A3A"/><name val="Calibri"/></font>
    <font><i/><sz val="9"/><color rgb="FF4B5563"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0E2A3A"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE8F0F4"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD1D5DB"/></left>
      <right style="thin"><color rgb="FFD1D5DB"/></right>
      <top style="thin"><color rgb="FFD1D5DB"/></top>
      <bottom style="thin"><color rgb="FFD1D5DB"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FF94A3B8"/></left>
      <right style="thin"><color rgb="FF94A3B8"/></right>
      <top style="medium"><color rgb="FF0E2A3A"/></top>
      <bottom style="double"><color rgb="FF0E2A3A"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="8">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
}

function buildZip(entries: { name: string; data: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const e of entries) {
    const nameBytes = enc.encode(e.name);
    const crc = crc32(e.data);
    const size = e.data.length;

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression: STORE
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0x5421, true); // Mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    localParts.push(local, e.data);
    centralParts.push(central);
    offset += local.length + size;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const out = new Uint8Array(offset + centralSize + 22);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(eocd, pos);
  return out;
}

export function buildXlsxBytes(sheets: XlsxSheet[]): Uint8Array {
  const enc = new TextEncoder();
  const safeSheets = sheets.length ? sheets : [{ name: "Sheet1", headers: ["Empty"], rows: [] }];

  // Deduplicate sheet names (Excel requires unique tab titles <= 31 chars)
  const used = new Set<string>();
  const names = safeSheets.map((s, i) => {
    const base = cleanSheetName(s.name, i);
    let candidate = base;
    let n = 2;
    while (used.has(candidate.toLowerCase())) {
      candidate = `${base.slice(0, 27)} (${n++})`;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });

  const overrides = safeSheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("");

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${overrides}
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const sheetTags = names
    .map((nm, i) => `<sheet name="${xmlEscape(nm)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join("");
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheetTags}</sheets>
</workbook>`;

  const wbRelsList = safeSheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join("");
  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${wbRelsList}
  <Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const entries: { name: string; data: Uint8Array }[] = [
    { name: "[Content_Types].xml", data: enc.encode(contentTypes) },
    { name: "_rels/.rels", data: enc.encode(rootRels) },
    { name: "xl/workbook.xml", data: enc.encode(workbook) },
    { name: "xl/_rels/workbook.xml.rels", data: enc.encode(wbRels) },
    { name: "xl/styles.xml", data: enc.encode(buildStylesXml()) },
    ...safeSheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: enc.encode(buildWorksheetXml(s)),
    })),
  ];

  return buildZip(entries);
}

export function downloadXlsx(filenameBase: string, sheets: XlsxSheet[]) {
  const bytes = buildXlsxBytes(sheets);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const clean = filenameBase
    .replace(/\.xlsx$/i, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "export";
  a.href = url;
  a.download = `${clean}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
