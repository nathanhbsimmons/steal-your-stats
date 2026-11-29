export interface Frame {
  cx: number
  cz: number
  distance: number
  azimuth?: number
}

export const CAMERA_FOV = 35
export const CAMERA_TILT = 0.85 // radians from straight down
const PADDING = 1.25
const MIN_DISTANCE = 12

/** Camera distance that fits the points' bounding box in view for a given aspect ratio. */
export function frameFor(points: Array<[number, number]>, aspect: number, fovDeg = CAMERA_FOV): Frame | null {
  if (!points.length) return null
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
  for (const [x, z] of points) {
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }
  const halfV = Math.tan(((fovDeg / 2) * Math.PI) / 180)
  // Tilt foreshortens depth; treat z extent as shrunk by cos(tilt).
  const needV = ((maxZ - minZ) * Math.cos(CAMERA_TILT)) / 2 / halfV
  const needH = (maxX - minX) / 2 / (halfV * aspect)
  return {
    cx: (minX + maxX) / 2,
    cz: (minZ + maxZ) / 2,
    distance: Math.max(MIN_DISTANCE, Math.max(needV, needH) * PADDING),
  }
}

/** Camera sits "south" of the target, rotated by azimuth so local north reads as up. */
export function cameraPose(f: Frame): [number, number, number, number, number, number] {
  const a = f.azimuth ?? 0
  const ground = f.distance * Math.sin(CAMERA_TILT)
  return [f.cx - ground * Math.sin(a), f.distance * Math.cos(CAMERA_TILT), f.cz + ground * Math.cos(a), f.cx, 0, f.cz]
}

export function meanAngle(angles: number[]): number {
  if (!angles.length) return 0
  const s = angles.reduce((n, a) => n + Math.sin(a), 0)
  const c = angles.reduce((n, a) => n + Math.cos(a), 0)
  return Math.atan2(s, c)
}
