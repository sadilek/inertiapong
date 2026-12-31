# Inertiapong

Pong on your phone. You move the paddle by tilting the phone or by sliding it sideways. You play against the computer or against a second phone.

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
| Two players | Play against another phone |
| Tilting | Steer by tilting |
| Sliding | Steer by sliding. One centimeter of the phone is one centimeter of the paddle. |
| short, medium, far | How far you have to tilt |
| Set middle | Make the way you hold the phone now the middle of the court |
| Sound | Sound on and off |
| Measure | See what the sensors measure, and save the last 90 seconds as a file |

You can put the game on your home screen, where it opens like an app, without the address bar. In Chrome on Android, choose "Add to home screen" from the menu and then "Install". On an iPhone, tap "Share" and then "Add to Home Screen". It still needs an internet connection to start.

Tilting needs a phone with motion sensors and a current browser. Sliding also needs the camera and Chrome on Android with [ARCore](https://developers.google.com/ar/devices). Elsewhere, on an iPhone for example, the menu offers only tilting. I have tried the game on an Android phone and an iPhone. It speaks German and English and picks the language your browser prefers.

## Two players

1. Open the game on two phones in the same Wi-Fi, iPhone or Android, and tap "Two players" on both.
2. Every phone has the name of an animal. Tap the other one in the list, then tap "Yes" over there.
3. Both of you tap "Start". Each of you is at the bottom of your own screen. Whoever taps the court pauses the game for both.

If the other phone does not show up, scan the QR code with its camera or send it the link. After sending the link, come back to the game. The code stays the same for an hour, and as soon as both phones show the game, they connect. With the code or the link, the phones do not have to be in the same Wi-Fi. Some networks do not allow direct connections, for example guest networks that keep devices apart, and there it does not work.

Your own phone alone decides whether you hit the ball, so your paddle reacts at once. It then tells the other phone when and where the ball left, by a clock that the two have agreed on. The other phone draws the ball where it is at that moment, so the delay does not slow the ball down, and it costs both of you the same time to react. Between an iPhone and an Android phone on my Wi-Fi that was about 5 ms, while the fastest ball flies for 860 ms. If the news takes longer than 150 ms, the ball starts again, and if the connection is interrupted, it waits.

I have played it with an iPhone on my Wi-Fi against an Android phone on the mobile network, and it worked without a flaw.

## Privacy

Against the computer, everything stays on your phone. For sliding, the browser watches the room through the rear camera to find out where the phone is. The game gets only the position from it, never a picture. The measurements leave the game only if you share the file yourself.

As soon as you tap "Two players", the game asks a STUN server of Google or Cloudflare for your public address and announces your phone, in scrambled form, on public Nostr servers. Phones with the same public address find each other there and then connect directly, so they learn each other's address. If you leave the game without tapping "Back" or "Quit" and open it again within an hour, the search goes on by itself. The game itself runs only between the two phones. The [connection test](https://sadilek.github.io/inertiapong/connect.html), which measures the delay between two phones, works the same way.

## Development

```sh
npm install
npm run dev
```

`npm test` runs the tests, `npm run build` builds to `dist/`. Every push to `main` publishes the page.

Browsers hand out motion data only over https. `npm run phone` starts the development server and makes it reachable at an https address for your own devices, if you use [Tailscale](https://tailscale.com/).

Tilting compares the phone with the direction of gravity, so it cannot drift. For sliding, the acceleration alone is too inaccurate. The browser gets the position from the camera through WebXR, which does not drift but arrives late and only 30 times a second. The game fills the gaps with the motion sensors. `npm run simulate` shows how accurate this is with a simulated hand and simulated sensors.

With two players, only the phone that the ball flies to may say what happens next, so the two can never disagree. Every packet repeats the latest state of the game, so lost packets do not matter. The tests let two phones play over a simulated network with delays, losses and interruptions.

## Credits

The font [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P), SIL Open Font License 1.1. The two-player mode uses [Trystero](https://github.com/dmotz/trystero) and [uqr](https://github.com/unjs/uqr), both MIT License. The build contains the license texts in `licenses/`.
