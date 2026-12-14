import { packMosaic } from "@/lib/mosaic";

test("tiles fill the first space they fit, so small tiles tuck in beside big ones", () => {
  // A long video (2 by 2), then three photos (1 by 1), on 3 columns: two photos stack beside the video.
  const places = packMosaic(
    [
      { width: 2, height: 2 },
      { width: 1, height: 1 },
      { width: 1, height: 1 },
      { width: 1, height: 1 },
    ],
    3,
  );

  expect(places).toEqual([
    { column: 0, row: 0 },
    { column: 2, row: 0 },
    { column: 2, row: 1 },
    { column: 0, row: 2 },
  ]);
});

test("a tile wider than the grid is narrowed to fit", () => {
  expect(packMosaic([{ width: 4, height: 1 }], 3)).toEqual([{ column: 0, row: 0 }]);
});

test("no two tiles overlap", () => {
  const spans = Array.from({ length: 40 }, (_, index) => ({ width: (index % 3) + 1, height: (index % 2) + 1 }));
  const places = packMosaic(spans, 3);
  const taken = new Set<string>();
  places.forEach((place, index) => {
    const width = Math.min(spans[index].width, 3);
    for (let row = place.row; row < place.row + spans[index].height; row++) {
      for (let column = place.column; column < place.column + width; column++) {
        const cell = `${column},${row}`;
        expect(taken.has(cell)).toBe(false);
        taken.add(cell);
      }
    }
  });
});
