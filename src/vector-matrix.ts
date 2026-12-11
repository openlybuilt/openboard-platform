export type VectorMatrixRow = string[];

export function parseVectorMatrixRow(value: string, expectedColumns?: number): VectorMatrixRow | null {
  const cells = value.split(',').map(cell => cell.trim());
  if (!value.trim() || cells.some(cell => !cell)) return null;
  if (expectedColumns !== undefined && cells.length !== expectedColumns) return null;
  return cells;
}

export function formatVectorMatrix(rows: readonly VectorMatrixRow[]): string {
  if (rows.length === 1) return `[ ${rows[0].join(', ')} ]`;
  return rows.map((row, index) => {
    const first = index === 0;
    const last = index === rows.length - 1;
    const left = first ? '⎡' : last ? '⎣' : '⎢';
    const right = first ? '⎤' : last ? '⎦' : '⎥';
    return `${left} ${row.join(', ')} ${right}`;
  }).join('\n');
}
