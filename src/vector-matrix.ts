export type VectorMatrixRow = string[];

export function parseVectorMatrixRow(value: string, expectedColumns?: number): VectorMatrixRow | null {
  const cells = value.split(',').map(cell => cell.trim());
  if (!value.trim() || cells.some(cell => !cell)) return null;
  if (expectedColumns !== undefined && cells.length !== expectedColumns) return null;
  return cells;
}

export function alignVectorMatrixRows(rows: readonly VectorMatrixRow[]): string[] {
  const columnWidths = rows[0]?.map((_, column) =>
    Math.max(...rows.map(row => row[column]?.length ?? 0)),
  ) ?? [];
  return rows.map(row => row.map((cell, column) =>
    column === row.length - 1 ? cell : cell.padEnd(columnWidths[column]),
  ).join('  '));
}

export function formatVectorMatrix(rows: readonly VectorMatrixRow[]): string {
  const alignedRows = alignVectorMatrixRows(rows);
  if (rows.length === 1) return `[ ${alignedRows[0]} ]`;
  return alignedRows.map((row, index) => {
    const first = index === 0;
    const last = index === rows.length - 1;
    const left = first ? '⎡' : last ? '⎣' : '⎢';
    const right = first ? '⎤' : last ? '⎦' : '⎥';
    return `${left} ${row} ${right}`;
  }).join('\n');
}
