import { clamp } from './utils';

export interface Point {
  x: number;
  y: number;
}

export interface ShotResult {
  ghost: Point;
  contact: Point;
  aimDir: Point;
  objectDir: Point;
  cutAngle: number;
  cueDistance: number;
  objectDistance: number;
  power: number;
  feasible: boolean;
}

/**
 * Calcula el "punto fantasma" (ghost ball) para embocar la bola objeto en la boca
 * elegida y devuelve el ángulo de corte y una potencia sugerida.
 */
export function computeShot(
  cue: Point,
  object: Point,
  pocket: Point,
  ballRadius = 14,
): ShotResult | null {
  const dx = pocket.x - object.x;
  const dy = pocket.y - object.y;
  const objectDistance = Math.hypot(dx, dy);
  if (objectDistance < 2) return null;

  const objectDir: Point = { x: dx / objectDistance, y: dy / objectDistance };

  const ghost: Point = {
    x: object.x - objectDir.x * ballRadius * 2,
    y: object.y - objectDir.y * ballRadius * 2,
  };

  const ax = ghost.x - cue.x;
  const ay = ghost.y - cue.y;
  const cueDistance = Math.hypot(ax, ay);
  if (cueDistance < 2) return null;

  const aimDir: Point = { x: ax / cueDistance, y: ay / cueDistance };

  const dot = clamp(aimDir.x * objectDir.x + aimDir.y * objectDir.y, -1, 1);
  const cutAngle = (Math.acos(dot) * 180) / Math.PI;

  const contact: Point = {
    x: object.x + objectDir.x * ballRadius,
    y: object.y + objectDir.y * ballRadius,
  };

  const base = ballRadius > 0 ? ballRadius : 14;
  const normCue = cueDistance / (base * 30);
  const normObj = objectDistance / (base * 30);
  const power = clamp(
    Math.round(32 + normCue * 28 + normObj * 22 + cutAngle * 0.35),
    22,
    100,
  );

  return {
    ghost,
    contact,
    aimDir,
    objectDir,
    cutAngle,
    cueDistance,
    objectDistance,
    power,
    feasible: cutAngle < 85,
  };
}
