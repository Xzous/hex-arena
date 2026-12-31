# Wolves at camp

A 3D werewolf party game. Everyone plays on their own phone around the same campfire.

**Play:** https://xzous.github.io/hex-arena/wolves/

One person taps **Start a camp**. Friends scan the QR code or type the five-letter code. 4 to 16 seats, and bots can fill the empty ones. The phones need a little signal to talk to each other. With no signal, `one-phone.html` is a pass-the-phone version that works offline once it has been opened.

Roles only show while you hold a button, and at night every phone shows the same screen. Votes list who voted for whom. Players who are out can see every role, so they keep it to themselves.

## How it is built

- `scene.js`: the 3D camp, characters, camera and short films (three.js)
- `rules.js`: the game itself, run only by the host's phone, which sends each player just what they may know
- `net.js`: links the phones through free public MQTT relays; messages are encrypted with a key made from the room code
- `main.js`, `sound.js`, `style.css`: interface and sound

## Credits

- Heroes and werewolf: concept art and 3D models generated with Higgsfield AI, fitted to the KayKit skeleton in Blender
- Animations and props: [KayKit](https://kaylousberg.com) Adventurers and Halloween Bits by Kay Lousberg, CC0. Textures resized.
- [three.js](https://threejs.org), MIT (`three.LICENSE.txt`). QR codes by qrcode-generator, Kazuhiko Arase, MIT.
