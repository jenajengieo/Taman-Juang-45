import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  buildMonumentScene,
  CAMERA_PRESETS,
  type LightingMode,
  type MonumentSceneHandle,
} from '../scene/buildScene';

interface MonumentViewportProps {
  activePresetId: string;
  presetTrigger: number;
  lightingMode: LightingMode;
  animateScene: boolean;
  onStatsReady?: (stats: { trees: number; bushes: number; pillars: number; visitors: number }) => void;
}

const detectSoftwareGl = (): boolean => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
};

// Reusable module-scope math helpers (zero GC in render loop)
const _desiredPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();

export default function MonumentViewport({
  activePresetId,
  presetTrigger,
  lightingMode,
  animateScene,
  onStatsReady,
}: MonumentViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneHandleRef = useRef<MonumentSceneHandle | null>(null);
  const animateRef = useRef(animateScene);
  const lightingRef = useRef(lightingMode);
  const transitionRef = useRef<{ active: boolean; pos: THREE.Vector3; target: THREE.Vector3 }>({
    active: false,
    pos: new THREE.Vector3(...CAMERA_PRESETS[0].position),
    target: new THREE.Vector3(...CAMERA_PRESETS[0].target),
  });

  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    animateRef.current = animateScene;
  }, [animateScene]);

  useEffect(() => {
    lightingRef.current = lightingMode;
    sceneHandleRef.current?.setLightingMode(lightingMode);
  }, [lightingMode]);

  useEffect(() => {
    const preset = CAMERA_PRESETS.find((p) => p.id === activePresetId) ?? CAMERA_PRESETS[0];
    transitionRef.current.pos.set(...preset.position);
    transitionRef.current.target.set(...preset.target);
    transitionRef.current.active = true;
  }, [activePresetId, presetTrigger]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 600);
    camera.position.set(...CAMERA_PRESETS[0].position);

    // Agile, responsive orbit controls for both mouse drag and touch gestures
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS[0].target);
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.rotateSpeed = 1.65;
    controls.zoomSpeed = 1.35;
    controls.panSpeed = 1.35;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.14;
    controls.screenSpacePanning = true;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 4;
    controls.maxDistance = 175;
    controls.update();

    // Cancel scripted camera transition immediately on touch/drag so user always feels instant control
    const cancelTransition = () => {
      transitionRef.current.active = false;
    };
    controls.addEventListener('start', cancelTransition);
    renderer.domElement.addEventListener('pointerdown', cancelTransition, { passive: true });
    renderer.domElement.addEventListener('touchstart', cancelTransition, { passive: true });

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const handle = buildMonumentScene(maxAniso, isSoftwareGl);
    sceneHandleRef.current = handle;
    handle.setLightingMode(lightingRef.current);
    onStatsReady?.(handle.stats);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    handle.scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    if (!isSoftwareGl) {
      renderer.compile(handle.scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.elapsedTime;

      const tr = transitionRef.current;
      if (tr.active) {
        _desiredPos.copy(tr.pos);
        _desiredTarget.copy(tr.target);
        if (isSoftwareGl) {
          camera.position.copy(_desiredPos);
          controls.target.copy(_desiredTarget);
          tr.active = false;
        } else {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredPos.x, 5.2, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredPos.y, 5.2, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredPos.z, 5.2, delta);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _desiredTarget.x, 5.6, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _desiredTarget.y, 5.6, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _desiredTarget.z, 5.6, delta);

          if (
            camera.position.distanceTo(_desiredPos) < 0.08 &&
            controls.target.distanceTo(_desiredTarget) < 0.08
          ) {
            camera.position.copy(_desiredPos);
            controls.target.copy(_desiredTarget);
            tr.active = false;
          }
        }
      }

      handle.update(elapsed, delta, animateRef.current);
      controls.update();
      renderer.render(handle.scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelTransition);
      renderer.domElement.removeEventListener('pointerdown', cancelTransition);
      renderer.domElement.removeEventListener('touchstart', cancelTransition);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      handle.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneHandleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative w-full h-full">
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        style={{ touchAction: 'none' }}
      />
      {contextLost && (
        <div
          className="absolute inset-0 flex items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.9)' }}
        >
          <div className="max-w-sm text-center text-white space-y-2">
            <h2 className="text-base font-semibold">Koneksi WebGL terputus</h2>
            <p className="text-sm text-slate-300">
              Muat ulang halaman untuk memulihkan tampilan simulasi 3D Monumen Juang 45.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
