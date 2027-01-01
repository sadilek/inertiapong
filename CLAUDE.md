# Inertiapong

Pong auf dem Telefon, gesteuert mit dem Telefon selbst: durch Neigen oder seitliches Schieben. Schwesterprojekt von `../fingerpong` (Zeigefinger vor der Webcam). TypeScript und Vite, kein Framework. Oberfläche auf Deutsch und Englisch, README, Code und Kommentare auf Englisch.

## Befehle
- `npm run phone` startet den Entwicklungsserver und macht ihn per Tailscale unter https für die eigenen Geräte erreichbar. Ohne https geben Browser keine Bewegungsdaten heraus.
- `npm run build` prüft die Typen und baut nach `dist/`
- `npm test` testet Spiel, Steuerungen und Sensorachsen
- `npm run simulate` zeigt, wie genau die Steuerungen mit simulierter Hand und simuliertem Sensor sind

Veröffentlicht unter https://sadilek.github.io/inertiapong/. Jeder Push auf `main` testet, baut und veröffentlicht (`.github/workflows/pages.yml`). Das Repo gehört dem GitHub-Konto `sadilek`. Die READMEs von Inertiapong und Fingerpong verweisen aufeinander.

## Aufbau
`devicemotion` → `motion.ts` (Vorzeichen, Bildschirmachsen, gleichmäßiger Takt aus `clock.ts`) → `tilt.ts`, `slide.ts` oder `room.ts` (Position 0 bis 1) → `follow.ts` (vorausrechnen, glätten) → `game.ts` (Regeln) → `court.ts` (zeichnen). `camera.ts` holt die Lage des Telefons über WebXR und füttert damit `room.ts`. `rest.ts` erkennt für `slide.ts`, wann das Telefon ruht. `size.ts` schätzt die echte Größe der Anzeige. `main.ts` verbindet alles. `scripts/model.ts` ist das Modell von Hand, Sensor und Kamera für Simulation und Tests.

Zu zweit ersetzt `match.ts` das `game.ts`: gleiche Regeln (sie stehen als Funktionen in `game.ts`), aber mit Zügen, die sich zwei Telefone schicken. `lobby.ts` mit `lobby.html` und `lobby.css` sind die Ansichten zum Finden und Verabreden. `address.ts` erfragt die öffentliche Adresse, `nearby.ts` stellt mit Trystero die Verbindungen her, `pairing.ts` regelt Anfrage und Zusage, `timing.ts` gleicht die Uhren ab, `invitation.ts` liest den Code aus der Adresse und kennt den eigenen, `memory.ts` merkt sich beides für eine Stunde. `main.ts` lädt die Lobby erst nach dem Tippen auf „Zu zweit“, oder wenn eine Suche weitergeht, und fragt auch erst dann fremde Server.

Die Testseite `connect.html` mit `connect.ts` benutzt dieselbe Lobby und misst 30 s lang die Laufzeit. Spiel und Testseite finden einander nicht (`purpose` in `lobby.ts`).

## Entscheidungen
- **Jeder Besuch beginnt mit dem Neigen**, die Wahl der Steuerung wird absichtlich nicht gespeichert (30.12.2026). Der Winkel zwischen Querachse und Horizont ist absolut, die Schwerkraft verhindert Drift. Auf einem echten Telefon ausprobiert und für gut befunden (29.12.2026).
- **Beim Schieben geht der Schläger mit dem Telefon mit.** Telefon nach rechts heißt Schläger nach rechts, 1 cm ist 1 cm auf der Anzeige. Die Fassung mit umgekehrter Richtung (Schläger steht fest im Raum, das Spielfeld bewegt sich unter ihm) fühlte sich beim Ausprobieren unnatürlich an und ist verworfen (30.12.2026).
- **Schieben gibt es nur mit Kamera, also wo der Browser WebXR mit `immersive-ar` kann (Chrome auf Android, über ARCore).** Woanders, zum Beispiel auf dem iPhone, zeigt das Menü nur das Neigen. Die Auswahl „nur Sensor“ gab es, sie taugte auf dem echten Telefon nichts und ist deshalb entfernt (30.12.2026). Der Sensor allein reicht bei 1:1 nicht: 4 cm in 0,6 s sind so sanft, dass sie im Zittern der Hand untergehen. Die Seite bekommt nur die Lage, kein Bild.
- **Die Kamera startet schon beim Wechsel auf „Schieben“ im Menü**, damit der Browser dort nach der Erlaubnis fragt und nicht erst beim Spielstart. Klappt es nicht, stellt `findPlace()` in `main.ts` zurück auf Neigen und sagt, warum.
- **`room.ts` verbindet Kamera und Sensor.** Die Kamera driftet nicht, liefert aber nur 30 Lagen pro Sekunde und verspätet. Der Sensor rechnet nach vorn, die Kamera korrigiert zum Zeitpunkt ihres Bildes. Wie alt die Bilder sind, ergibt sich aus dem Vergleich der Drehung, die beide messen.
- **`slide.ts` (nur Sensor) überbrückt Momente im Spiel, in denen die Kamera nichts sieht.** In der Ruhe wird die Geschwindigkeit auf null gesetzt und der Fehler der letzten Bewegung herausgerechnet. Eine strengere Ruheerkennung (Abstand zur vorhergesagten Schwerkraft) war in der Simulation schlechter.
- **Die Ruheschwelle passt sich dem Zittern der Hand an.** Mit fester Schwelle zählt eine zittrige Hand nie als ruhig.
- **iOS meldet die Beschleunigung mit umgekehrtem Vorzeichen.** `motion.ts` vergleicht sie einmal mit den Winkeln aus `deviceorientation`, statt den Browser zu erraten.
- **Alle Texte der Oberfläche stehen in `src/i18n.ts`**, immer in beiden Sprachen. `index.html` verweist mit `data-text` darauf. Es gilt die erste Sprache aus `navigator.languages`, die Deutsch oder Englisch ist, sonst Englisch. Genauso macht es Fingerpong.
- **Installieren lässt sich das Spiel durch `public/manifest.webmanifest`.** Ohne Manifest erlaubt Chrome auf Android das nur für Seiten ganz oben auf einer Domain (`kNoManifestAtRootScope` in Chromium), und Inertiapong liegt in einem Unterordner. Einen Service Worker verlangt Chrome nicht, es gibt auch keinen, ohne Internet startet das Spiel also nicht. `standalone` statt `fullscreen`, weil die Seite mit „Los“ schon selbst auf Vollbild geht.
- **Die Symbole in `public/` sind das Favicon aus `index.html`**, dasselbe Raster mit 16 × 16 Feldern in 12 und 32 Pixeln pro Feld. In `icon-maskable.png` ist es auf drei Viertel verkleinert, damit es auch in einem runden Ausschnitt ganz zu sehen ist.
- **Was über dem Spielfeld liegt, braucht `position: relative`** (`.screen` und `#notice` in `style.css`). Safari auf iOS 18 zeichnet sonst das Spielfeld darüber, obwohl es im HTML davor steht, und gibt ihm auch das Tippen. Bis zum 1.1.2027 war dort vom Menü nur „kurz, mittel, weit“ zu sehen und das Spiel ließ sich nicht starten. `#upright` hat deshalb `z-index: 1`, denn die Ansichten aus `lobby.html` stehen dahinter.
- **Fehlt nach einem Update eine Datei, lädt die Seite neu.** Jede Veröffentlichung löscht die Dateien der vorigen Fassung, der Browser darf die alte Startseite aber noch 10 Minuten lang benutzen (`max-age=600` bei GitHub Pages). Am 1.1.2027 stand die App deshalb auf einem Pixel ohne Texte da und reagierte nicht. `public/renew.js` lädt dann neu. Der Name dieser Datei darf sich nie ändern. War die App während des Updates offen, fehlt ihr erst bei „Zu zweit“ etwas, darum kümmert sich `findPartner` in `main.ts`.
- **Eigene Sensorfusion statt `event.acceleration`.** Wie gut Telefone die Schwerkraft herausrechnen, ist sehr verschieden.

## Zu zweit spielen
Seit dem 31.12.2026 im Spiel. Die Testseite https://sadilek.github.io/inertiapong/connect.html gibt es weiter, verlinkt nur in der README unter „Privacy“.
- **Wer den Ball bekommt, entscheidet allein, was als Nächstes passiert.** Das Spiel ist eine Folge nummerierter Züge (`Turn` in `match.ts`), und nur das Telefon, zu dem der Ball fliegt, darf den nächsten machen. Deshalb reagiert der eigene Schläger sofort, und die Telefone können sich nie widersprechen.
- **Die Laufzeit verschwindet im Ballflug.** Ein Zug sagt, wann und wo der Ball losflog. Das andere Telefon zeichnet ihn dort, wo er nach der gemeinsamen Uhr gerade ist, und gleitet in etwa 0,1 s dorthin. Beide verlieren gleich viel Zeit zum Reagieren.
- **Kommt die Nachricht mehr als 150 ms zu spät, fliegt der Ball noch einmal los** (`LATE`). Hört ein Telefon 1 s lang nichts, wartet der Ball (`SILENCE`).
- **Jedes Paket wiederholt den ganzen Stand**, höchstens 60-mal pro Sekunde. Verlorene Pakete muss niemand nachfordern.
- **Die Uhren werden laufend neu verglichen**, über die schnellste Antwort der letzten 10 s. Sonst liefen sie in einem langen Spiel auseinander.
- **Beide müssen „Start“ tippen**, auch nach einer Pause und für das nächste Spiel. Vorher wählt jeder im Menü seine Steuerung, Neigen gegen Schieben ist erlaubt.
- **Ändert sich das Format der Pakete, muss die Zahl in `purpose: 'play 1'` (`main.ts`) hochgezählt werden**, damit sich alte und neue Fassung nicht finden.
- **WebRTC im WLAN, nicht Bluetooth.** Safari kann kein Web Bluetooth, und auch in Chrome kann eine Seite nur Zubehör ansprechen, kein zweites Telefon. NFC von Telefon zu Telefon kann eine Webseite auf keinem der beiden Systeme auslösen.
- **Gefunden wird über die gemeinsame öffentliche Adresse.** Eine Webseite darf das lokale Netz nicht absuchen. Deshalb erfragt jedes Telefon seine öffentliche Adresse per STUN und nimmt sie als Namen des Treffpunkts bei Trystero. Fremde mit derselben Adresse können auftauchen (Hotel, Mobilfunk), darum muss der andere zusagen. Wer den QR-Code gescannt hat, wird nicht noch einmal gefragt.
- **Trystero stellt nur vor** (öffentliche Nostr-Server, kein Konto), danach reden die Telefone direkt miteinander. Einen Server zum Weiterleiten (TURN) gibt es nicht, in Netzen mit getrennten Geräten klappt es also nicht.
- **Eigener Datenkanal ohne Wiederholung** (`fast` in `nearby.ts`). Sonst hielte ein verlorenes Paket alle folgenden auf.
- **Wer beim Suchen in eine andere App wechselt, ist solange nicht zu finden, und danach lädt die Seite neu.** Im Spiel gilt das nach mehr als 5 s, sobald wieder gesucht wird. Die anderen finden ein neues Telefon sofort, eines mit alter Kennung erst nach etwa einer Minute. Nach dem Laden geht die Suche ohne „Los“ weiter (`resume` in `main.ts`). Gibt das iPhone die Bewegungsdaten ohne Tippen nicht heraus, geschieht das mit „Start“.
- **Code, Name und laufende Suche gelten bis eine Stunde nach der letzten Benutzung** (`memory.ts`, `localStorage`). Bis zum 31.12.2026 merkte sie sich nur der Tab. Nach dem Teilen des Links kam man deshalb auf den Startbildschirm zurück und hatte einen neuen Code. Länger soll ein Code nicht gelten, denn wer ihn hat, spielt ohne Nachfrage mit.
- **Ein Link verbindet alle, die ihm folgen**, nicht nur mit dem Telefon, das den Code zeigt. Sonst warten zwei Telefone ewig aufeinander, wenn auch der Absender seinen Link antippt. Im selben Browser führt der eigene Link zurück zum Code (`isOwnLink`), im Browser einer anderen App hat er einen eigenen Speicher und gilt als Einladung.

## Fakten zu den Sensoren (aus den Quellen von Chromium und WebKit, Dezember 2026)
- Höchstens 60 Messungen pro Sekunde, in beiden Browsern
- Chromium rundet auf 0,1 m/s² und 0,1 °/s
- `rotationRate.alpha`, `beta`, `gamma` sind die Drehungen um x, y, z
- Während einer AR-Sitzung zeichnet Chrome auch die Seite nur im Takt der Kamera, also 30-mal pro Sekunde. Bewegungsdaten kommen weiter, solange die Seite sichtbar ist und den Fokus hat.
- Zeichnet die Seite in einem AR-Bild nichts in die WebGL-Ebene, lässt Chrome das ganze Bild aus. Deshalb leert `camera.ts` sie jedes Mal.
- Das Element in `domOverlay` wird durchsichtig. Deshalb ist es `body`, und `main` hat den schwarzen Hintergrund.
- Den Android-Emulator gibt es mit ARCore nur für x86, auf dem Mac mit Apple-Chip hilft er also nicht.

## Bilder der README
`docs/how-it-works.svg` ist gezeichnet. `docs/inertiapong.gif` und `public/inertiapong.mp4` zeigen die echte App mit englischer Oberfläche auf einem gezeichneten Telefon. Hand, Sensor und Kamera kommen aus `scripts/model.ts`, ein Skript spielt. Das Aufnahmeskript liegt nicht im Repo. GitHub spielt Videos aus dem Repo nicht ab, deshalb verlinkt das GIF auf die MP4-Datei auf der Spielseite. Ändert sich die Oberfläche deutlich, veralten beide.

## Stand der Prüfung
- Auf einem Android-Telefon ausprobiert: Neigen ist gut, Schieben mit Kamera geht „erstaunlich gut“, Schieben nur mit dem Sensor „praktisch gar nicht“ (30.12.2026). Die Simulation ist beim Sensor allein also zu freundlich. Messdaten vom Telefon gibt es noch nicht.
- Die Testseite für zwei Telefone läuft zwischen zwei Chrome auf dem Mac und zwischen Chrome und Safari im iPhone-Simulator (iOS 27.1), alles auf demselben Rechner. „Messdaten teilen“ gibt dort alle Tests des Besuchs als Datei aus, `arrivals` sind Nummer, Sendezeit (Uhr des anderen) und Ankunft (eigene Uhr) in ms.
- Erster Test mit echten Telefonen (31.12.2026, Android mit Chrome 159 und iPhone, automatisch gefunden, 30 s, nebeneinander, nicht direkt neben dem Router): Laufzeit meistens 4,4 ms zum Android und 5,8 ms zum iPhone, 99 von 100 unter 10 und 12 ms, höchstens 26 ms, 1 von 3375 Paketen verloren, längste Pause 42 und 46 ms, Uhren auf ± 3,3 ms gleich. Mit den Paketen zum Android durchgerechnet weiß das andere Telefon von einem Treffer nach spätestens 46 ms, wenn jedes Paket den Stand wiederholt. Das iPhone schickte nur 50 statt 60 Pakete pro Sekunde.
- Die Testseite meldete dabei „übers Internet“, obwohl die Pakete ziemlich sicher im WLAN blieben. Das Android-Telefon sah das iPhone als `srflx`, vermutlich über IPv6, wo die öffentliche Adresse zugleich die eigene ist. Seitdem gilt eine Verbindung auch dann als WLAN, wenn beide dieselbe öffentliche Adresse haben.
- Das Spiel zu zweit funktioniert mit echten Telefonen „einwandfrei“ (31.12.2026, iPhone im Heimnetz, Android im Mobilfunknetz, also über Code oder Link und übers Internet). Laufzeiten sind für diesen Fall nicht gemessen, und wie oft Mobilfunknetze direkte Verbindungen verhindern, ist offen. Vorher geprüft ist es zwischen zwei Chrome mit nachgebildeten Sensoren und zwischen Chrome und Safari im iPhone-Simulator, alles auf einem Rechner und über die echten Vermittlungsserver: Finden, Code, Pause, Aussetzer bis 5 s, Verschwinden, neues Spiel, drei Telefone, Schieben gegen Neigen, Link teilen und zurückkommen (in Safari mit echtem Wechsel in eine andere App). `tests/match.test.ts` spielt über ein nachgebildetes Netz, auch viel schlechter als gemessen.
- Alle Zahlen zur Genauigkeit stammen aus der Simulation. Das Alter der Bilder (50 bis 110 ms) und das Rauschen der Lage (0,5 mm) sind dort Annahmen, ebenso die Verzögerung der Anzeige mit Kamera (`CAMERA_DELAY` in `main.ts`).
- Geprüft in Chrome ohne Bildschirm mit emulierten Sensoren und einem Ersatz für WebXR.
- „Messen“ im Menü vergleicht Sensor und Kamera und teilt die letzten 90 Sekunden als Datei, auch die aus dem Spiel davor: `{browser, display, gyroscope, delay, samples: [{at (ms), force (m/s²), rate (rad/s)}], poses: [{at, lens (m), axes}]}`. Damit lässt sich `scripts/model.ts` an echte Daten anpassen.
- Menü, Hinweis im Spiel und ein Spiel zu zweit sind auch mit Safari auf iOS 18.5 im Simulator geprüft (1.1.2027), das Menü zusätzlich auf iOS 27.1. Neue Ansichten immer auch mit einem alten iOS ansehen, iOS 27.1 zeigte den Fehler nicht.
- Installieren klappt auf einem Pixel mit Chrome, und das Schieben mit Kamera funktioniert auch in der installierten App (31.12.2026). Auf dem iPhone ist der Weg über „Zum Home-Bildschirm“ noch nicht ausprobiert. Ob Chrome die Seite für installierbar hält, sagt `Page.getInstallabilityErrors` im DevTools-Protokoll.
- Nicht unterstützt: auf der Seite liegend spielen. Steht die Querachse senkrecht, gibt es keinen Neigungswinkel.
