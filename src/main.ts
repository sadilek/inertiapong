import './style.css';
import { Camera } from './camera.ts';
import type { Control, MotionSample, Pose } from './control.ts';
import { Court } from './court.ts';
import { DELAY, Follower } from './follow.ts';
import { Game, PADDLE, W, clampPaddle } from './game.ts';
import { MotionSource, type MotionProblem } from './motion.ts';
import { Room } from './room.ts';
import { REACHES, loadSettings, saveSettings, type Reach, type Settings } from './settings.ts';
import { metres } from './size.ts';
import { Slide } from './slide.ts';
import { Sound } from './sound.ts';
import { Tilt } from './tilt.ts';

type State = 'start' | 'loading' | 'menu' | 'playing' | 'measure' | 'error';

/** So many ms are kept for sharing. */
const RECORDING = 90_000;
/** From the upper edge of the display to the lens of a usual phone, in m. */
const LENS = 0.025;
/** During a session, Chrome shows the page at the pace of the camera, so everything takes longer, in ms. */
const CAMERA_DELAY = DELAY + 35;
/** The camera gets this many ms to find its place in the room. */
const SEARCH = 12_000;

const PROBLEMS: Record<MotionProblem, string> = {
  insecure: 'Browser geben Bewegungsdaten nur über https frei. Öffne die Seite unter einer Adresse mit https.',
  missing:
    'Hier kommen keine Bewegungsdaten an. Du brauchst ein Telefon oder Tablet, und die Bewegungssensoren dürfen in den Einstellungen des Browsers nicht gesperrt sein.',
  denied:
    'Die Seite darf die Bewegungssensoren nicht nutzen. Lade sie neu und tippe auf „Erlauben“. Fragt der Browser nicht mehr, schließ ihn ganz und öffne ihn neu.',
};
const HOW = {
  tilt: 'Neig das Telefon nach links oder rechts. Der Schläger unten folgt dir schon.',
  slide: 'Schieb das Telefon nach links oder rechts. Der Schläger unten geht genauso weit mit. Die Kamera hinten braucht freie Sicht.',
};
const NO_CAMERA = 'Die Kamera ließ sich nicht starten, und ohne sie geht das Schieben nicht. Vielleicht ist sie für diese Seite gesperrt. Du steuerst jetzt durch Neigen.';
const NO_HOLD = 'Die Kamera hat sich hier nicht zurechtgefunden. Sie braucht Licht und freie Sicht auf etwas mit Muster. Du steuerst jetzt durch Neigen.';

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const radios = (name: string) => [...document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)];

const settings = loadSettings();
const sound = new Sound();
const motion = new MotionSource();
const camera = new Camera();
const follower = new Follower();
/** They always run, so switching works at once. The room only knows something while the camera is on. */
const controls = { tilt: new Tilt(REACHES.medium), slide: new Slide(0.055), room: new Room(0.055) };
/** For the measuring screen: so wide that their edges are never reached. */
const rulers = { slide: new Slide(10), room: new Room(10) };
const level = new Tilt(1);
/** The court is as large as the display allows. The paddle goes as far on it as the phone does in the room. */
const court = new Court($<HTMLCanvasElement>('#court'), ({ travel, paddleTop }) => {
  controls.slide.range = controls.room.range = metres(travel, screen);
  controls.room.arm = metres(paddleTop, screen) - LENS;
});

let state: State = 'start';
/** Not remembered: every visit begins with tilting, which works at once and needs no camera. */
let steering: 'tilt' | 'slide' = 'tilt';
let game = new Game();
let control: Control = controls.tilt;
let cameraSupported = false;
let hasGyroscope = true;
let recording: { samples: Omit<MotionSample, 'dt'>[]; poses: Pose[] } = { samples: [], poses: [] };

/** Sliding needs both: the sensor alone is too inaccurate, the camera alone too slow. */
const canSlide = () => cameraSupported && hasGyroscope;
const sliding = () => steering === 'slide' && canSlide();

/** When the camera loses its hold, the sensor alone bridges the gap. The paddle does not jump in between. */
function chooseControl(now: number): void {
  const next = !sliding() ? controls.tilt : camera.on && controls.room.tracks(now) ? controls.room : controls.slide;
  if (next === control) return;
  if (!(next instanceof Tilt)) next.take(control instanceof Tilt ? 0.5 : control.position);
  control = next;
}

// ---------------------------------------------------------------- screens

function setState(next: State): void {
  state = next;
  document.body.dataset.state = next;
}

function showMenu(note?: string): void {
  const { player, cpu } = game.score;
  const [title, play] = game.winner
    ? [game.winner === 'player' ? 'Gewonnen' : 'Verloren', 'Noch einmal']
    : gameStarted() ? ['Pause', 'Weiter'] : ['Bereit', 'Start'];
  $('#menu-title').textContent = title;
  const how = sliding() ? HOW.slide : HOW.tilt;
  $('#menu-text').textContent = note ?? (game.winner ? `${player} zu ${cpu}` : how);
  $('#play').textContent = play;
  setState('menu');
}

const gameStarted = () => game.score.player + game.score.cpu + game.hits > 0 || game.ball.vy !== 0;

function showLoading(message: string): void {
  $('#loading-text').textContent = message;
  setState('loading');
}

function showError(message: string): void {
  $('#error-text').textContent = message;
  setState('error');
}

function applySettings(): void {
  controls.tilt.reach = REACHES[settings.reach];
  sound.enabled = settings.sound;
  document.body.dataset.steering = sliding() ? 'slide' : 'tilt';
  document.body.toggleAttribute('data-can-slide', canSlide());
  for (const input of radios('steering')) input.checked = input.value === steering;
  for (const input of radios('reach')) input.checked = input.value === settings.reach;
  if (!sliding()) camera.stop();
  $('#sound').setAttribute('aria-pressed', String(settings.sound));
  $('#sound span').textContent = settings.sound ? 'an' : 'aus';
}

// ---------------------------------------------------------------- sensors

async function begin(): Promise<void> {
  sound.unlock();
  // Has to be asked for within the click, just like the full screen.
  const started = motion.start();
  showLoading('Ich suche den Bewegungssensor.');
  void keepAwake();
  void fillScreen();
  const problem = await started;
  await checkCamera();
  if (problem) {
    if (document.fullscreenElement) void document.exitFullscreen();
    showError(PROBLEMS[problem]);
  } else showMenu();
}

async function checkCamera(): Promise<void> {
  cameraSupported = await Camera.supported();
  applySettings();
}

motion.onSample = (sample) => {
  if (hasGyroscope !== (sample.rate !== null)) {
    hasGyroscope = sample.rate !== null;
    applySettings();
    if (state === 'menu') showMenu();
  }
  controls.tilt.push(sample);
  controls.slide.push(sample);
  controls.room.push(sample);
  rulers.slide.push(sample);
  rulers.room.push(sample);
  level.push(sample);
  const { at, force, rate } = sample;
  record(recording.samples, { at, force, rate });
};

camera.onPose = (pose) => {
  controls.room.see(pose);
  rulers.room.see(pose);
  record(recording.poses, pose);
};

function record<T extends { at: number }>(list: T[], entry: T): void {
  list.push(entry);
  while (list[0].at < entry.at - RECORDING) list.shift();
}

/** Goes back to tilting if it fails. @returns what went wrong, or null once the camera knows where it is */
async function findPlace(): Promise<string | null> {
  if (camera.on) return null;
  // Has to be asked for within the click.
  const started = camera.start(document.body);
  showLoading('Beweg das Telefon ein wenig, damit die Kamera sich zurechtfindet. Diese Seite bekommt nur die Lage des Telefons, kein Bild.');
  let problem: string | null = (await started) ? null : NO_CAMERA;
  const deadline = performance.now() + SEARCH;
  while (!problem && !controls.room.tracks(performance.now())) {
    if (!camera.on) problem = NO_CAMERA;
    else if (performance.now() > deadline) problem = NO_HOLD;
    else await new Promise((resolve) => setTimeout(resolve, 50));
  }
  if (problem) {
    steering = 'tilt';
    applySettings();
  } else {
    follower.delay = CAMERA_DELAY;
    // Whichever of the two is in charge at this moment.
    controls.room.centre();
    controls.slide.centre();
  }
  return problem;
}

// The player went back, for example, or the settings do not need the camera any more.
camera.onEnd = () => {
  follower.delay = DELAY;
  pause();
};

let wakeLock: WakeLockSentinel | null = null;

/** Nobody touches the screen while playing, so the phone would switch it off. */
async function keepAwake(): Promise<void> {
  if (wakeLock && !wakeLock.released) return;
  wakeLock = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null;
}

/** Where the browser can lock the orientation (Android), a tilted phone must not turn the picture. */
async function fillScreen(): Promise<void> {
  if (document.fullscreenElement) return;
  const orientation = screen.orientation as (ScreenOrientation & { lock?: (to: string) => Promise<void> }) | undefined;
  if (!orientation?.lock || !matchMedia('(pointer: coarse)').matches) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await orientation.lock('portrait');
  } catch {
    // Works without, only with less room.
  }
}

// ---------------------------------------------------------------- game loop

let lastFrame = performance.now();
/** Whether the page has had a frame of its own since the last picture of the camera. */
let drawn = false;

function onFrame(now: number): void {
  requestAnimationFrame(onFrame);
  drawn = true;
  // Some callbacks carry the time at which the frame began, which can lie before the last one.
  if (now > lastFrame) frame(now);
}

function frame(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  if (state === 'measure') showMeasurement();

  chooseControl(now);
  document.body.toggleAttribute('data-blind', camera.on && control === controls.slide);
  // If the browser ended the camera, sliding has nothing to go by, so the paddle waits in the middle.
  const place = sliding() && !camera.on ? 0.5 : follower.show(control, now);
  const paddle = PADDLE / 2 + place * (W - PADDLE);
  if (state === 'playing') {
    for (const event of game.step(dt, paddle)) {
      sound.play(event);
      if (event === 'over') showMenu();
    }
  } else {
    game.paddle.player = clampPaddle(paddle);
  }
  court.draw(game, { ball: game.serveIn <= 0 && !game.winner, score: gameStarted() || state === 'playing' });
}

async function play(): Promise<void> {
  sound.unlock();
  if (sliding()) {
    const problem = await findPlace();
    if (problem) {
      showMenu(problem);
      return;
    }
  } else void fillScreen();
  if (game.winner) game = new Game();
  game.holdBall(0.8);
  setState('playing');
}

function pause(): void {
  if (state === 'playing') showMenu();
}

// ---------------------------------------------------------------- measuring

const number = new Intl.NumberFormat('de', { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' });

function showMeasurement(): void {
  const way = (ruler: Slide | Room) => `${number.format((ruler.position - 0.5) * ruler.range * 100)} cm`;
  const seen = camera.on && rulers.room.tracks(performance.now());
  $('#measured-way').textContent = way(rulers.slide);
  $('#measured-seen').textContent = seen ? way(rulers.room) : 'aus';
  $('#measured-poses').textContent = seen ? `${Math.round(rulers.room.delay)} ms alt` : 'aus';
  $('#measured-angle').textContent = `${number.format(((level.position - 0.5) * 2 * level.reach * 180) / Math.PI)}°`;
  $('#measured-rate').textContent = `${Math.round(1000 / motion.clock.interval)} pro Sekunde`;
}

async function measure(): Promise<void> {
  $('#share-result').textContent = '';
  if (sliding()) $('#share-result').textContent = (await findPlace()) ?? '';
  setState('measure');
}

async function share(): Promise<void> {
  const display = { width: screen.width, height: screen.height, ratio: devicePixelRatio };
  const data = { browser: navigator.userAgent, display, gyroscope: hasGyroscope, delay: controls.room.delay, ...recording };
  // JSON inside, but Chrome on Android shares only a few file types, and text is one of them.
  const file = new File([JSON.stringify(data)], 'inertiapong-messung.txt', { type: 'text/plain' });
  const result = $('#share-result');
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      result.textContent = 'Geteilt.';
      return;
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  result.textContent = 'Als Datei gespeichert.';
}

// ---------------------------------------------------------------- input

function choose(change: Partial<Settings>): void {
  Object.assign(settings, change);
  saveSettings(settings);
  applySettings();
  if (state === 'menu') showMenu();
}

/** The camera starts with the choice, so the browser asks for permission here and not when the game begins. */
async function steer(next: typeof steering): Promise<void> {
  steering = next;
  applySettings();
  const problem = sliding() ? await findPlace() : null;
  showMenu(problem ?? undefined);
}

$('#begin').addEventListener('click', () => void begin());
$('#retry').addEventListener('click', () => void begin());
$('#play').addEventListener('click', () => void play());
$('#court').addEventListener('click', pause);
$('#steering').addEventListener('change', (e) => void steer((e.target as HTMLInputElement).value as typeof steering));
$('#reach').addEventListener('change', (e) => choose({ reach: (e.target as HTMLInputElement).value as Reach }));
$('#centre').addEventListener('click', () => control.centre());
$('#sound').addEventListener('click', () => {
  settings.sound = !settings.sound;
  saveSettings(settings);
  applySettings();
});
$('#measure').addEventListener('click', () => void measure());
$('#zero').addEventListener('click', () => {
  rulers.slide.centre();
  rulers.room.centre();
  level.centre();
});
$('#share').addEventListener('click', () => void share());
$('#back').addEventListener('click', () => showMenu());

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
  else if (state !== 'start') void keepAwake();
});

// The page shows only a note then, see #upright in the style sheet.
matchMedia('(orientation: landscape) and (max-height: 500px)').addEventListener('change', (e) => {
  if (e.matches) pause();
});

/** In case the browser stops the page's own frames while the camera is on. */
camera.onFrame = () => {
  if (!drawn) frame(performance.now());
  drawn = false;
};

applySettings();
void checkCamera();
requestAnimationFrame(onFrame);
