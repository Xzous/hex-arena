# Wolves at camp

A 3D werewolf party game. Everyone plays on their own phone around the same campfire.

**Play:** https://xzous.github.io/hex-arena/wolves/

One person taps **Start a camp**. Friends scan the QR code or type the five-letter code. 4 to 16 seats, and bots can fill the empty ones. The phones need a little signal to talk to each other. With no signal, `one-phone.html` is a pass-the-phone version that works offline once it has been opened.

Roles only show while you hold a button, and at night every phone shows the same screen. Votes list who voted for whom, and players who are out keep talking because they never see anyone's role. The Seer learns the answer in the morning, and only if they survive.

**First game** in the lobby keeps it simple: the Seer, a Healer or a Hunter, and no morning clues.

With 5 or more, each game opens with a question everyone answers by tapping a player; a few people secretly get a different one. Someone only leaves with votes from more than half of the living, with one quick final vote between the top names, and the first vote stays on screen. Each morning one player finds a small clue, and players who are out get one ghost vote and guess the wolf at night.

The automatic setup is tuned for 6 players: one wolf (a coin flip makes it the Shadow wolf), the Seer, one to three more special roles drawn in secret, and villagers. A second wolf joins at 8. Every game opens by day, so nobody is hurt before the first talk, and the Seer starts out knowing one player who isn't a wolf.

## How it is built

- `scene.js`: the 3D camp, characters, camera and short films (three.js)
- `rules.js`: the game itself, run only by the host's phone, which sends each player just what they may know
- `net.js`: links the phones through free public MQTT relays; messages are encrypted with a key made from the room code
- `main.js`, `sound.js`, `style.css`: interface and sound

## Credits

- Heroes and werewolf: concept art and 3D models generated with Higgsfield AI, fitted to the KayKit skeleton in Blender
- Animations and props: [KayKit](https://kaylousberg.com) Adventurers and Halloween Bits by Kay Lousberg, CC0. Textures resized.
- [three.js](https://threejs.org), MIT (`three.LICENSE.txt`). QR codes by qrcode-generator, Kazuhiko Arase, MIT.
