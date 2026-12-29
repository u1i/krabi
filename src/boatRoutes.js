// Closed water routes for traditional Thai rowboats (open channels between karsts).
// Coordinates are [x, z] in metres.
export const BOAT_ROUTES = [
  {
    // Foreground crossing in front of the postcard camera
    speed: 3.1,
    startU: 0.04,
    points: [
      [-15, -80],
      [70, -68],
      [170, -95],
      [205, -185],
      [120, -235],
      [65, -165],
      [15, -125],
    ],
  },
  {
    // Left channel between the beach peninsula and Poda islet
    speed: 2.7,
    startU: 0.12,
    points: [
      [-160, -385],
      [-90, -340],
      [-30, -365],
      [-40, -445],
      [-135, -435],
      [-155, -425],
    ],
  },
  {
    // Central channel past the sailboat toward the bay
    speed: 2.9,
    startU: 0.0,
    points: [
      [45, -300],
      [135, -310],
      [175, -395],
      [95, -470],
      [-10, -450],
      [-5, -365],
    ],
  },
  {
    // Wide eastern loop crossing the sun glitter path
    speed: 3.4,
    startU: 0.28,
    points: [
      [255, -380],
      [350, -430],
      [365, -590],
      [275, -660],
      [225, -560],
      [230, -450],
    ],
  },
  {
    // Mid-bay crossing silhouetted in front of the Phra Nang monolith
    speed: 2.8,
    startU: 0.03,
    points: [
      [-45, -495],
      [35, -500],
      [48, -575],
      [-15, -585],
      [-62, -545],
    ],
  },
  {
    // Far-left open bay loop seaward of the rock islet
    speed: 3.0,
    startU: 0.55,
    points: [
      [-110, -470],
      [-55, -505],
      [-75, -580],
      [-145, -565],
      [-175, -515],
    ],
  },
];
