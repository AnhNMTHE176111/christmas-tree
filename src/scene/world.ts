import type { PerfTier } from '@/types';
import type { SceneHandles } from './app-scene';
import { createGround, type GroundHandle } from './ground';
import { createLights, type LightsHandle } from './lights';
import { createPostFx, type PostFxHandle } from './postfx';
import { createSnow, type SnowHandle } from './snow';
import { createStar, type StarHandle } from './star';
import { createTree, type TreeHandle } from './tree';

export interface World {
  tree: TreeHandle;
  lights: LightsHandle;
  star: StarHandle;
  snow: SnowHandle;
  ground: GroundHandle;
  postfx: PostFxHandle;
}

export interface WorldOptions {
  reducedMotion: boolean;
  /** Force a perf tier (e.g. `?tier=high` for screenshots on software GL). */
  forcedTier?: PerfTier;
}

/** Builds every static scene element (plan 04) and hooks their updates into the frame loop. */
export function buildWorld(app: SceneHandles, opts: WorldOptions): World {
  const ground = createGround(app.scene, app.shared, app.renderer.getPixelRatio());
  const tree = createTree(app.shared);
  const lights = createLights(app.shared);
  const star = createStar(app.shared);
  const snow = createSnow(app.shared);

  app.root.add(ground.object, tree.object, lights.object, star.object, snow.object);
  app.scene.add(snow.nearLayer);

  const postfx = createPostFx(app);
  snow.setTier(postfx.getPerfTier(), opts.reducedMotion);
  postfx.onTierChange((t) => snow.setTier(t, opts.reducedMotion));
  if (opts.forcedTier) {
    postfx.setTier(opts.forcedTier);
    postfx.lockTier();
  }

  app.tick((dt, time) => {
    tree.update(time);
    lights.update(time);
    star.update(dt, time);
    snow.update(time);
    ground.update(time);
  });

  return { tree, lights, star, snow, ground, postfx };
}
