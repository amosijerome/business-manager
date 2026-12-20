/**
 * Converts an array of objects to CSV format and triggers a file download.
 * @param data    Array of plain objects; keys become headers.
 * @param filename  Desired filename without extension (`.csv` is appended automatically).
 */
export function exportToCSV(data: Record<string, unknown>[], filename: string): void {
  if (data.length === 0) return;

  const headers = Object.keys(data[0]);
  const escape = (value: unknown): string => {
    const raw = value === null || value === undefined ? '' : String(value);
    const str = raw !== '' && ['=', '+', '-', '@', '\t', '\r'].includes(raw[0])
      ? `'${raw}`
      : raw;
    // Wrap in quotes if the value contains a comma, quote, or newline
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = [
    headers.join(','),
    ...data.map((row) => headers.map((h) => escape(row[h])).join(',')),
  ];

  const blob = new Blob([rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}.csv`;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
