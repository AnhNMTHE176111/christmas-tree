import { Vector2 } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  BLOOM,
  BLOOM_MID_STRENGTH,
  MAX_DPR,
  MID_TIER_DPR,
  PERF_LOW_FPS,
  PERF_MID_FPS,
  PERF_SAMPLE_S,
} from '@/config';
import type { PerfTier } from '@/types';
import type { SceneHandles } from './app-scene';

export interface PostFxHandle {
  getPerfTier(): PerfTier;
  setTier(tier: PerfTier): void;
  onTierChange(cb: (tier: PerfTier) => void): void;
  /** Stop adaptive tier changes (used when a tier is forced via ?tier=). */
  lockTier(): void;
}

/**
 * Bloom + adaptive perf tier (plan 04). Average fps is sampled over PERF_SAMPLE_S windows:
 * < 50 → 'mid' (weaker bloom, DPR 1.5); still < 45 → 'low' (bloom off).
 */
export function createPostFx(app: SceneHandles): PostFxHandle {
  const { renderer, scene, camera } = app;
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new Vector2(256, 256),
    BLOOM.strength,
    BLOOM.radius,
    BLOOM.threshold,
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  app.onResize((w, h) => {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
  });
  app.setRenderFn(() => composer.render());

  let tier: PerfTier = 'high';
  let locked = false;
  const listeners: Array<(t: PerfTier) => void> = [];
  let windowTime = 0;
  let windowFrames = 0;
  let warmup = 0.5; // ignore shader-compile hitches at startup

  function apply(next: PerfTier) {
    tier = next;
    bloom.enabled = next !== 'low';
    bloom.strength = next === 'high' ? BLOOM.strength : BLOOM_MID_STRENGTH;
    const target = next === 'high' ? MAX_DPR : MID_TIER_DPR;
    const dpr = Math.min(window.devicePixelRatio || 1, target);
    if (Math.abs(renderer.getPixelRatio() - dpr) > 0.01) app.setPixelRatio(dpr);
    for (const cb of listeners) cb(next);
  }

  app.tick((dt) => {
    if (locked || tier === 'low') return;
    if (warmup > 0) {
      warmup -= dt;
      return;
    }
    windowTime += dt;
    windowFrames++;
    if (windowTime < PERF_SAMPLE_S) return;
    const fps = windowFrames / windowTime;
    windowTime = 0;
    windowFrames = 0;
    if (tier === 'high' && fps < PERF_MID_FPS) apply('mid');
    else if (tier === 'mid' && fps < PERF_LOW_FPS) apply('low');
    else locked = true; // stable: stop measuring
  });

  return {
    getPerfTier: () => tier,
    setTier: apply,
    onTierChange(cb) {
      listeners.push(cb);
    },
    lockTier() {
      locked = true;
    },
  };
}
