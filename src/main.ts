import './ui/styles/base.css';

// M0 skeleton: the 3D scene is added in M1 (plan 04).
const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
if (canvas) canvas.dataset.ready = '1';
