import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';

describe('ExcelJS runtime integrity (with uuid v11 override)', () => {
  it('writes and reads back a valid .xlsx workbook buffer cleanly', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Test');
    ws.addRow(['Name', 'Price']);
    ws.addRow(['Brake Pad', 450]);

    const buf = await wb.xlsx.writeBuffer();
    expect(buf.byteLength).toBeGreaterThan(100);

    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load(buf as ArrayBuffer);
    const loaded = wb2.getWorksheet('Test');
    expect(loaded?.getRow(2).getCell(1).value).toBe('Brake Pad');
    expect(loaded?.getRow(2).getCell(2).value).toBe(450);
  });
});
