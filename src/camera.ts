import { SampleClock } from './clock.ts';
import type { Pose } from './control.ts';
import type { Vec } from './vector.ts';

/** The time of a frame may differ from ours by this many ms, otherwise it is on another clock. */
const PLAUSIBLE = 200;

/** Reads the pose from the column-major 4 x 4 matrix of WebXR. */
export function readPose(at: number, m: ArrayLike<number>): Pose {
  const column = (i: number): Vec => [m[i * 4], m[i * 4 + 1], m[i * 4 + 2]];
  return { at, lens: column(3), axes: [column(0), column(1), column(2)] };
}

/**
 * Tells where the phone is in the room, through the augmented reality of the
 * browser (WebXR). On Android that is ARCore, which watches the room through the
 * rear camera. Safari has nothing like it.
 *
 * The page gets the pose only, never a picture. It stays visible during the
 * session because `overlay` is laid over the picture of the camera.
 */
export class Camera {
  onPose: (pose: Pose) => void = () => {};
  /** Called for every picture of the camera, also when the pose is unknown. */
  onFrame: () => void = () => {};
  onEnd: () => void = () => {};
  private session: XRSession | null = null;

  get on(): boolean {
    return this.session !== null;
  }

  static async supported(): Promise<boolean> {
    return (await navigator.xr?.isSessionSupported('immersive-ar').catch(() => false)) ?? false;
  }

  /** Call it from a click. The browser may ask the player for permission. @returns whether it runs */
  async start(overlay: HTMLElement): Promise<boolean> {
    if (this.session) return true;
    let session: XRSession | null = null;
    try {
      session = await navigator.xr!.requestSession('immersive-ar', {
        requiredFeatures: ['dom-overlay'],
        domOverlay: { root: overlay },
      });
      session.addEventListener('end', () => {
        this.session = null;
        this.onEnd();
      });
      const gl = document.createElement('canvas').getContext('webgl', { xrCompatible: true })!;
      // Nobody sees this layer, but without one the browser delivers no frames.
      const baseLayer = new XRWebGLLayer(session, gl, { antialias: false, depth: false, framebufferScaleFactor: 0.2 });
      await session.updateRenderState({ baseLayer });
      const space = await session.requestReferenceSpace('local');
      this.session = session;
      this.read(session, space, gl, baseLayer);
      return true;
    } catch (error) {
      console.warn('No camera tracking:', error);
      await session?.end().catch(() => {});
      return false;
    }
  }

  stop(): void {
    void this.session?.end().catch(() => {});
  }

  private read(session: XRSession, space: XRReferenceSpace, gl: WebGLRenderingContext, layer: XRWebGLLayer): void {
    const clock = new SampleClock(1000 / 30);
    const next = (time: number, frame: XRFrame) => {
      session.requestAnimationFrame(next);
      // Chrome skips the whole picture, our page included, if nothing was drawn.
      gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);

      const now = performance.now();
      const { at } = clock.tick(Math.abs(now - time) < PLAUSIBLE ? time : now);
      const viewer = frame.getViewerPose(space);
      if (viewer && !viewer.emulatedPosition) this.onPose(readPose(at, viewer.transform.matrix));
      this.onFrame();
    };
    session.requestAnimationFrame(next);
  }
}
