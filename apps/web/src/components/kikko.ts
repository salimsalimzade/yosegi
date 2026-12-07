/** One piece of the pattern: a sliver of triangle, and which of the six woods it's cut from. */
export interface KikkoPiece {
  points: string;
  wood: 1 | 2 | 3 | 4 | 5 | 6;
}

export interface KikkoTile {
  width: number;
  height: number;
  pieces: KikkoPiece[];
}

type Point = [number, number];

const round = (n: number) => Math.round(n * 1000) / 1000;
const format = (points: Point[]) => points.map(([x, y]) => `${round(x)},${round(y)}`).join(" ");
const mod = (n: number, m: number) => ((n % m) + m) % m;

/**
 * The repeat of a kikkō (tortoiseshell) sheet, `height` tall.
 *
 * The sheet starts as a lattice of equilateral triangles. Every point of the lattice is the centre
 * of a hexagon, cut into twelve slivers that run from the point to the edges' middles and the
 * triangles' centres. The slivers alternate between a light and a dark cut, so each hexagon turns
 * like a pinwheel. Neighbouring hexagons take three woods in turn:
 *
 *   wood 1, 2   the first hexagon, light and dark
 *   wood 3, 4   the second hexagon
 *   wood 5, 6   the third hexagon
 *
 * The tile is three triangles wide and two rows tall, the smallest repeat of that colouring.
 * Pieces run past its sides; an SVG pattern clips them, and the halves meet across the seam.
 */
export function kikkoTile(height: number): KikkoTile {
  const rowHeight = height / 2;
  const side = (rowHeight * 2) / Math.sqrt(3);
  const pieces: KikkoPiece[] = [];

  // Which wood a lattice point's hexagon takes: 0, 1 or 2, never the same as a neighbour's.
  const hexagonAt = ([x, y]: Point) => {
    const row = Math.round(y / rowHeight);
    const column = Math.round(x / side - row / 2 - 1 / 2);
    return mod(column + 2 * row, 3);
  };

  for (const row of [0, 1]) {
    // Points on even lines sit half a triangle in, so each row's points meet the row above.
    const lineOffset = (line: number) => (line % 2 ? 0 : side / 2);
    const top = row * rowHeight;
    const bottom = top + rowHeight;
    const topAt = (k: number): Point => [lineOffset(row) + k * side, top];
    const bottomAt = (k: number): Point => [lineOffset(row + 1) + k * side, bottom];

    for (let k = -2; k <= 4; k++) {
      const upright = row % 2 === 0;
      const triangles: Point[][] = upright
        ? [
            [topAt(k), bottomAt(k), bottomAt(k + 1)],
            [topAt(k), topAt(k + 1), bottomAt(k + 1)],
          ]
        : [
            [topAt(k), bottomAt(k - 1), bottomAt(k)],
            [topAt(k), topAt(k + 1), bottomAt(k)],
          ];

      for (const triangle of triangles) {
        const centre: Point = [
          (triangle[0][0] + triangle[1][0] + triangle[2][0]) / 3,
          (triangle[0][1] + triangle[1][1] + triangle[2][1]) / 3,
        ];
        for (let i = 0; i < 3; i++) {
          const a = triangle[i];
          const b = triangle[(i + 1) % 3];
          const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          // Each half of the edge belongs to the hexagon around its end.
          for (const point of [a, b]) {
            const cross =
              (middle[0] - point[0]) * (centre[1] - point[1]) - (middle[1] - point[1]) * (centre[0] - point[0]);
            const dark = cross > 0 ? 1 : 0;
            pieces.push({
              points: format([point, middle, centre]),
              wood: (hexagonAt(point) * 2 + dark + 1) as KikkoPiece["wood"],
            });
          }
        }
      }
    }
  }

  return { width: round(side * 3), height, pieces };
}
