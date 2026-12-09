import { roomCapacity, roomSize, venueRoomScene } from '@prism/floorplan-scene';


const octagon = (across, side) => {
  const cut = (across - side) / 2;
  return [[cut, 0], [cut + side, 0], [across, cut], [across, cut + side], [cut + side, across], [cut, across], [0, cut + side], [0, cut]];
};

export const SHOWCASE_VENUE_ROOMS = [
  {
    key: 'mall_hall_l',
    name: 'Mall event hall · L-shape',
    venue: 'Mall event hall, third floor',
    description: 'L-shaped hall off the mall corridor: a glass storefront with glass double doors, a back-of-house service door and three fire exits.',
    venueRules: 'Load in through the service corridor after mall hours. Keep the storefront glass clear of signage taller than 1.2 m.',
    room: {
      outline: [[0, 0], [28, 0], [28, 14], [18, 14], [18, 22], [0, 22]],
      wallHeightM: 4.5,
      openings: [
        { kind: 'glass', wall: 0, at: 0.22, width: 10, name: 'Storefront glass' },
        { kind: 'door', style: 'glass-double', wall: 0, at: 0.52, width: 2.4 },
        { kind: 'glass', wall: 0, at: 0.8, width: 8, name: 'Storefront glass' },
        { kind: 'door', style: 'service', wall: 1, at: 0.5, width: 1.2 },
        { kind: 'door', style: 'fire-exit', wall: 3, at: 0.5, width: 1.8 },
        { kind: 'door', style: 'fire-exit', wall: 4, at: 0.3, width: 1.8 },
        { kind: 'door', style: 'fire-exit', wall: 5, at: 0.6, width: 1.8 },
      ],
      pillars: [[9.5, 8], [18.5, 8], [9.5, 15]],
    },
  },
  {
    key: 'hotel_ballroom',
    name: 'Hotel grand ballroom',
    venue: 'Hotel grand ballroom',
    description: 'Column-free ballroom: three glass double doors from the pre-function foyer with glass between them, two kitchen doors and two fire exits.',
    venueRules: 'Rigging points only on the ceiling grid. The hotel kitchen serves through the two back doors.',
    room: {
      outline: [[0, 0], [40, 0], [40, 24], [0, 24]],
      wallHeightM: 6,
      openings: [
        { kind: 'glass', wall: 0, at: 0.125, width: 6, name: 'Foyer glass' },
        { kind: 'door', style: 'glass-double', wall: 0, at: 0.25, width: 2.4 },
        { kind: 'glass', wall: 0, at: 0.375, width: 6, name: 'Foyer glass' },
        { kind: 'door', style: 'glass-double', wall: 0, at: 0.5, width: 2.4 },
        { kind: 'glass', wall: 0, at: 0.625, width: 6, name: 'Foyer glass' },
        { kind: 'door', style: 'glass-double', wall: 0, at: 0.75, width: 2.4 },
        { kind: 'glass', wall: 0, at: 0.875, width: 6, name: 'Foyer glass' },
        { kind: 'door', style: 'fire-exit', wall: 1, at: 0.5, width: 1.8 },
        { kind: 'door', style: 'double', wall: 2, at: 0.2, width: 1.8, name: 'Kitchen door' },
        { kind: 'door', style: 'double', wall: 2, at: 0.8, width: 1.8, name: 'Kitchen door' },
        { kind: 'door', style: 'fire-exit', wall: 3, at: 0.5, width: 1.8 },
      ],
    },
  },
  {
    key: 'glass_corner_room',
    name: 'Function room · glass corner',
    venue: 'Hotel function room, ninth floor',
    description: 'Room with a cut corner: floor-to-ceiling glass on the angled wall and the side wall, double doors from the corridor, a service door and a fire exit.',
    venueRules: 'Blackout blinds on the glass walls are available on request. Daytime events face west sun after 3 PM.',
    room: {
      outline: [[0, 0], [18, 0], [18, 9], [13, 14], [0, 14]],
      wallHeightM: 3.6,
      openings: [
        { kind: 'door', style: 'double', wall: 0, at: 0.2, width: 1.8, name: 'Corridor doors' },
        { kind: 'glass', wall: 1, at: 0.5, width: 7.5, heightM: 3, name: 'Window wall' },
        { kind: 'glass', wall: 2, at: 0.5, width: 6, heightM: 3, name: 'Corner glass' },
        { kind: 'door', style: 'fire-exit', wall: 3, at: 0.3, width: 1.8 },
        { kind: 'door', style: 'service', wall: 4, at: 0.5, width: 1.2 },
      ],
    },
  },
  {
    key: 'rooftop_pavilion',
    name: 'Rooftop glass pavilion',
    venue: 'Rooftop events pavilion',
    description: 'Octagonal pavilion glazed on six sides, with a glass sliding entrance from the roof deck, a service door and a fire exit.',
    venueRules: 'No open flames. Amplified music ends at 10 PM; the roof deck closes 30 minutes later.',
    room: {
      outline: octagon(16, 6.6),
      wallHeightM: 4,
      openings: [
        { kind: 'door', style: 'glass-sliding', wall: 0, at: 0.5, width: 3, name: 'Roof deck entrance' },
        { kind: 'glass', wall: 1, at: 0.5, width: 5.6 },
        { kind: 'glass', wall: 2, at: 0.5, width: 5.6 },
        { kind: 'glass', wall: 3, at: 0.5, width: 5.6 },
        { kind: 'door', style: 'service', wall: 4, at: 0.5, width: 1.2 },
        { kind: 'glass', wall: 5, at: 0.5, width: 5.6 },
        { kind: 'door', style: 'fire-exit', wall: 6, at: 0.5, width: 1.8 },
        { kind: 'glass', wall: 7, at: 0.5, width: 5.6 },
      ],
    },
  },
  {
    key: 'garden_hall_t',
    name: 'Garden hall · T-shape',
    venue: 'Garden events hall',
    description: 'T-shaped hall with a 14 m stage bay, a glass garden wall with sliding doors, glass double doors from the lobby, a backstage door and two fire exits.',
    venueRules: 'Garden doors stay closed while the air conditioning runs. The stage bay floor carries 500 kg per square metre.',
    room: {
      outline: [[8, 0], [22, 0], [22, 6], [30, 6], [30, 24], [0, 24], [0, 6], [8, 6]],
      wallHeightM: 5,
      openings: [
        { kind: 'door', style: 'service', wall: 1, at: 0.5, width: 1.2, name: 'Backstage door' },
        { kind: 'door', style: 'glass-double', wall: 3, at: 0.4, width: 2.4 },
        { kind: 'door', style: 'fire-exit', wall: 3, at: 0.85, width: 1.8 },
        { kind: 'glass', wall: 4, at: 0.2, width: 9, heightM: 3.2, name: 'Garden glass' },
        { kind: 'door', style: 'glass-sliding', wall: 4, at: 0.5, width: 4, name: 'Garden doors' },
        { kind: 'glass', wall: 4, at: 0.8, width: 9, heightM: 3.2, name: 'Garden glass' },
        { kind: 'door', style: 'fire-exit', wall: 5, at: 0.4, width: 1.8 },
      ],
      pillars: [[10, 15], [20, 15]],
    },
  },
  {
    key: 'exhibition_hall',
    name: 'Exhibition hall with pillars',
    venue: 'Convention centre exhibition hall',
    description: 'Hall with six pillars, two glass double doors from the lobby with glass between them, a 4 m loading door and four fire exits.',
    venueRules: 'Trucks unload at the loading door only. Booths keep 3 m aisles and stay 1 m clear of every pillar.',
    room: {
      outline: [[0, 0], [48, 0], [48, 32], [0, 32]],
      wallHeightM: 8,
      openings: [
        { kind: 'door', style: 'fire-exit', wall: 0, at: 0.2, width: 1.8 },
        { kind: 'door', style: 'fire-exit', wall: 0, at: 0.8, width: 1.8 },
        { kind: 'door', style: 'double', wall: 1, at: 0.5, width: 4, name: 'Loading door' },
        { kind: 'door', style: 'glass-double', wall: 2, at: 0.3, width: 2.4 },
        { kind: 'glass', wall: 2, at: 0.5, width: 12, heightM: 3.5, name: 'Lobby glass' },
        { kind: 'door', style: 'glass-double', wall: 2, at: 0.7, width: 2.4 },
        { kind: 'door', style: 'fire-exit', wall: 3, at: 0.3, width: 1.8 },
        { kind: 'door', style: 'fire-exit', wall: 3, at: 0.7, width: 1.8 },
      ],
      pillars: [[12, 11], [24, 11], [36, 11], [12, 21], [24, 21], [36, 21]],
    },
  },
];

export function venueRoomTemplate(entry) {
  const scene = venueRoomScene({ name: entry.name, ...entry.room });
  const size = roomSize(scene);
  const banquet = roomCapacity(scene).find((capacity) => capacity.style === 'rounds');
  return { scene, width: Math.round(size?.width ?? 0), height: Math.round(size?.depth ?? 0), pax: banquet?.guests ?? 0 };
}
