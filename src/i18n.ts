/** All texts. The pages refer to them with `data-text` and `data-label`. */

const de = {
  court: 'Pong-Spielfeld. Du spielst unten.',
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

  connecting: 'Ich bereite die Suche vor.',

  readyTitle: 'Bereit',
  start: 'Start',
  pauseTitle: 'Pause',
  resume: 'Weiter',
  won: 'Gewonnen',
  lost: 'Verloren',
  score: (player: number, opponent: number) => `${player} zu ${opponent}`,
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

  together: 'Zu zweit',
  leave: 'Beenden',
  invited: 'Jemand möchte gegen dich spielen.',
  searchingPlayers: 'Ich suche andere Telefone im selben WLAN. Tipp dort auch auf „Zu zweit“.',
  wantsToPlay: (name: string) => `${name} möchte gegen dich spielen`,
  against: (name: string) => `Du spielst gegen ${name}.`,
  scoreAgainst: (score: string, name: string) => `${score} gegen ${name}`,
  silent: (name: string) => `${name} antwortet nicht`,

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

  connectTitle: 'Verbindung testen',
  youAre: (name: string) => `Dieses Telefon heißt ${name}.`,
  searching: 'Ich suche andere Telefone im selben WLAN. Öffne diese Seite auch dort.',
  found: 'Tipp das andere Telefon an:',
  unknownNetwork: 'Ich kann dein Netz nicht erkennen. Nimm den Code.',
  codeHow: 'Es taucht nicht auf? Dann scann diesen Code mit der Kamera des anderen Telefons.',
  codeLabel: 'QR-Code mit der Adresse für das andere Telefon',
  shareLink: 'Link teilen',
  copied: 'Link kopiert.',
  noConnection:
    'Ein anderes Telefon war da, aber die Verbindung kam nicht zustande. Vielleicht trennt das WLAN die Geräte voneinander, wie in vielen Gastnetzen.',
  noRelay: 'Ich erreiche keinen der Server, die euch bekannt machen. Ist das Internet da?',
  noWebRtc: 'Dieser Browser kann keine direkten Verbindungen aufbauen.',
  joining: 'Ich verbinde dich mit dem anderen Telefon. Das klappt, sobald auch dort diese Seite zu sehen ist.',
  searchInstead: 'Stattdessen suchen',
  asking: (name: string) => `Warte auf ${name}`,
  askingHow: 'Auf dem anderen Telefon erscheint jetzt eine Frage. Tipp dort auf „Ja“.',
  cancel: 'Abbrechen',
  asked: (name: string) => `${name} möchte mit dir testen`,
  yes: 'Ja',
  no: 'Nein',
  declined: (name: string) => `${name} hat abgelehnt oder ist gerade beschäftigt.`,
  stopped: (name: string) => `${name} hat abgebrochen.`,
  gone: (name: string) => `Die Verbindung zu ${name} ist weg.`,
  secondsLeft: (seconds: number) => `Noch ${seconds} s`,
  testHow: 'Leg beide Telefone nebeneinander. Das Quadrat sollte auf beiden im selben Moment leuchten.',
  delay: (time: string) => `Laufzeit: ${time}`,
  resultTitle: 'Ergebnis',
  noResult: 'Es kamen zu wenige Pakete an.',
  way: 'Verbindung',
  local: 'im WLAN',
  internet: 'übers Internet',
  usual: 'Laufzeit, meistens',
  most: '99 von 100 unter',
  silence: 'Längste Pause',
  packetLoss: 'Verloren',
  clocks: 'Uhren gleich auf',
  ms: (value: string) => `${value} ms`,
  warning: (percent: string) =>
    `Beim schnellsten Ball kostet die Laufzeit jeden der beiden ${percent} der Zeit zum Reagieren.`,
  testAgain: 'Noch einmal',
  connectionFile: 'inertiapong-verbindung.txt',
  computer: 'Computer',
  animals: [
    'Fuchs', 'Igel', 'Otter', 'Dachs', 'Luchs', 'Biber', 'Wolf', 'Bär', 'Hase', 'Hirsch', 'Rabe', 'Eule',
    'Storch', 'Adler', 'Falke', 'Specht', 'Lachs', 'Hai', 'Wal', 'Delfin', 'Panda', 'Tiger', 'Löwe', 'Zebra',
  ],
};

const en: typeof de = {
  court: 'Pong court. You play at the bottom.',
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

  connecting: 'Preparing the search.',

  readyTitle: 'Ready',
  start: 'Start',
  pauseTitle: 'Paused',
  resume: 'Resume',
  won: 'You won',
  lost: 'You lost',
  score: (player, opponent) => `${player} to ${opponent}`,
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

  together: 'Two players',
  leave: 'Quit',
  invited: 'Someone wants to play against you.',
  searchingPlayers: 'Looking for other phones on the same Wi-Fi. Tap "Two players" there, too.',
  wantsToPlay: (name) => `${name} wants to play against you`,
  against: (name) => `You play against ${name}.`,
  scoreAgainst: (score, name) => `${score} against ${name}`,
  silent: (name) => `${name} does not respond`,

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

  connectTitle: 'Test the connection',
  youAre: (name) => `This phone is called ${name}.`,
  searching: 'Looking for other phones on the same Wi-Fi. Open this page there, too.',
  found: 'Tap the other phone:',
  unknownNetwork: 'I cannot tell which network you are on. Use the code.',
  codeHow: "It doesn't show up? Then scan this code with the camera of the other phone.",
  codeLabel: 'QR code with the address for the other phone',
  shareLink: 'Share the link',
  copied: 'Link copied.',
  noConnection:
    'There was another phone, but the connection failed. The Wi-Fi may keep devices apart, as many guest networks do.',
  noRelay: 'None of the servers that introduce you can be reached. Is there internet?',
  noWebRtc: 'This browser cannot connect directly to other devices.',
  joining: 'Connecting you to the other phone. This works as soon as it shows this page, too.',
  searchInstead: 'Search instead',
  asking: (name) => `Waiting for ${name}`,
  askingHow: 'The other phone now shows a question. Tap "Yes" there.',
  cancel: 'Cancel',
  asked: (name) => `${name} wants to test with you`,
  yes: 'Yes',
  no: 'No',
  declined: (name) => `${name} said no or is busy.`,
  stopped: (name) => `${name} stopped.`,
  gone: (name) => `The connection to ${name} is gone.`,
  secondsLeft: (seconds) => `${seconds} s left`,
  testHow: 'Put both phones side by side. The square should light up on both at the same moment.',
  delay: (time) => `Delay: ${time}`,
  resultTitle: 'Result',
  noResult: 'Too few packets arrived.',
  way: 'Connection',
  local: 'on the Wi-Fi',
  internet: 'internet',
  usual: 'Delay, usually',
  most: '99 of 100 below',
  silence: 'Longest pause',
  packetLoss: 'Lost',
  clocks: 'Clocks equal to',
  ms: (value) => `${value} ms`,
  warning: (percent) => `With the fastest ball, the delay costs each of you ${percent} of the time to react.`,
  testAgain: 'Once more',
  connectionFile: 'inertiapong-connection.txt',
  computer: 'computer',
  animals: [
    'Fox', 'Hedgehog', 'Otter', 'Badger', 'Lynx', 'Beaver', 'Wolf', 'Bear', 'Hare', 'Deer', 'Raven', 'Owl',
    'Stork', 'Eagle', 'Falcon', 'Woodpecker', 'Salmon', 'Shark', 'Whale', 'Dolphin', 'Panda', 'Tiger', 'Lion', 'Zebra',
  ],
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

/** Fills in the texts of the page, or of a part of it. */
export function translate(part: ParentNode = document): void {
  document.documentElement.lang = language;
  const text = (key: string | undefined) => t[key as keyof typeof t] as string;
  for (const element of part.querySelectorAll<HTMLElement>('[data-text]')) element.textContent = text(element.dataset.text);
  for (const element of part.querySelectorAll<HTMLElement>('[data-label]')) element.ariaLabel = text(element.dataset.label);
}
