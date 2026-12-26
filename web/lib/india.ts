type Point = [longitude: number, latitude: number];

// India's official outline, with all of Jammu & Kashmir and Ladakh, drawn by hand to about 30 km.
// Clockwise from Kutch. Good enough for dots 55 km apart, not for a detailed map.
const OUTLINE: Point[] = [
  [68.2, 23.7], [68.8, 24.3], [70, 24.2], [71, 24.5], [70.6, 25.3], [70.1, 25.8], [70.1, 26.5], [69.5, 26.8], [69.6, 27.2], [70.4, 27.9],
  [71.9, 27.9], [72.9, 28.9], [73.4, 29.9], [73.9, 30.3], [74.6, 31], [74.5, 31.8], [75.3, 32.3], [74.6, 32.6], [73.7, 33], [73.5, 33.9],
  [73.4, 34.5], [73.8, 35], [73.1, 35.7], [72.5, 36.2], [72.7, 36.8], [73.8, 36.9], [74.9, 37.05], [75.8, 36.7], [76.8, 36.1], [77.8, 35.6],
  [78.9, 35.9], [80.2, 35.5], [80.2, 34.9], [79.5, 34.4], [78.9, 33.4], [79.4, 32.8], [79.2, 32.4], [78.5, 32.4], [78.7, 31.5], [79.5, 31],
  [81, 30.2], [80.4, 29.6], [80.1, 28.9], [81.2, 28.4], [82.1, 27.9], [83.3, 27.35], [84.1, 27.45], [84.7, 27], [85.8, 26.6], [87, 26.4],
  [88.1, 26.4], [88.1, 27], [88.1, 27.9], [88.8, 28.1], [88.85, 27.2], [89.1, 26.8], [89.8, 26.7], [91, 26.8], [92.1, 26.9], [92.05, 27.3], [91.65, 27.5],
  [91.6, 27.8], [92.5, 28], [93.3, 28.7], [94.3, 29.2], [95.4, 29.1], [96.2, 29.4], [96.6, 28.8], [97.35, 28.2], [97, 27.6], [96.9, 27.2],
  [96, 27.1], [95.2, 26.6], [95.1, 26], [94.6, 25.2], [94.6, 24.7], [94.2, 23.9], [93.4, 24], [93.3, 23], [93.1, 22.2], [92.6, 22],
  [92.4, 22.9], [92.3, 23.7], [91.95, 23.7], [91.6, 23], [91.2, 23.6], [91.35, 24.1], [92, 24.35], [92.3, 24.9], [91.8, 25.1], [90.4, 25.1],
  [89.85, 25.3], [89.8, 26], [89.1, 26.35], [88.5, 26.4], [88.1, 25.8], [88.9, 25.2], [88.2, 24.9], [88.1, 24.5], [88.7, 24.2], [88.6, 23.6],
  [88.95, 23], [89.05, 22.1], [88.9, 21.65], [88, 21.7], [87.3, 21.5], [86.9, 21.2], [87, 20.7], [86.4, 20], [85.2, 19.5], [84.1, 18.3],
  [82.4, 16.9], [82.3, 16.6], [81.3, 16.3], [80.8, 15.8], [80.1, 15.2], [80.1, 14.3], [80.35, 13.4], [80.2, 12.5], [79.8, 11.8], [79.85, 10.3],
  [79.1, 9.9], [79, 9.3], [78.2, 8.9], [78.1, 8.4], [77.55, 8.05], [76.9, 8.4], [76.3, 9.5], [75.9, 10.6], [75.4, 11.6], [74.8, 12.8],
  [74.4, 14], [73.8, 15.3], [73.4, 16.4], [73, 17.8], [72.8, 19], [72.7, 20.2], [72.7, 21.2], [72.6, 22.2], [72.2, 21.9], [72.1, 21.2],
  [71, 20.75], [70.2, 21], [69.2, 22.1], [69.1, 22.4], [70.3, 22.9], [69.3, 22.8], [68.5, 23.2],
];
const ISLANDS: Point[] = [
  [92.9, 13.3], [92.8, 12.7], [92.7, 12.1], [92.7, 11.6], [92.5, 10.7], [92.8, 9.2], [93.6, 8.1], [93.8, 7], // Andaman and Nicobar
  [72.6, 11.1], [72.6, 10.6], [73.6, 10.1], [73, 8.3], // Lakshadweep
];

export const MAP = { width: 580, height: 620 };

/** Where a place is on the map. */
export function onMap(longitude: number, latitude: number) {
  return { x: (longitude - 67.2) * 18.5 + 5, y: (37.6 - latitude) * 20 };
}

export function isInIndia(longitude: number, latitude: number) {
  let inside = false;
  OUTLINE.forEach(([x1, y1], i) => {
    const [x2, y2] = OUTLINE[(i + 1) % OUTLINE.length];
    if (y1 > latitude !== y2 > latitude && longitude < x1 + ((latitude - y1) / (y2 - y1)) * (x2 - x1)) inside = !inside;
  });
  return inside;
}

/** The country as dots, in one SVG path of zero-length lines with round ends. */
export const DOTS = (() => {
  const dots = [...ISLANDS];
  for (let row = 0; row * 0.44 < 30; row++) {
    for (let longitude = 68 + (row % 2) * 0.265; longitude < 98; longitude += 0.53) {
      const latitude = 7.8 + row * 0.44;
      if (isInIndia(longitude, latitude)) dots.push([longitude, latitude]);
    }
  }
  return dots.map((dot) => onMap(...dot)).map(({ x, y }) => `M${x.toFixed(1)} ${y.toFixed(1)}h0`).join("");
})();

/** Places people can say they are from, in every state and union territory. */
export const HOMETOWNS: Record<string, Record<string, Point>> = {
  "Andaman and Nicobar": { "Port Blair": [92.73, 11.67] },
  "Andhra Pradesh": { Tirupati: [79.42, 13.63], Vijayawada: [80.65, 16.51], Visakhapatnam: [83.22, 17.69] },
  "Arunachal Pradesh": { Itanagar: [93.61, 27.08] },
  Assam: { Guwahati: [91.74, 26.14], Jorhat: [94.2, 26.75], Silchar: [92.78, 24.83] },
  Bihar: { Gaya: [85, 24.8], Muzaffarpur: [85.39, 26.12], Patna: [85.14, 25.59] },
  Chandigarh: { Chandigarh: [76.78, 30.73] },
  Chhattisgarh: { Bilaspur: [82.14, 22.08], Raipur: [81.63, 21.25] },
  "Dadra, Nagar Haveli, Daman and Diu": { Daman: [72.83, 20.4] },
  Delhi: { Delhi: [77.21, 28.61] },
  Goa: { Panaji: [73.83, 15.49] },
  Gujarat: { Ahmedabad: [72.57, 23.02], Bhuj: [69.67, 23.24], Rajkot: [70.8, 22.3], Surat: [72.83, 21.17], Vadodara: [73.18, 22.31] },
  Haryana: { Gurugram: [77.03, 28.46], Hisar: [75.72, 29.15] },
  "Himachal Pradesh": { Dharamshala: [76.32, 32.22], Shimla: [77.17, 31.1] },
  "Jammu and Kashmir": { Jammu: [74.86, 32.73], Srinagar: [74.8, 34.08] },
  Jharkhand: { Jamshedpur: [86.2, 22.8], Ranchi: [85.33, 23.34] },
  Karnataka: { Belagavi: [74.5, 15.85], Bengaluru: [77.59, 12.97], Hubballi: [75.12, 15.36], Mangaluru: [74.86, 12.91], Mysuru: [76.64, 12.3] },
  Kerala: { Kochi: [76.27, 9.93], Kozhikode: [75.78, 11.26], Thiruvananthapuram: [76.94, 8.52] },
  Ladakh: { Kargil: [76.13, 34.56], Leh: [77.58, 34.15] },
  Lakshadweep: { Kavaratti: [72.64, 10.57] },
  "Madhya Pradesh": { Bhopal: [77.41, 23.26], Gwalior: [78.18, 26.22], Indore: [75.86, 22.72], Jabalpur: [79.95, 23.18] },
  Maharashtra: {
    "Chhatrapati Sambhajinagar": [75.34, 19.88], Kolhapur: [74.24, 16.7], Mumbai: [72.88, 19.08],
    Nagpur: [79.09, 21.15], Nashik: [73.79, 20], Pune: [73.86, 18.52], Solapur: [75.91, 17.66],
  },
  Manipur: { Imphal: [93.94, 24.82] },
  Meghalaya: { Shillong: [91.89, 25.57] },
  Mizoram: { Aizawl: [92.72, 23.73] },
  Nagaland: { Kohima: [94.11, 25.67] },
  Odisha: { Bhubaneswar: [85.82, 20.3], Sambalpur: [83.97, 21.47] },
  Puducherry: { Puducherry: [79.83, 11.94] },
  Punjab: { Amritsar: [74.87, 31.63], Ludhiana: [75.86, 30.9] },
  Rajasthan: { Bikaner: [73.31, 28.02], Jaipur: [75.79, 26.91], Jodhpur: [73.02, 26.24], Udaipur: [73.71, 24.58] },
  Sikkim: { Gangtok: [88.61, 27.33] },
  "Tamil Nadu": { Chennai: [80.27, 13.08], Coimbatore: [76.96, 11.02], Madurai: [78.12, 9.93], Tiruchirappalli: [78.7, 10.79] },
  Telangana: { Hyderabad: [78.49, 17.39], Warangal: [79.59, 17.97] },
  Tripura: { Agartala: [91.28, 23.83] },
  "Uttar Pradesh": { Agra: [78.01, 27.18], Kanpur: [80.33, 26.45], Lucknow: [80.95, 26.85], Prayagraj: [81.85, 25.44], Varanasi: [82.97, 25.32] },
  Uttarakhand: { Dehradun: [78.03, 30.32], Haldwani: [79.51, 29.22] },
  "West Bengal": { Darjeeling: [88.26, 27.04], Kolkata: [88.36, 22.57], Siliguri: [88.43, 26.73] },
};

const PLACES: Record<string, Point> = Object.assign({}, ...Object.values(HOMETOWNS));

export function hometownAt(town: string | null | undefined) {
  return town && Object.hasOwn(PLACES, town) ? PLACES[town] : undefined;
}

export function hometownOnMap(town: string | null | undefined) {
  const at = hometownAt(town);
  return at && onMap(...at);
}
