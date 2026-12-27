/** Tiles side by side that become one collision body, and the faces of it that can be touched. */
export interface TileRun {
  /** First column, and the number of tiles. */
  x: number;
  count: number;
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

/**
 * The bodies for one row of ground: as few as possible, and only with faces that lie open. A face
 * between two tiles would stop the hero inside a wall that he presses against: its underside when
 * he jumps, its top when he falls, and from that one he could even jump again.
 */
export function groundRuns(
  width: number,
  y: number,
  solid: (x: number, y: number) => boolean,
): TileRun[] {
  const runs: TileRun[] = [];
  let run: TileRun | null = null;
  for (let x = 0; x < width; x++) {
    if (!solid(x, y)) {
      run = null;
      continue;
    }
    const up = !solid(x, y - 1);
    const down = !solid(x, y + 1);
    if (run && run.up === up && run.down === down) {
      run.count += 1;
    } else {
      if (run) run.right = false; // the ground goes on
      run = { x, count: 1, up, down, left: !run, right: true };
      runs.push(run);
    }
  }
  return runs;
}
