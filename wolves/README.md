# Wolves at camp

A 3D werewolf party game. Everyone plays on their own phone around the same campfire.

**Play:** https://xzous.github.io/hex-arena/wolves/

One person taps **Start a camp**. Friends scan the QR code or type the five-letter code. 4 to 16 seats, and bots can fill the empty ones. The phones need a little signal to talk to each other. With no signal, `one-phone.html` is a pass-the-phone version that works offline once it has been opened.

Roles only show while you hold a button, votes list who voted for whom, and players who are out keep talking because they never see anyone's role.

## How it is built

- `scene.js`: the 3D camp, characters, camera and short films (three.js)
- `rules.js`: the game itself, run only by the host's phone, which sends each player just what they may know
- `net.js`: links the phones through free public MQTT relays; messages are encrypted with a key made from the room code
- `main.js`, `sound.js`, `style.css`: interface and sound

## Credits

- Characters and props: [KayKit](https://kaylousberg.com) Adventurers and Halloween Bits by Kay Lousberg, CC0. Textures resized.
- Wolf: Fox from the Khronos glTF Sample Assets. Model by PixelMannen (CC0), rigging and animation by tomkranis ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Recolored to look like a wolf.
- [three.js](https://threejs.org), MIT (`three.LICENSE.txt`). QR codes by qrcode-generator, Kazuhiko Arase, MIT.
