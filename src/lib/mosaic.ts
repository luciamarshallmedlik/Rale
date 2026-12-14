export type Span = { width: number; height: number };
export type Place = { column: number; row: number };

/**
 * Lays tiles of different sizes on a grid, as the prototype's Home does: each tile goes in the first space it fits,
 * reading left to right and top to bottom, so small tiles fill the gaps beside big ones.
 */
export function packMosaic(spans: Span[], columns: number): Place[] {
  const taken: boolean[][] = [];
  const isFree = (column: number, row: number) => !taken[row]?.[column];

  return spans.map(({ width: wanted, height }) => {
    const width = Math.min(wanted, columns);
    for (let row = 0; ; row++) {
      for (let column = 0; column + width <= columns; column++) {
        let fits = true;
        for (let r = row; r < row + height && fits; r++) {
          for (let c = column; c < column + width && fits; c++) {
            fits = isFree(c, r);
          }
        }
        if (fits) {
          for (let r = row; r < row + height; r++) {
            taken[r] ??= [];
            for (let c = column; c < column + width; c++) {
              taken[r][c] = true;
            }
          }
          return { column, row };
        }
      }
    }
  });
}
