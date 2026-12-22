import './ui/styles/base.css';
import { AUTO_ROTATE_SPEED, CAMERA_DEFAULT_DISTANCE, CAMERA_TARGET } from '@/config';
import { createAppScene } from '@/scene/app-scene';
import { buildWorld } from '@/scene/world';

// M1: static scene with a simple idle spin. M2 replaces this with the camera rig + gestures.
const canvas = document.getElementById('scene') as HTMLCanvasElement;
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const app = createAppScene(canvas);
buildWorld(app, { reducedMotion });
app.camera.position.set(CAMERA_TARGET.x, 2.1, CAMERA_DEFAULT_DISTANCE);
app.camera.lookAt(CAMERA_TARGET.x, CAMERA_TARGET.y, CAMERA_TARGET.z);
if (!reducedMotion) app.tick((dt) => (app.root.rotation.y += AUTO_ROTATE_SPEED * dt));
app.start();
