import './style.css';
import { keepAwake } from './awake.ts';
import { Camera } from './camera.ts';
import type { Control, MotionSample, Pose } from './control.ts';
import { Court } from './court.ts';
import { DELAY, Follower } from './follow.ts';
import { Game, PADDLE, W, clampPaddle, type GameEvent } from './game.ts';
import { language, t, translate } from './i18n.ts';
import { forgetInvitation, invitation, isOwnLink } from './invitation.ts';
import type { Lobby } from './lobby.ts';
import { Match } from './match.ts';
import { MotionSource } from './motion.ts';
import type { Phone } from './nearby.ts';
import { Room } from './room.ts';
import { recall, remember } from './memory.ts';
import { REACHES, loadSettings, saveSettings, type Reach, type Settings } from './settings.ts';
import { shareFile } from './share.ts';
import { metres } from './size.ts';
import { Slide } from './slide.ts';
import { Sound } from './sound.ts';
import { Tilt } from './tilt.ts';

type State = 'start' | 'loading' | 'menu' | 'playing' | 'measure' | 'error' | 'search' | 'asking' | 'asked';

/** So many ms are kept for sharing. */
const RECORDING = 90_000;
/** From the upper edge of the display to the lens of a usual phone, in m. */
const LENS = 0.025;
/** During a session, Chrome shows the page at the pace of the camera, so everything takes longer, in ms. */
const CAMERA_DELAY = DELAY + 35;
/** The camera gets this many ms to find its place in the room. */
const SEARCH = 12_000;
/** At most 60 packets a second, even if the display is faster. In ms. */
const PACE = 10;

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
/** Against another phone instead of the computer. */
let match: Match | undefined;
let partner: { phone: Phone; name: string } | undefined;
let lobby: Lobby | undefined;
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
  if (match) match.ready = next === 'playing';
}

function showMenu(note?: string): void {
  const { score, winner } = match ?? game;
  const [title, play] = winner
    ? [winner === 'player' ? t.won : t.lost, t.again]
    : gameStarted() ? [t.pauseTitle, t.resume] : [t.readyTitle, t.start];
  $('#menu-title').textContent = title;
  $('#menu-text').textContent = note ?? (winner ? result(score) : how());
  $('#play').textContent = play;
  $('#together').textContent = match ? t.leave : t.together;
  setState('menu');
}

function result({ player, opponent }: Game['score']): string {
  const score = t.score(player, opponent);
  return partner ? t.scoreAgainst(score, partner.name) : score;
}

function how(): string {
  const steer = sliding() ? t.howSlide : t.howTilt;
  return partner ? `${t.against(partner.name)} ${steer}` : steer;
}

const gameStarted = () =>
  match ? match.started : game.score.player + game.score.opponent + game.hits > 0 || game.ball.vy !== 0;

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
  $('#sound .on-off').textContent = settings.sound ? t.on : t.off;
}

// ---------------------------------------------------------------- sensors

async function begin(): Promise<void> {
  sound.unlock();
  // Has to be asked for within the click, just like the full screen.
  const found = findSensor();
  void keepAwake();
  void fillScreen();
  if (!(await found)) return;
  await checkCamera();
  if (!match && (invitation || recall('searching'))) void findPartner();
  else showMenu();
}

/** Goes on with the search for another player after the page has loaded anew. */
function resume(): void {
  // Without a click, an iPhone may refuse. Then it happens on the way out of the menu.
  void motion.start();
  void keepAwake();
  void findPartner(true);
}

/** Call it from a click. @returns false if it failed, and then the player sees why */
async function findSensor(): Promise<boolean> {
  if (motion.ready) return true;
  const started = motion.start();
  showLoading(t.findSensor);
  const problem = await started;
  if (problem) {
    if (document.fullscreenElement) void document.exitFullscreen();
    showError(t[problem]);
  }
  return !problem;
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
  showLoading(t.findPlace);
  let problem: string | null = (await started) ? null : t.noCamera;
  const deadline = performance.now() + SEARCH;
  while (!problem && !controls.room.tracks(performance.now())) {
    if (!camera.on) problem = t.noCamera;
    else if (performance.now() > deadline) problem = t.noHold;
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
  // If the browser ended the camera, sliding has nothing to go by, so the paddle waits in the middle.
  const lost = sliding() && !camera.on;
  const place = lost ? 0.5 : follower.show(control, now);
  let events: GameEvent[] = [];
  if (match) {
    events = match.step(now, place, lost ? 0 : control.velocity);
    tell(now);
  } else {
    const paddle = PADDLE / 2 + place * (W - PADDLE);
    if (state === 'playing') events = game.step(dt, paddle);
    else game.paddle.player = clampPaddle(paddle);
  }
  for (const event of events) {
    sound.play(event);
    if (event === 'over') showMenu();
  }
  showNotice(now);
  court.draw(match ?? game, {
    ball: match ? match.ballVisible : game.serveIn <= 0 && !game.winner,
    score: gameStarted() || state === 'playing',
  });
}

function showNotice(now: number): void {
  let text = '';
  if (state === 'playing') {
    const missing = match?.waitsFor(now);
    if (missing && partner) text = missing === 'player' ? t.asking(partner.name) : t.silent(partner.name);
    else if (camera.on && control === controls.slide) text = t.blind;
  }
  if ($('#notice').textContent !== text) $('#notice').textContent = text;
}

async function play(): Promise<void> {
  sound.unlock();
  const against = match;
  // The other one may leave in the meantime.
  if (!(await findSensor()) || match !== against) return;
  if (sliding()) {
    const problem = await findPlace();
    if (match !== against) return;
    if (problem) {
      showMenu(problem);
      return;
    }
  } else void fillScreen();
  if (!match) {
    if (game.winner) game = new Game();
    game.holdBall(0.8);
  }
  setState('playing');
}

function pause(): void {
  if (state === 'playing') showMenu();
}

// ---------------------------------------------------------------- two players

let toldAt = 0;
let toldNumber = 0;

/** Lets the other phone know where our paddle is and what happened to the ball. */
function tell(now: number): void {
  if (!match || !partner) return;
  const { fast } = partner.phone;
  if (now - toldAt < PACE && match.number === toldNumber) return;
  if (fast.readyState !== 'open' || fast.bufferedAmount > 4096) return;
  toldAt = now;
  toldNumber = match.number;
  fast.send(match.packet(performance.now()));
}

/**
 * Only now does the page load what it needs to talk to other phones, and contact any servers.
 * @param loadedAnew is true if the page did so just now, to go on with the search
 */
async function findPartner(loadedAnew = false): Promise<void> {
  showLoading(t.connecting);
  // So that the search goes on if the page loads anew.
  remember('searching', true);
  try {
    lobby ??= await createLobby();
  } catch {
    // If the page was open during an update, the file is gone, and only the new page knows its successor.
    if (!loadedAnew && (await isReachable())) {
      location.reload();
      return;
    }
    remember('searching', false);
    showMenu(t.noRelay);
    return;
  }
  lobby.open();
}

/** Without internet, loading anew would end the game. */
const isReachable = () => fetch(location.pathname, { cache: 'no-cache' }).then(({ ok }) => ok, () => false);

async function createLobby(): Promise<Lobby> {
  const { Lobby, nameOf } = await import('./lobby.ts');
  return new Lobby({
    // The number changes whenever phones with the old version could not play with the new one.
    purpose: 'play 1',
    title: t.together,
    searching: t.searchingPlayers,
    asked: t.wantsToPlay,
    show: setState,
    together: (phone) => {
      partner = { phone, name: nameOf(phone) };
      const current = (match = new Match(lobby!.id < phone.id));
      phone.fast.onmessage = ({ data }) => current.receive(data, performance.now());
      showMenu();
    },
    apart: () => {
      if (partner) partner.phone.fast.onmessage = null;
      match = partner = undefined;
    },
    fail: leaveLobby,
    leave: leaveLobby,
    renew: () => location.reload(),
  });
}

/** Back to playing against the computer. */
function leaveLobby(note?: string): void {
  lobby?.close();
  remember('searching', false);
  forgetInvitation();
  showMenu(note);
}

// ---------------------------------------------------------------- measuring

const number = new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' });

function showMeasurement(): void {
  const way = (ruler: Slide | Room) => `${number.format((ruler.position - 0.5) * ruler.range * 100)} cm`;
  const seen = camera.on && rulers.room.tracks(performance.now());
  $('#measured-way').textContent = way(rulers.slide);
  $('#measured-seen').textContent = seen ? way(rulers.room) : t.off;
  $('#measured-poses').textContent = seen ? t.age(Math.round(rulers.room.delay)) : t.off;
  $('#measured-angle').textContent = `${number.format(((level.position - 0.5) * 2 * level.reach * 180) / Math.PI)}°`;
  $('#measured-rate').textContent = t.perSecond(Math.round(1000 / motion.clock.interval));
}

async function measure(): Promise<void> {
  $('#share-result').textContent = '';
  if (!(await findSensor())) return;
  if (sliding()) $('#share-result').textContent = (await findPlace()) ?? '';
  setState('measure');
}

async function share(): Promise<void> {
  const display = { width: screen.width, height: screen.height, ratio: devicePixelRatio };
  const data = { browser: navigator.userAgent, display, gyroscope: hasGyroscope, delay: controls.room.delay, ...recording };
  const result = await shareFile(t.fileName, data);
  if (result !== 'cancelled') $('#share-result').textContent = t[result];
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
  const against = match;
  const problem = sliding() ? await findPlace() : null;
  if (match === against) showMenu(problem ?? undefined);
}

$('#begin').addEventListener('click', () => void begin());
$('#retry').addEventListener('click', () => void begin());
$('#play').addEventListener('click', () => void play());
$('#together').addEventListener('click', () => {
  sound.unlock();
  if (match) leaveLobby();
  else void findPartner();
});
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
  if (document.hidden) {
    pause();
    // There are no more frames from now on.
    toldAt = -Infinity;
    tell(performance.now());
  } else if (state !== 'start') void keepAwake();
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

translate();
document.body.toggleAttribute('data-invited', !!invitation);
applySettings();
void checkCamera();
if (isOwnLink || recall('searching')) resume();
requestAnimationFrame(onFrame);
