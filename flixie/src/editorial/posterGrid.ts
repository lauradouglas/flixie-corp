/** Fill the fewest rows that fit, sharing spare spaces between those rows. */
export function posterGrid(count: number, capacity: number) {
  if (count === 0) return { columns: 0, positions: [] };
  const rows = Math.ceil(count / capacity);
  const columns = Math.ceil(count / rows);
  const shorterRow = Math.floor(count / rows);
  const longerRows = count % rows;
  const positions: { row: number; column: number }[] = [];
  for (let row = 0; row < rows; row++) {
    const length = shorterRow + (row < longerRows ? 1 : 0);
    for (let index = 0; index < length; index++) {
      // Two tracks per poster also centre rows that have one fewer title.
      positions.push({ row: row + 1, column: columns - length + index * 2 + 1 });
    }
  }
  return { columns, positions };
}
