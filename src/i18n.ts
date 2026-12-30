/** All texts of the game. index.html refers to them with `data-text` and `data-label`. */

const de = {
  court: 'Pong-Spielfeld. Oben spielt der Computer, unten du.',
  on: 'an',
  off: 'aus',

  subtitle: 'Pong auf dem Telefon. Du steuerst, indem du das Telefon neigst',
  /** Goes on after the subtitle where sliding works. */
  orSlide: ' oder verschiebst',
  begin: 'Los',
  permission: 'Vielleicht fragt der Browser, ob die Seite die Bewegungssensoren nutzen darf.',

  loadingTitle: 'Moment',
  findSensor: 'Ich suche den Bewegungssensor.',
  findPlace:
    'Beweg das Telefon ein wenig, damit die Kamera sich zurechtfindet. Diese Seite bekommt nur die Lage des Telefons, kein Bild.',

  readyTitle: 'Bereit',
  start: 'Start',
  pauseTitle: 'Pause',
  resume: 'Weiter',
  won: 'Gewonnen',
  lost: 'Verloren',
  score: (player: number, cpu: number) => `${player} zu ${cpu}`,
  again: 'Noch einmal',
  howTilt: 'Neig das Telefon nach links oder rechts. Der Schläger unten folgt dir schon.',
  howSlide:
    'Schieb das Telefon nach links oder rechts. Der Schläger unten geht genauso weit mit. Die Kamera hinten braucht freie Sicht.',
  steering: 'Steuern durch',
  tilt: 'Neigen',
  slide: 'Schieben',
  reach: 'Wie weit neigen',
  short: 'kurz',
  medium: 'mittel',
  far: 'weit',
  centre: 'Mitte setzen',
  sound: 'Ton',
  measure: 'Messen',

  blind: 'Die Kamera sieht nichts',
  noCamera:
    'Die Kamera ließ sich nicht starten, und ohne sie geht das Schieben nicht. Vielleicht ist sie für diese Seite gesperrt. Du steuerst jetzt durch Neigen.',
  noHold:
    'Die Kamera hat sich hier nicht zurechtgefunden. Sie braucht Licht und freie Sicht auf etwas mit Muster. Du steuerst jetzt durch Neigen.',

  measureTitle: 'Sensor messen',
  measureHow: 'Tipp auf „Null“ und schieb das Telefon an einem Lineal 10 cm zur Seite. Dann ablesen.',
  waySensor: 'Weg, Sensor',
  wayCamera: 'Weg, Kamera',
  angle: 'Neigung',
  sensor: 'Sensor',
  camera: 'Kamera',
  perSecond: (count: number) => `${count} pro Sekunde`,
  age: (ms: number) => `${ms} ms alt`,
  zero: 'Null',
  share: 'Messdaten teilen',
  fileName: 'inertiapong-messung.txt',
  shared: 'Geteilt.',
  saved: 'Als Datei gespeichert.',
  back: 'Zurück',

  errorTitle: 'Das hat nicht geklappt',
  insecure: 'Browser geben Bewegungsdaten nur über https frei. Öffne die Seite unter einer Adresse mit https.',
  missing:
    'Hier kommen keine Bewegungsdaten an. Du brauchst ein Telefon oder Tablet, und die Bewegungssensoren dürfen in den Einstellungen des Browsers nicht gesperrt sein.',
  denied:
    'Die Seite darf die Bewegungssensoren nicht nutzen. Lade sie neu und tippe auf „Erlauben“. Fragt der Browser nicht mehr, schließ ihn ganz und öffne ihn neu.',
  upright: 'Halte das Telefon hochkant',
};

const en: typeof de = {
  court: 'Pong court. The computer plays at the top, you play at the bottom.',
  on: 'on',
  off: 'off',

  subtitle: 'Pong on your phone. You steer by tilting the phone',
  orSlide: ' or sliding it sideways',
  begin: 'Go',
  permission: 'Your browser may ask whether the page can use the motion sensors.',

  loadingTitle: 'One moment',
  findSensor: 'Looking for the motion sensor.',
  findPlace:
    'Move the phone a little so that the camera can get its bearings. This page only gets the position of the phone, not a picture.',

  readyTitle: 'Ready',
  start: 'Start',
  pauseTitle: 'Paused',
  resume: 'Resume',
  won: 'You won',
  lost: 'You lost',
  score: (player, cpu) => `${player} to ${cpu}`,
  again: 'Play again',
  howTilt: 'Tilt the phone to the left or right. The paddle at the bottom already follows.',
  howSlide:
    'Slide the phone to the left or right. The paddle at the bottom moves just as far. The rear camera needs a clear view.',
  steering: 'Steer by',
  tilt: 'Tilting',
  slide: 'Sliding',
  reach: 'How far to tilt',
  short: 'short',
  medium: 'medium',
  far: 'far',
  centre: 'Set middle',
  sound: 'Sound',
  measure: 'Measure',

  blind: 'The camera sees nothing',
  noCamera:
    'The camera did not start, and sliding does not work without it. It may be blocked for this page. You now steer by tilting.',
  noHold:
    'The camera could not get its bearings here. It needs light and a clear view of something with a pattern. You now steer by tilting.',

  measureTitle: 'Test the sensors',
  measureHow: 'Tap "Zero" and slide the phone 10 cm sideways along a ruler. Then read the values.',
  waySensor: 'Distance, sensor',
  wayCamera: 'Distance, camera',
  angle: 'Tilt',
  sensor: 'Sensor',
  camera: 'Camera',
  perSecond: (count) => `${count} per second`,
  age: (ms) => `${ms} ms old`,
  zero: 'Zero',
  share: 'Share the data',
  fileName: 'inertiapong-measurement.txt',
  shared: 'Shared.',
  saved: 'Saved as a file.',
  back: 'Back',

  errorTitle: "That didn't work",
  insecure: 'Browsers hand out motion data only over https. Open the page at an https address.',
  missing:
    'No motion data arrives here. You need a phone or tablet, and the motion sensors must not be blocked in the browser settings.',
  denied:
    'The page is not allowed to use the motion sensors. Reload it and tap "Allow". If the browser no longer asks, close it completely and open it again.',
  upright: 'Hold the phone upright',
};

export const TEXTS = { de, en };
export type Language = keyof typeof TEXTS;

/** The first language of the list that the game speaks, otherwise English. */
export function pickLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const language = tag.toLowerCase().split('-')[0];
    if (language in TEXTS) return language as Language;
  }
  return 'en';
}

export const language = pickLanguage(navigator.languages);
export const t = TEXTS[language];

/** Fills in the texts of the page. */
export function translatePage(): void {
  document.documentElement.lang = language;
  const text = (key: string | undefined) => t[key as keyof typeof t] as string;
  for (const element of document.querySelectorAll<HTMLElement>('[data-text]')) element.textContent = text(element.dataset.text);
  for (const element of document.querySelectorAll<HTMLElement>('[data-label]')) element.ariaLabel = text(element.dataset.label);
}
