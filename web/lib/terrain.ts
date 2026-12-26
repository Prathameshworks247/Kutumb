import { isInIndia } from "./india";

type Range = { height: number; width: number; line: [longitude: number, latitude: number][] };

// India's main ranges, roughly: height in km, width in degrees.
// shortcut: drawn from memory for looks, not survey data. Use an elevation dataset if heights ever matter.
const RANGES: Range[] = [
  { height: 5.4, width: 1.3, line: [[73.6, 35.8], [75.8, 35.9], [77.8, 34.8], [79.4, 35]] }, // Karakoram and Ladakh
  { height: 5, width: 0.85, line: [[74.5, 34], [76.6, 33], [78.2, 31.9], [79.8, 30.6], [80.7, 30.1]] }, // Himalaya
  { height: 5.4, width: 0.5, line: [[88.1, 27.7], [88.7, 27.8]] }, // Sikkim
  { height: 4.2, width: 0.75, line: [[91.9, 27.7], [93.5, 28.4], [95.3, 28.9], [96.8, 28.3]] }, // Arunachal
  { height: 1.9, width: 0.6, line: [[95.6, 26.8], [94.4, 25.6], [93.9, 24.4], [92.9, 22.9]] }, // Naga and Mizo hills
  { height: 1.5, width: 0.35, line: [[90.4, 25.4], [92.2, 25.5]] }, // Meghalaya
  { height: 1.5, width: 0.42, line: [[73.7, 20.6], [73.7, 18], [74.2, 16], [74.9, 14], [75.6, 12.4], [76.6, 11.3], [77, 10], [77.3, 8.9]] }, // Western Ghats
  { height: 2.3, width: 0.4, line: [[76.6, 11.4], [77.2, 10.2]] }, // Nilgiris and Anaimalai
  { height: 1.1, width: 0.55, line: [[78.9, 13.8], [79.4, 15.8], [82, 17.9], [83.6, 19.3], [85, 20.9]] }, // Eastern Ghats
  { height: 1, width: 0.38, line: [[72.8, 24.6], [74.2, 25.8], [75.8, 27.4]] }, // Aravalli
  { height: 0.9, width: 0.5, line: [[74.4, 21.6], [77.6, 22.3], [81, 22.6]] }, // Satpura
  { height: 0.8, width: 0.9, line: [[84.2, 23.4], [85.8, 23]] }, // Chota Nagpur
  { height: 0.75, width: 2.2, line: [[75.5, 17.5], [77, 13.5]] }, // Deccan
];

/** Roughly how high the land is, in km. */
export function elevation(longitude: number, latitude: number) {
  let height = 0;
  for (const range of RANGES) {
    let nearest = Infinity;
    range.line.slice(1).forEach(([x2, y2], i) => {
      const [x1, y1] = range.line[i];
      const [dx, dy] = [x2 - x1, y2 - y1];
      const along = Math.min(1, Math.max(0, ((longitude - x1) * dx + (latitude - y1) * dy) / (dx * dx + dy * dy)));
      nearest = Math.min(nearest, Math.hypot(longitude - x1 - dx * along, latitude - y1 - dy * along));
    });
    height = Math.max(height, range.height * Math.exp(-((nearest / range.width) ** 2)));
  }
  // Ridges and valleys, only where there are mountains.
  const rough = Math.sin(longitude * 9.1 + latitude * 4.3) * Math.sin(latitude * 11.7 - longitude * 3.1);
  return height * (1 + 0.2 * rough);
}

/** Scene units: x east, y up, z south, with the middle of India at the origin. One unit is a degree of latitude. */
export function toScene(longitude: number, latitude: number): [x: number, y: number, z: number] {
  return [(longitude - 82.3) * 0.925, elevation(longitude, latitude) * 0.22, 22.4 - latitude];
}

/** The land as a grid of points with their slopes, for lighting. */
export function terrainDots(spacing: number) {
  const positions: number[] = [];
  const normals: number[] = [];
  for (let row = 0; row * spacing * 0.87 < 30; row++) {
    const latitude = 7.8 + row * spacing * 0.87;
    for (let longitude = 68 + ((row % 2) * spacing) / 2; longitude < 98; longitude += spacing) {
      if (!isInIndia(longitude, latitude)) continue;
      positions.push(...toScene(longitude, latitude));
      const slope = (dx: number, dy: number) => (elevation(longitude + dx, latitude + dy) - elevation(longitude - dx, latitude - dy)) * 1.1;
      const [east, north] = [slope(0.15, 0), slope(0, 0.15)];
      const length = Math.hypot(east, 1, north);
      normals.push(-east / length, 1 / length, north / length);
    }
  }
  return { positions, normals };
}
