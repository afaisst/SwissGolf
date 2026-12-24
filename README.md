# SwissGolf

![SwissGolf – morning tee shot on hole 1 in Unterengstringen](docs/header.jpg)

**A realistic golf game on real Swiss golf courses**, built from swisstopo terrain and lidar trees and OpenStreetMap
course data, running entirely in the browser (three.js, no build step, no server – it even works straight from
`file://`).

**▶ Play online: [afaisst.github.io/SwissGolf](https://afaisst.github.io/SwissGolf/)** – or open `index.html` locally.

> **Online, only the *One computer* mode works** (alone, or taking turns). For a *Wi-Fi game* one of you has to
> [host it on their own computer](#wi-fi-game-everybody-on-their-own-computer), because GitHub only delivers files and cannot pass
> messages between players.

## Courses

| Course | Holes | Par | Notes |
| --- | --- | --- | --- |
| **Golfclub Unterengstringen** (ZH) | 9 | 35 | club house with restaurant terrace, driving range, practice putting green |
| **Golf Les Bois** (Franches-Montagnes, JU) | 18 | 72 | high Jura spruce forest, a narrow-gauge railway crossing the course |

Terrain is swissALTI3D (0.5 m), every tree is a real tree from swissSURFACE3D, and greens, fairways, bunkers,
water, paths and buildings come from OpenStreetMap.

## Game play

- **1 – 4 players**, on one computer (hot seat) or each on their own over Wi-Fi (see below). Every player picks a name (printed on the back of the shirt), a colour, male or
  female, the tees (men: white / yellow, women: blue / red) and a cart number – two players can share a cart.
- **Easy to pick up**: a big help bar at the bottom always shows what you can do right now, with key and mouse
  icons – walk and run, address the ball, get in the cart, take balls at a machine, and so on.
- **Aim and swing with mouse or touch**: drag on the course to aim (a white arrow on the ground shows the line),
  click a club, drag the strength lever on the half circle (a yellow ring shows where the ball will land) and
  press **SWING**. It works the same on iPads and touch screens.
- **Realistic ball flight**: club speeds, launch, spin, drag and lift, wind and gusts, bounce and roll depending on
  the surface (green, fringe, fairway, rough, bunker, path …), trees that catch or deflect the ball, cups that lip out.
- **Rules of Golf**: penalty areas (Rule 17) with back-on-the-line, lateral and stroke-and-distance relief, out of
  bounds (Rule 18.2 / Model Local Rule E-5), honour on the tee, score card with statistics (fairways, putts,
  penalties, longest drive). After a hole you walk or drive on to the next tee, marked by a tall yellow light (or jump straight there).
- **Golf carts**: drive to your ball with a speedometer, first or third person view (with a rear-view mirror that turns on when you reverse, if you sit inside), look around freely. Crash
  into trees, buildings or a bridge and the cart gets dented – too many crashes and it breaks down in a cloud of
  smoke. Drive into a pond and it sinks into the water (deep water floods it; you climb out and wade or swim back).
  Driving over tees and greens leaves tyre tracks for the rest of the round, and bunkers get deep ruts in the sand.
- **Green reading**: arrows flow down the slope of the green.
- **Ball cam**: a TV-style inset follows the ball while the main view stays with the golfer.
- **Weather and light**: sunny, fair, cloudy, overcast, fog and rain, wind from any direction, drifting clouds,
  and **morning / midday / evening** with the sun in the right place – warm light and long shadows early and late.
- **A living course**: ducks on the ponds, Canada geese grazing in the rough (they walk off when you come close –
  and if you hit one with the ball, feathers fly), flocks of birds and red kites overhead, guests on the club
  house terrace who wave and greet you, reeds along the water, a bench by the 6th tee.
- **Bird song** from the trees around you: blackbird, great tit, chaffinch, chiffchaff, wood pigeon and red kite, most of
  them in the morning and evening, and a tawny owl after dark. They are silent in the rain.
- **Divots and pitch marks**: irons tear out turf and the ball leaves a dent where it lands. A badly mishit ball leaves a
  long gash and sends earth flying. The marks stay for the round.
- **Practice** (Unterengstringen): get a basket of 10 balls at the machine on the **driving range** and fill a tee,
  or take a ball to the **practice putting green** with its nine flags – drop it anywhere and putt. Practice shots
  never count.
- **Scenic mode**: the camera button (or `P`) hides every bit of text for clean screenshots.
- **English and German** (switch on the start page), **save / load** several rounds in the browser
  (saving the same round again replaces its entry).

<p>
  <img src="docs/gameplay.jpg" width="49%" alt="Addressing the ball: drag to aim, strength lever and SWING button">
  <img src="docs/cart.jpg" width="49%" alt="Driving the golf cart with the speedometer and the help bar">
</p>
<p>
  <img src="docs/range.jpg" width="49%" alt="Driving range tee">
  <img src="docs/wildlife.jpg" width="49%" alt="Canada geese grazing in the rough">
</p>
<p>
  <img src="docs/evening.jpg" width="49%" alt="Evening light with long shadows">
  <img src="docs/clubhouse.jpg" width="49%" alt="Restaurant terrace at the club house">
</p>

## Wi-Fi game: everybody on their own computer

Two to four people can play one round, each on their own computer in the same Wi-Fi.

This does not work on the online page. One of you hosts the game, on a Mac, Windows or Linux computer:

1. The host downloads the game (**Code → Download ZIP** on GitHub, or
   [this link](https://github.com/afaisst/SwissGolf/archive/refs/heads/main.zip)) and unpacks it
   (on Windows: right-click the ZIP file, **Extract All**). Nothing has to be installed.
2. The host double-clicks the start file in the unpacked folder: **`start_wifi_game.command`** on a Mac or **`start_wifi_game.bat`** on
   Windows. On Linux, run `perl multiplayer/host.pl` in a terminal there.
   The game opens in the browser and shows an address such as `http://192.168.1.20:8000`.
   - *Mac:* macOS may block the file the first time, because it was downloaded. Try to open it once, then go to
     **System Settings → Privacy & Security** and click **Open Anyway** ([Apple's instructions](https://support.apple.com/102445)).
   - *Windows:* if a blue "Windows protected your PC" window appears, click **More info → Run anyway**. When the firewall asks, click
     **Allow access** (for the kind of network you are in, private or public), otherwise the others cannot connect. This needs an
     administrator the first time. Computers managed by a company may not allow it.
3. The others open that address in their browser, on any computer in the same Wi-Fi. They need no files and no internet.
4. Everybody enters a name, picks a golf cart (two players on the same cart share it) and presses **Join**. The host picks the course and presses **Tee off**.

Everybody walks and drives at the same time. Only hitting goes in turns, the ball farthest from the hole first: the player who is
next is marked with an arrow and named at the top of the screen. `T` watches that player, `J` jumps straight to your ball. Any cart with a
free seat can be used: stop next to somebody and he can get in with `E`. The first one in drives, the other rides along.
After a hole everybody walks or drives on to the next tee (`J` jumps there); the card also offers to put all players there at once.
Weather, wind, time of day and restarting a hole are up to the host. If somebody closes the browser or the laptop, the pill
at the top says *left the game*, and their player waits until they come back to the same address. When it is their turn meanwhile, the
host can press **Play this shot for them** (`T`); nothing happens unless the host does. 

The host program saves the round after every turn, in `multiplayer/saved/` on the host computer (the last ten rounds are kept; a
finished round is removed). To continue, start the host program again: the host presses **Continue** under *Saved rounds*, everybody
who has the same name as before gets their player back (or presses **That's me**), and those who are missing wait in the same way until they join.
Scores, balls and carts are where they were.

If the others cannot open the address: check that all computers are in the same Wi-Fi, that the network lets computers reach each other
(guest and office networks often do not; a phone hotspot works), that no VPN is on, and that the Mac's firewall is not set to
"Block all incoming connections" (on Windows: that *Windows PowerShell* is allowed through the firewall).

## Controls

The help bar at the bottom of the screen shows the keys you need at every moment; this is the full list.

| | |
| --- | --- |
| **Walk** | `↑` `↓` walk · `←` `→` turn · hold `Shift` to run (watch your stamina) |
| **Address the ball** | `Space` right at your ball (`Space` again steps away) |
| **Aim** | press and drag left / right on the course (mouse, finger or pen), or `←` `→` (`Shift` = fine) |
| **Club** | click it in the club list, mouse wheel or `↑` `↓` |
| **Strength** | drag the lever on the half circle (or `+` `−`) – it starts at 0 % and stays where you leave it |
| **Swing** | click **SWING** (or `Enter`) |
| **Ball rolling** | hold `Space` to fast-forward |
| **Interact** `E` | get in / out of the cart, sit down on a bench (two seats) / stand up, take balls at a ball machine, fill a range tee, drop / pick up a practice ball, pick up / put down a bunker rake, pick up a club you threw away |
| **Rake** `R` | with a rake in hand: rake the sand smooth – footprints, pitch marks and cart ruts disappear |
| **Fix the turf** `R` | next to a divot or pitch mark: kneel down and close it with a repair tool |
| **Wave** `W`, **duck** `D` | hold the key to keep waving or stay down; also in the cart and on a bench, and the others see it over Wi-Fi |
| **Cart** | `↑` `↓` `←` `→` drive · `Space` brake · `V` first / third person · drag the mouse to look around · `C` look ahead |
| **Green** | `G` read the green |
| **Map** | `M` or the button in its corner: big map |
| **Game** | `N` sound · `P` scenic mode · `H` controls · `Esc` menu (save, restart the hole, settings, score card) |
| **Players** | `1` – `4` or click a player chip to switch · hover a chip for statistics |

**Emotions**: a putt holed from 3 m or more makes the golfer swing the fist over the head, any other one clench the fist. A putt missed
from 1 m or less sends the club flying (pick it up with `E` before the next shot), one that passes or stops within 10 cm of the
hole earns a slap on the hip, and after a mishit the golfer covers the eyes. The others see it over Wi-Fi.

**Touch screens** (tablets and phones – on automatically there, or switch it in Settings → Touch controls): push the
**ball in the circle** next to the map to walk (to the rim to run) and **drag** on the course to turn; in the cart the
same joystick is gas, brake / reverse and steering, and dragging looks around. The keys in the help bar (`Space`, `E`,
`R`, `G`, `V` …) can be tapped.

Settings (in the menu, also during a round): sound, touch controls, weather, wind, time of day, shadows, tall grass, and how far
detailed trees are drawn (150 m – 1 km). The language (EN / DE) is chosen at the top right of the start page.

## Project layout

```
index.html, css/, js/        the game (plain scripts, three.js r160 in lib/)
maps/courses.js              course registry
maps/<Course>/               course.js (holes, tees, par) + generated terrain.js, osm.js, trees.js
models/golfcart/             golf cart, converted to cart_model.js
multiplayer/host.pl, host.cs host program for playing over Wi-Fi, for Mac / Linux and for Windows (js/net.js: connection and lobby, js/netgame.js: the round)
tools/                       data builders (terrain, trees, cart) and model previews – not needed to play
```

Adding a course: put the swissALTI3D / swissSURFACE3D tiles in `maps/<Course>/topo/`, add `course.json` and
`course.js`, run `python3 tools/build_terrain.py maps/<Course>` and `python3 tools/build_trees.py maps/<Course>`,
fetch the OpenStreetMap data into `osm.js`, and register the course in `maps/courses.js`.

## Credits

- Terrain and trees © [swisstopo](https://www.swisstopo.admin.ch) (swissALTI3D, swissSURFACE3D)
- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL)
- 3D engine: [three.js](https://threejs.org) (MIT)
- Golf cart: “Golf Cart (various)” by [Ian Gibb](https://sketchfab.com/slyguy),
  [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) (see `models/golfcart/golf_cart_various/license.txt`)
- Golfer bodies adapted from [“slop-newyork”](https://github.com/mrdoob/slop-newyork/) by Mr.doob (MIT)
