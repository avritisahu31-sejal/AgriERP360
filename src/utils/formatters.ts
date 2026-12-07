import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

const inrCompactFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 2,
});

export function formatInr(value: number | undefined | null): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '₹0.00';
  return inrFormatter.format(value);
}

export function formatInrCompact(value: number | undefined | null): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '₹0';
  return inrCompactFormatter.format(value);
}

export function formatNumber(value: number | undefined | null): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '0';
  return numberFormatter.format(value);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase();
  return `${prefix}-${ts}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function daysUntil(dateStr: string): number {
  if (!dateStr) return 999;
  const target = new Date(dateStr).getTime();
  if (Number.isNaN(target)) return 999;
  return Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
}

export function exportRowsToCsv(filename: string, headers: string[], rows: (string | number | boolean)[][]): void {
  const escapeCell = (val: string | number | boolean) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportRowsToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number | boolean)[][]
): void {
  const data = [headers, ...rows];
  const worksheet = XLSX.utils.aoa_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

export function exportRowsToPdf(
  filename: string,
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number | boolean)[][]
): void {
  const cleanPdfText = (val: string | number | boolean) => String(val ?? '').replace(/₹/g, 'Rs.');
  const doc = new jsPDF({ orientation: headers.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  doc.setFontSize(15);
  doc.setTextColor(29, 45, 62);
  doc.text(`AgroSphere Industries Pvt. Ltd. — ${cleanPdfText(title)}`, 40, 42);
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`${cleanPdfText(subtitle)} · Generated ${new Date().toLocaleString('en-IN')}`, 40, 58);

  autoTable(doc, {
    startY: 74,
    head: [headers.map((h) => cleanPdfText(h))],
    body: rows.map((r) => r.map((cell) => cleanPdfText(cell))),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [10, 110, 209], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [245, 246, 247] },
  });

  doc.save(`${filename}.pdf`);
}

export function exportJsonBackup(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
