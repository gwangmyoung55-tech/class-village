export type At = { x: number; z: number };
export type Area = { minX: number; maxX: number; minZ: number; maxZ: number };

export const within = ({ x, z }: At, a: Area) => x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ;
