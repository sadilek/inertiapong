# Inertiapong

Pong on your phone. You move the paddle by tilting the phone or by sliding it sideways.

**Play it on your phone: https://sadilek.github.io/inertiapong/**

![Tilt the phone about its long axis or slide it sideways, and your paddle at the bottom of the screen moves the same way.](docs/how-it-works.svg)

On a computer with a webcam, play its sibling [Fingerpong](https://github.com/sadilek/fingerpong). There you move the paddle with your index finger in the air.

## Video

[![Screen recording: the phone tilts left and right and the paddle follows. Then the menu switches to sliding, and the paddle follows the phone as it moves sideways.](docs/inertiapong.gif)](https://sadilek.github.io/inertiapong/inertiapong.mp4)

Click it for the version with sound. The game and its steering are real, only the phone, its movements and its sensor readings are computer-generated.

## How to play

1. Tap "Go" and allow the motion sensors if the browser asks.
2. Tilt the phone so that its left or its right edge goes down. The paddle at the bottom already follows, as if it slid downhill.
3. Tap "Start". You play against the computer at the top, and the first to eleven points wins. Tap the court to pause.

| Menu | |
| --- | --- |
| Tilting | Steer by tilting |
| Sliding | Steer by sliding. One centimeter of the phone is one centimeter of the paddle. |
| short, medium, far | How far you have to tilt |
| Set middle | Make the way you hold the phone now the middle of the court |
| Sound | Sound on and off |
| Measure | See what the sensors measure, and save the last 90 seconds as a file |

Tilting needs a phone with motion sensors and a current browser. Sliding also needs the camera and Chrome on Android with [ARCore](https://developers.google.com/ar/devices). Elsewhere, on an iPhone for example, the menu offers only tilting. So far I have tried the game on an Android phone only. It speaks German and English and picks the language your browser prefers.

## Privacy

Everything stays on your phone. For sliding, the browser watches the room through the rear camera to find out where the phone is. The game gets only the position from it, never a picture. The measurements leave the game only if you share the file yourself.

One page is different: the [connection test](https://sadilek.github.io/inertiapong/connect.html), a first step towards playing with two phones. It asks a STUN server of Google or Cloudflare for your public address, meets the other phone through public Nostr servers, and then connects the two directly.

## Development

```sh
npm install
npm run dev
```

`npm test` runs the tests, `npm run build` builds to `dist/`. Every push to `main` publishes the page.

Browsers hand out motion data only over https. `npm run phone` starts the development server and makes it reachable at an https address for your own devices, if you use [Tailscale](https://tailscale.com/).

Tilting compares the phone with the direction of gravity, so it cannot drift. For sliding, the acceleration alone is too inaccurate. The browser gets the position from the camera through WebXR, which does not drift but arrives late and only 30 times a second. The game fills the gaps with the motion sensors. `npm run simulate` shows how accurate this is with a simulated hand and simulated sensors.

## Credits

The font [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P), SIL Open Font License 1.1. The connection test uses [Trystero](https://github.com/dmotz/trystero) and [uqr](https://github.com/unjs/uqr), both MIT License. The build contains the license texts in `licenses/`.
