// SwissGolf – languages (English / German).
// The game is written in English. When German is chosen, every piece of text that appears on the page is translated on the
// fly: a MutationObserver looks at each new or changed text node and swaps it for its German version (exact phrases from
// DE, or the patterns in DE_RX for text with numbers / names in it). Switching back restores the original English.
'use strict';

const I18N = (() => {
  let lang = (() => { try { return localStorage.getItem('swissgolf.lang') || 'en'; } catch (e) { return 'en'; } })();
  const TEE = { white: 'weiss', yellow: 'gelb', blue: 'blau', red: 'rot' };
  const PINP = { front: 'vorne', middle: 'Mitte', back: 'hinten' };
  const FLAG = { red: 'rote', yellow: 'gelbe', blue: 'blaue' };

  const DE = {
    // front page
    'Real Swiss golf courses – real terrain, real trees.': 'Echte Schweizer Golfplätze – echtes Gelände, echte Bäume.',
    'Load game': 'Spiel laden', 'Courses': 'Plätze', 'Controls': 'Steuerung', 'Settings': 'Einstellungen',
    'One computer': 'Ein Computer', 'Alone or taking turns, 1–4 players': 'Allein oder abwechselnd, 1–4 Spieler', 'Wi-Fi game': 'WLAN-Spiel', 'Everybody on their own computer': 'Jeder am eigenen Computer', 'New round: choose a course': 'Neue Runde: Platz wählen',
    '← All courses': '← Alle Plätze', 'New round': 'Neue Runde', 'Players': 'Spieler',
    '+ Add player': '+ Spieler hinzufügen', 'Start at': 'Start bei', 'Weather': 'Wetter', 'Wind': 'Wind', 'Time of day': 'Tageszeit', 'Tee time': 'Abschlagzeit', 'replay this shot · no penalty': 'Schlag wiederholen · ohne Strafe', 'No mulligan – play on': 'Kein Mulligan – weiterspielen', 'Replay this shot without penalty': 'Diesen Schlag ohne Strafe wiederholen', 'level': 'eben', 'Choose a club': 'Schläger wählen', 'B · mouse wheel': 'B · Mausrad', '★ recommended · carry distance': '★ empfohlen · Carry-Distanz', ' recommended · carry distance': ' empfohlen · Carry-Distanz', 'Drag the hands to set the time': 'Zeiger ziehen, um die Zeit zu stellen', 'Done': 'Fertig',
    'Tee off': 'Abschlagen', 'Load course & tee off': 'Platz laden & abschlagen', 'Loading course…': 'Platz wird geladen…',
    'Sound': 'Ton', 'On': 'Ein', 'Off': 'Aus', 'Off (faster)': 'Aus (schneller)', 'Shadows': 'Schatten', 'Detailed trees up to': 'Detaillierte Bäume bis',
    'Help hints': 'Hilfe-Hinweise', 'Show which keys to press during the game': 'Zeigt während des Spiels, welche Tasten zu drücken sind',
    'Tall grass & flowers': 'Hohes Gras & Blumen', 'Some': 'Etwas', 'Full': 'Voll', 'Language': 'Sprache',
    'Graphics changes take effect after reloading the page.': 'Grafik-Änderungen wirken nach dem Neuladen der Seite.',
    'Sunny': 'Sonnig', 'Fair': 'Heiter', 'Cloudy': 'Bewölkt', 'Overcast': 'Bedeckt', 'Fog': 'Nebel', 'Rain': 'Regen',
    'No wind': 'Kein Wind', 'Medium': 'Mittel', 'Strong': 'Stark', 'Morning': 'Morgen', 'Midday': 'Mittag', 'Evening': 'Abend',
    'White': 'Weiss', 'Yellow': 'Gelb', 'Blue': 'Blau', 'Red': 'Rot', 'Purple': 'Violett', 'Green': 'Grün', 'Orange': 'Orange',
    'holes': 'Löcher', 'Best': 'Bestes', 'Your course here': 'Dein Platz hier', 'Ready': 'Bereit',
    'Continue round': 'Runde fortsetzen', 'Delete': 'Löschen', 'No holes completed yet': 'Noch kein Loch beendet',
    'Male': 'Mann', 'Female': 'Frau', 'Player': 'Spieler',
    // p13 club length
    'Adjust club length': 'Schlägerlänge anpassen', 'Club distances': 'Schlägerdistanzen', 'm carry': 'm Carry',
    'Enter how far this player carries one club (in metres). All other clubs except the putter are adjusted by the same percentage.': 'Gib ein, wie weit dieser Spieler einen Schläger trägt (Carry in Metern). Alle anderen Schläger ausser dem Putter werden um denselben Prozentsatz angepasst.',
    'of the default distances': 'der Standarddistanzen', 'Club': 'Schläger', 'Default': 'Standard', 'Yours': 'Deine', 'Reset': 'Zurücksetzen', 'Cancel': 'Abbrechen', 'Save': 'Speichern',
    // HUD
    'Stroke': 'Schlag', 'To pin': 'Zur Fahne', 'Lie': 'Lage', 'Pin': 'Fahne', 'Round': 'Runde', 'Clubs': 'Schläger',
    'click to choose': 'zum Wählen klicken', 'recommended': 'empfohlen', 'SWING': 'SCHLAG', 'from': 'aus',
    'Rough': 'Rough', 'Semi-rough': 'Semi-Rough', 'Fairway': 'Fairway', 'Fringe': 'Vorgrün', 'Tee': 'Abschlag', 'Bunker': 'Bunker',
    'Water': 'Wasser', 'Cart path': 'Cartweg', 'Deep rough': 'Tiefes Rough', 'Road': 'Strasse', 'Building': 'Gebäude', 'Woods': 'Wald',
    'Driving range': 'Driving Range', 'running': 'rennt',
    // dropping a ball
    'Drop the ball': 'Ball droppen', 'Step into the marked area to drop the ball': 'Tritt in den markierten Bereich, um den Ball zu droppen', 'Dropping area': 'Dropzone',
    'Not here': 'Nicht hier', 'the ball has to be dropped inside the marked area': 'der Ball muss im markierten Bereich gedroppt werden',
    'Rolled out of the area': 'Aus dem Bereich gerollt', 'drop the ball once more': 'droppe den Ball noch einmal', 'Ball in play': 'Ball im Spiel',
    'Rolled out again': 'Wieder hinausgerollt', 'the ball is placed where it landed': 'der Ball wird dort hingelegt, wo er aufkam',
    // action bar
    'Address the ball': 'Ball ansprechen', 'Read the green': 'Grün lesen', 'Hide the slope': 'Gefälle ausblenden',
    'Get in the golf cart': 'In den Golfwagen steigen', 'Drive and steer': 'Fahren und lenken', 'Get out': 'Aussteigen', 'Brake': 'Bremsen',
    'Change view': 'Ansicht wechseln', 'Look around': 'Umschauen', 'Drag to aim': 'Ziehen zum Zielen', 'Step away': 'Zurücktreten',
    'Hold to fast-forward': 'Halten zum Vorspulen', 'Walk': 'Gehen', 'Hold to run': 'Halten zum Rennen',
    'Get 10 balls from the machine': '10 Bälle aus dem Automaten holen', 'Get a practice ball': 'Einen Übungsball holen',
    'Drop the ball here': 'Ball hier fallen lassen', 'Address the practice ball': 'Übungsball ansprechen', 'Pick it up': 'Aufheben',
    'then SPACE for your ball': 'dann LEERTASTE für deinen Ball', 'then E for the cart': 'dann E für den Golfwagen',
    'SPACE': 'LEERTASTE',
    // cards, menus
    'Paused': 'Pause', 'Resume': 'Weiter', 'Save game': 'Spiel speichern', 'Restart hole': 'Loch neu starten', 'Scorecard': 'Scorekarte',
    'Main menu': 'Hauptmenü', 'Back': 'Zurück', 'Got it': 'Verstanden', 'Close': 'Schliessen', 'Replay this hole': 'Dieses Loch wiederholen',
    'Play another round': 'Noch eine Runde', 'Yes, restart': 'Ja, neu starten', 'Cancel': 'Abbrechen', 'Round complete!': 'Runde beendet!',
    'No holes played yet': 'Noch kein Loch gespielt', 'Hole': 'Loch', 'Par': 'Par', 'Tot': 'Total', 'Score': 'Score',
    'Hole in one!': 'Hole-in-one!', 'Albatross': 'Albatros', 'Eagle': 'Eagle', 'Birdie': 'Birdie', 'Bogey': 'Bogey',
    'Double bogey': 'Doppel-Bogey', 'Triple bogey': 'Triple-Bogey', 'Penalty area': 'Penalty Area', 'Out of bounds': 'Aus (Out of bounds)',
    'Stroke and distance': 'Schlag und Distanz', 'Replay from the previous spot': 'Von der vorherigen Stelle nochmals spielen',
    'Drop back on the line': 'Auf der Linie zurück droppen', 'Back-on-the-line relief': 'Erleichterung auf der Linie zurück',
    'Lateral drop': 'Seitlich droppen', 'Lateral relief': 'Seitliche Erleichterung', 'Drop on the fairway (Local Rule E-5)': 'Auf dem Fairway droppen (Platzregel E-5)',
    'Local Rule E-5': 'Platzregel E-5', 'Round': 'Runde', 'Longest drive': 'Längster Drive', 'Fairways hit': 'Fairways getroffen',
    'Putts': 'Putts', 'Penalty strokes': 'Strafschläge', 'Best hole': 'Bestes Loch', 'holed out': 'eingelocht',
    // messages
    'Touch controls': 'Touch-Steuerung', 'Auto (touch screens)': 'Auto (Touchscreens)', 'Walk – push to the rim to run': 'Gehen – bis zum Rand schieben zum Rennen',
    'Drag to turn': 'Ziehen zum Drehen', 'Drive with the joystick · tap E to get out': 'Mit dem Joystick fahren · E antippen zum Aussteigen',
    'Hop in!': 'Einsteigen!', 'Drive with the arrow keys · E to get out': 'Mit den Pfeiltasten fahren · E zum Aussteigen',
    'Sit on the bench': 'Auf die Bank setzen', 'Stand up': 'Aufstehen', 'The bench is full': 'Die Bank ist besetzt', 'Have a seat': 'Nimm Platz', 'E to stand up': 'E zum Aufstehen',
    'The cart is full': 'Der Golfwagen ist voll', 'Stop the cart first': 'Zuerst anhalten', 'Set the strength first': 'Zuerst die Stärke einstellen',
    'drag the lever on the half circle': 'den Hebel auf dem Halbkreis ziehen', 'Splash!': 'Platsch!', 'Penalty area – choose your relief': 'Penalty Area – wähle deine Erleichterung',
    'choose how to continue': 'wähle, wie es weitergeht', 'In the hole!': 'Eingelocht!', 'Put the balls down first': 'Zuerst die Bälle abstellen',
    'press E': 'E drücken', 'This is not your ball': 'Das ist nicht dein Ball', 'Out of breath!': 'Ausser Atem!', 'Walk a bit to recover': 'Ein Stück gehen, um dich zu erholen',
    'Ball dropped': 'Ball fallen gelassen', 'Space – hit it · E – pick it up': 'Leertaste – schlagen · E – aufheben', '10 balls': '10 Bälle',
    'walk to a free tee and press E': 'geh zu einem freien Abschlag und drücke E', 'A practice ball': 'Ein Übungsball',
    'press E anywhere to drop it (on the putting green for putting)': 'E drücken, um ihn irgendwo fallen zu lassen (auf dem Putting-Grün zum Putten)',
    'Balls on the tee': 'Bälle auf dem Abschlag', 'Space – hit': 'Leertaste – schlagen', 'practice shot – does not count': 'Übungsschlag – zählt nicht',
    'the ball is back in your hand – pick a new spot and press E': 'der Ball ist wieder in deiner Hand – neue Stelle wählen und E drücken',
    'Ball lost': 'Ball verloren', 'get a new one at the machine': 'hol einen neuen am Automaten', 'In the water': 'Im Wasser',
    'Green reading': 'Grün lesen', 'available when your ball is on or close to the green': 'verfügbar, wenn dein Ball auf oder nahe am Grün liegt',
    'Wait until the shot is over': 'Warte, bis der Schlag vorbei ist', 'Wait until the ball has stopped': 'Warte, bis der Ball liegt',
    'Welcome back': 'Willkommen zurück', 'Could not save – browser storage is full or blocked': 'Speichern nicht möglich – Browserspeicher voll oder gesperrt',
    'Ready to tee off': 'Bereit zum Abschlag',
    'Fahrweid, Weiningen ZH · Switzerland': 'Fahrweid, Weiningen ZH · Schweiz', 'Les Bois, Franches-Montagnes JU · Switzerland': 'Les Bois, Freiberge JU · Schweiz',
    'A compact 9-hole parkland course inside a bend of the Limmat: creeks and biotope ponds, tight tree lines along the river woods and the club house right by the 1st tee.':
      'Ein kompakter 9-Loch-Parkplatz in einer Schlaufe der Limmat: Bäche und Biotop-Teiche, enge Baumreihen am Auenwald und das Clubhaus direkt beim 1. Abschlag.',
    'An 18-hole par 72 on the high plateau of the Franches-Montagnes, about 1000 m above sea level: open pastures and spruce woods, a pond on the front nine – and the narrow-gauge railway to La Chaux-de-Fonds running right through the course.':
      'Ein 18-Loch-Platz, Par 72, auf der Hochebene der Freiberge, rund 1000 m über Meer: offene Weiden und Fichtenwälder, ein Teich auf den ersten neun Löchern – und die Schmalspurbahn nach La Chaux-de-Fonds mitten durch den Platz.',
    'Your ball is in the water. Choose a relief option – each costs ': 'Dein Ball ist im Wasser. Wähle eine Erleichterung – jede kostet ', 'one penalty stroke': 'einen Strafschlag',
    'Your ball is out of bounds. The Rules require ': 'Dein Ball ist im Aus. Die Regeln verlangen ', 'stroke and distance': 'Schlag und Distanz',
    ' (one penalty stroke, play again from where you hit). Many clubs also allow Model Local Rule E-5 for casual play: drop on the fairway for ': ' (ein Strafschlag, nochmals von dort spielen, wo du geschlagen hast). Viele Clubs erlauben für Freizeitrunden auch die Platzregel E-5: auf dem Fairway droppen für ',
    'two': 'zwei', ' penalty strokes.': ' Strafschläge.',
    'keep the crossing point between you and the hole · +1': 'Kreuzungspunkt zwischen dir und dem Loch halten · +1',
    'within two club-lengths of where it crossed, not nearer the hole · +1': 'innerhalb zweier Schlägerlängen vom Kreuzungspunkt, nicht näher zum Loch · +1',
    'near where it went out, not nearer the hole · +2': 'nahe der Stelle, wo er ins Aus ging, nicht näher zum Loch · +2',
    'stroke and distance · +1': 'Schlag und Distanz · +1', 'stroke and distance · +1 · you may tee it up again': 'Schlag und Distanz · +1 · du darfst wieder aufteen',
    'Red penalty area (Rule 17) – one penalty stroke': 'Rote Penalty Area (Regel 17) – ein Strafschlag', 'Rule 18.2 – stroke and distance': 'Regel 18.2 – Schlag und Distanz',
    'Swim back to the shore': 'Zurück ans Ufer schwimmen', 'Get out – the cart is broken': 'Aussteigen – der Golfwagen ist kaputt',
    'Crash!': 'Krach!', 'Crash! Mind the bridge': 'Krach! Pass auf die Brücke auf', 'the cart is badly dented – one more like that and it breaks down': 'der Golfwagen ist stark verbeult – noch so ein Zusammenstoss und er gibt den Geist auf',
    'The cart broke down!': 'Der Golfwagen ist kaputt!', 'smoke pours out – E to get out, from here you walk': 'es qualmt – E zum Aussteigen, ab hier geht es zu Fuss',
    'Splash! The cart is flooded': 'Platsch! Der Golfwagen ist abgesoffen', 'E to get out – you will have to swim back to the shore': 'E zum Aussteigen – du musst ans Ufer schwimmen',
    'E to get out and wade back to dry land': 'E zum Aussteigen und zurück ans Ufer waten', 'The cart is broken down': 'Der Golfwagen ist kaputt',
    "it drowned in the water – you'll have to walk": 'er ist im Wasser abgesoffen – du musst zu Fuss gehen', "too many crashes – you'll have to walk": 'zu viele Unfälle – du musst zu Fuss gehen',
    'The cart drowned – you have to walk': 'Der Golfwagen ist abgesoffen – du musst gehen', 'The cart is broken down – you have to walk': 'Der Golfwagen ist kaputt – du musst gehen',
    'Through the bunker!': 'Durch den Bunker!', 'deep ruts – somebody will have to rake that': 'tiefe Spuren – das muss jemand rechen',
    'Pick up the rake': 'Rechen aufnehmen', 'Rake the sand': 'Sand rechen', 'Put the rake down': 'Rechen hinlegen', 'Raking…': 'Am Rechen…',
    'Rake in hand': 'Rechen in der Hand', 'R – rake the sand · E – put it down': 'R – Sand rechen · E – hinlegen', 'Rake put down': 'Rechen hingelegt',
    'Pick up your putter': 'Putter aufheben', 'Pick up your club': 'Schläger aufheben', 'Picking up the club…': 'Schläger wird aufgehoben…',
    'Pick up your putter first': 'Zuerst den Putter aufheben', 'Pick up your club first': 'Zuerst den Schläger aufheben', 'you threw it away – press E next to it': 'du hast ihn weggeworfen – drücke E daneben',
    'Pick up your putter again': 'Heb deinen Putter wieder auf', 'Pick up your club again': 'Heb deinen Schläger wieder auf', 'press E next to it': 'drücke E daneben',
    'You wave': 'Du winkst', 'You duck': 'Du duckst dich',
    'Fix the divot': 'Divot ausbessern', 'Fix the pitch mark': 'Pitchmarke ausbessern', 'Fixing the turf…': 'Am Ausbessern…', 'Divot fixed': 'Divot ausgebessert', 'Pitch mark fixed': 'Pitchmarke ausgebessert', 'Not enough room here': 'Hier ist zu wenig Platz',
    'Pick up the rake first': 'Zuerst den Rechen aufnehmen', 'Put the rake down first': 'Zuerst den Rechen hinlegen',
    'On the green!': 'Auf dem Grün!', 'the greenkeeper will not be pleased – the tracks stay': 'der Greenkeeper wird nicht erfreut sein – die Spuren bleiben',
    'Keep the cart out of the bunker': 'Den Golfwagen aus dem Bunker halten',
    'on the tee': 'auf dem Abschlag',
    // playing over Wi-Fi
    'Saved rounds': 'Gespeicherte Runden', 'Continue': 'Weiterspielen', 'Delete?': 'Löschen?', 'Continue a saved round': 'Gespeicherte Runde weiterspielen',
    'is here': 'ist da', "That's me": 'Das bin ich', 'Which player are you?': 'Welcher Spieler bist du?', 'Start a new round instead': 'Stattdessen eine neue Runde starten',
    'Those who are not here wait until they join. You can play a shot for them when it is their turn.': 'Wer fehlt, wartet, bis er oder sie dazukommt. Ist jemand davon an der Reihe, kannst du den Schlag spielen.',
    'Waiting for the host to continue the round…': 'Warte, bis der Gastgeber die Runde fortsetzt…',
    'Take your place again:': 'Nimm deinen Platz wieder ein:', 'Nobody is missing. Wait until the round is over.': 'Es fehlt niemand. Warte, bis die Runde vorbei ist.',
    'It stays saved, so you can continue it later.': 'Sie bleibt gespeichert, du kannst sie später weiterspielen.',
    'The host program was restarted. The host can continue the round under “Saved rounds”.': 'Das Gastgeber-Programm wurde neu gestartet. Der Gastgeber kann die Runde unter «Gespeicherte Runden» fortsetzen.',
    'Round saved': 'Runde gespeichert', 'Could not save the round on the host computer': 'Die Runde konnte auf dem Gastgeber-Computer nicht gespeichert werden',
    'on the host computer, by itself after every turn · continue it under “Wi-Fi game”': 'auf dem Gastgeber-Computer, automatisch nach jedem Schlag · weiter unter «WLAN-Spiel»',
    "on the host's computer, by itself after every turn · continue it under “Wi-Fi game”": 'auf dem Gastgeber-Computer, automatisch nach jedem Schlag · weiter unter «WLAN-Spiel»',
    'Connecting…': 'Verbinde…',
    'Join the game': 'Mitspielen',
    'Join': 'Mitspielen',
    'Nobody has joined yet.': 'Noch ist niemand dabei.',
    'you': 'du',
    'host': 'Gastgeber',
    'Two players on the same cart share it.': 'Zwei Spieler auf demselben Golfwagen teilen ihn sich.',
    'away': 'weg',
    'A round is being played': 'Es läuft eine Runde',
    'Back to the round': 'Zurück zur Runde',
    'End the round for everybody': 'Runde für alle beenden',
    'Press again to end the round': 'Nochmals drücken, um die Runde zu beenden',
    'Your player': 'Dein Spieler',
    'Course': 'Platz',
    'Waiting for players…': 'Warte auf Mitspieler…',
    'Leave': 'Verlassen',
    'Waiting for the host to tee off…': 'Warte, bis der Gastgeber startet…',
    'Other computers open this address': 'Andere Computer öffnen diese Adresse',
    'In any browser on the same Wi-Fi. There is nothing to install.': 'In einem beliebigen Browser im selben WLAN. Es muss nichts installiert werden.',
    'No connection to the host computer – trying again…': 'Keine Verbindung zum Gastgeber-Computer – neuer Versuch…',
    'The game is full – four players at most.': 'Das Spiel ist voll – höchstens vier Spieler.',
    'A round is being played. Wait until it is over, or enter the name you had to take your place again.': 'Es läuft eine Runde. Warte, bis sie vorbei ist, oder gib deinen bisherigen Namen ein, um deinen Platz wieder einzunehmen.',
    'This game is open in another tab.': 'Dieses Spiel ist in einem anderen Tab offen.',
    'Up to four people play together, each on their own computer in the same Wi-Fi. One computer is the host:': 'Bis zu vier Personen spielen zusammen, jede an ihrem eigenen Computer im selben WLAN. Ein Computer ist der Gastgeber:',
    'On this web page only “One computer” works. For a Wi-Fi game, one of you downloads the game and hosts it.': 'Auf dieser Webseite geht nur «Ein Computer». Für ein WLAN-Spiel lädt jemand von euch das Spiel herunter und ist Gastgeber.',
    'Download the game': 'Das Spiel herunterladen', 'on the host computer (Mac, Windows or Linux) and unpack it.': 'auf dem Gastgeber-Computer (Mac, Windows oder Linux) und entpacken.',
    'If macOS blocks the file the first time, allow it in System Settings → Privacy & Security → Open Anyway.': 'Falls macOS die Datei beim ersten Mal blockiert: in den Systemeinstellungen unter «Datenschutz & Sicherheit» mit «Dennoch öffnen» erlauben.',
    'In the SwissGolf folder on the host computer, double-click': 'Im SwissGolf-Ordner auf dem Gastgeber-Computer doppelklicken:',
    '(Mac, Linux) or': '(Mac, Linux) oder', '(Windows). The game opens in the browser.': '(Windows). Das Spiel öffnet sich im Browser.',
    'If Windows asks about the firewall, click “Allow access”, otherwise the others cannot connect.': 'Falls Windows wegen der Firewall fragt: «Zugriff zulassen» anklicken, sonst können sich die anderen nicht verbinden.',
    'The others open the address it shows in their browser. They need no files and no internet.': 'Die anderen öffnen die angezeigte Adresse in ihrem Browser. Sie brauchen keine Dateien und kein Internet.',
    'Everybody picks a name, and the host tees off.': 'Alle wählen einen Namen, und der Gastgeber startet.',
    'The host computer has to stay on during the round. Some guest and office networks do not let computers reach each other; a phone hotspot works as well.': 'Der Gastgeber-Computer muss während der Runde eingeschaltet bleiben. In manchen Gäste- und Firmennetzen erreichen sich die Computer nicht; ein Handy-Hotspot geht auch.',
    'Your turn!': 'Du bist dran!',
    'You play this shot for them': 'Du spielst diesen Schlag', 'left the game – press T to play this shot for them': 'hat das Spiel verlassen – drücke T, um diesen Schlag zu spielen',
    'left the game': 'hat das Spiel verlassen', 'Play this shot for them': 'Diesen Schlag spielen', 'is back in the game': 'ist wieder dabei',
    'left the game – their player waits until they are back': 'hat das Spiel verlassen – die Figur wartet, bis er oder sie zurück ist',
    'The turns change by themselves': 'Es wird automatisch gewechselt',
    'the ball farthest from the hole is next': 'der Ball, der am weitesten vom Loch liegt, ist als Nächstes dran',
    'Only the host can change this': 'Das kann nur der Gastgeber ändern',
    'Jump to your ball': 'Direkt zu deinem Ball', 'Jump to the tee': 'Direkt zum Abschlag',
    'Your turn': 'Du bist dran', 'The host plays for you': 'Der Gastgeber spielt für dich', 'The host plays this shot for you': 'Der Gastgeber spielt diesen Schlag für dich',
    'watch': 'zuschauen', 'back to your player': 'zurück zu deinem Spieler', 'Back to your player': 'Zurück zu deinem Spieler', 'is playing': 'spielt', 'is next · on the tee': 'ist dran · auf dem Abschlag',
    'wait until it is yours': 'warte, bis du dran bist', 'is about to hit – you step aside': 'schlägt gleich – du gehst zur Seite',
    'Wait until the cart stops': 'Warte, bis der Golfwagen steht', 'You drive now': 'Jetzt fährst du', 'Hop in!': 'Einsteigen!', 'E to get out when the cart has stopped': 'E zum Aussteigen, wenn der Golfwagen steht',
    'drives': 'fährt', 'rides along with you': 'fährt bei dir mit',
    'Jump to the dropping area': 'Direkt zur Dropzone',
    // controls overlay
    'Walking': 'Gehen', 'Shot': 'Schlag', 'Golf cart': 'Golfwagen', 'Game': 'Spiel',
  };
  const DE_RX = [
    [/^Waiting for (.+) to load the course…$/, 'Warte, bis $1 den Platz geladen hat…'],
    [/^(.+) is playing · on the tee$/, '$1 spielt · auf dem Abschlag'], [/^(.+) is playing · (.+) to the pin$/, '$1 spielt · $2 zur Fahne'], [/^(.+) is playing for (.+)$/, '$1 spielt für $2'],
    [/^Hole (\d+)$/, 'Loch $1'], [/^Hole (\d+) · Par (\d+)$/, 'Loch $1 · Par $2'], [/^Hole (\d+) tee: $/, 'Abschlag Loch $1: '], [/^Your ball: $/, 'Dein Ball: '],
    [/^(\d+) m · (\w+) tee$/, (m, a, b) => `${a} m · Abschlag ${TEE[b] || b}`],
    [/^(front|middle|back), (red|yellow|blue) flag$/, (m, a, b) => `${PINP[a]}, ${FLAG[b]} Fahne`],
    [/^Walk \/ drive to hole (\d+)$/, 'Zu Loch $1 gehen / fahren'], [/^Jump to hole (\d+)$/, 'Direkt zu Loch $1'], [/^Restart hole (\d+)\?$/, 'Loch $1 neu starten?'],
    [/^Hole (\d+) complete$/, 'Loch $1 beendet'], [/^Hole (\d+) · (\d+) strokes? · Par (\d+)$/, 'Loch $1 · $2 Schläge · Par $3'],
    [/^(\d+) m from the (\w+) tee · wind ([\d.]+) m\/s$/, (m, a, b, c) => `${a} m vom ${TEE[b] || b}en Abschlag · Wind ${c} m/s`],
    [/^Make your way to the (\w+) tee – follow the yellow light$/, (m, a) => `Geh zum ${TEE[a] || a}en Abschlag – folge dem gelben Licht`],
    [/^from (N|NE|E|SE|S|SW|W|NW)$/, (m, a) => 'aus ' + a.replace(/E/g, 'O')], [/^(White|Yellow|Blue|Red) tee · (.+)$/, (m, a, b) => `Abschlag ${TEE[a.toLowerCase()]} · ${b}`],
    [/^(\d) Wood$/, 'Holz $1'], [/^(\d) Iron$/, 'Eisen $1'], [/^(\d) Hybrid$/, 'Hybrid $1'],
    [/^Address the practice ball \((\d+) left\)$/, 'Übungsball ansprechen (noch $1)'], [/^Put the balls on this tee \((\d+)\)$/, 'Bälle auf diesen Abschlag legen ($1)'],
    [/^Pick up the basket \((\d+) balls\)$/, 'Korb aufheben ($1 Bälle)'], [/^Put down the ball( first| anywhere)?$/, (m, a) => 'Ball abstellen' + (a === ' first' ? ' (zuerst)' : a ? ' (überall)' : '')],
    [/^Put down the basket \((\d+) balls\)( first| anywhere)?$/, (m, n, a) => `Korb abstellen (${n} Bälle)` + (a === ' first' ? ' (zuerst)' : a ? ' (überall)' : '')],
    [/^Not your ball – it belongs to (.+)$/, 'Nicht dein Ball – er gehört $1'], [/^That's cart (\d+) – your clubs are on cart (\d+)$/, 'Das ist Golfwagen $1 – deine Schläger sind auf Golfwagen $2'],
    [/^That's cart (\d+)$/, 'Das ist Golfwagen $1'], [/^your clubs are on cart (\d+)$/, 'deine Schläger sind auf Golfwagen $1'],
    [/^is next · (.+) to the pin$/, 'ist dran · $1 zur Fahne'], [/^Wait – (.+) is next to hit$/, 'Warte – $1 schlägt als Nächstes'], [/^It's (.+)'s turn$/, '$1 ist dran'],
    [/^Sit next to (.+)$/, 'Neben $1 setzen'], [/^You sit next to (.+)$/, 'Du sitzt neben $1'],
    [/^Ride with (.+)$/, 'Bei $1 mitfahren'], [/^You ride with (.+)$/, 'Du fährst bei $1 mit'], [/^(.+) is driving$/, '$1 fährt'],
    [/^Cart (\d+) · (.+?)( \(full\))?$/, (m, a, n, b) => `Golfwagen ${a} · ${n}${b ? ' (voll)' : ''}`],
    [/^Cart (\d+)( \(full\))?$/, (m, a, b) => `Golfwagen ${a}${b ? ' (voll)' : ''}`],
    [/^(.+) after (\d+) holes?$/, '$1 nach $2 Loch'], [/^Leader: $/, 'Führung: '], [/^Tied lead: $/, 'Geteilte Führung: '],
    [/^ · (\w+) tees$/, (m, a) => ` · Abschläge ${TEE[a] || a}`], [/^Carry (.+) · Total (.+)$/, 'Carry $1 · Total $2'],
    [/^(\d+) penalty strokes? · drop a new ball in the marked area$/, '$1 Strafschlag/-schläge · droppe einen neuen Ball im markierten Bereich'],
    [/^(\d+) penalty strokes? · you play your (.+) shot$/, '$1 Strafschlag/-schläge · du spielst deinen $2 Schlag'],
    [/^(\d+) balls · E to pick it up again$/, '$1 Bälle · E zum Wiederaufheben'], [/^Basket put down$/, 'Korb abgestellt'],
    [/^(.+) has holed out$/, '$1 hat eingelocht'], [/^(\d+) strokes on this hole$/, '$1 Schläge auf diesem Loch'], [/^(.+) to the pin$/, '$1 zur Fahne'],
    [/^ – in the hole!$/, ' – eingelocht!'], [/^(.+) · (\d+) strokes?$/, '$1 · $2 Schläge'], [/^holed out in (\d+)$/, 'eingelocht mit $1'],
    [/^(\d+) strokes, (\d+) holes?$/, '$1 Schläge, $2 Loch'], [/^Loading (.+)$/, 'Lade $1'], [/^Saved (.+)$/, 'Gespeichert $1'],
    [/^Play this shot for (.+)$/, 'Diesen Schlag für $1 spielen'], [/^(\d+) strokes? played$/, '$1 Schlag/Schläge gespielt'], [/^Game saved$/, 'Spiel gespeichert'], [/^Hole (\d+) · continue any time under “One computer” on the start page$/, 'Loch $1 · jederzeit unter «Ein Computer» auf der Startseite weiterspielen'],
  ];
  const deVals = new Set(Object.values(DE));
  function tr(s) {
    if (lang !== 'de') return s;
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), core = m[2];
    if (!core) return s;
    let out = DE[core];
    if (out === undefined) for (const [rx, rep] of DE_RX) if (rx.test(core)) { out = core.replace(rx, rep); break; }
    return out === undefined ? s : m[1] + out + m[3];
  }
  // translate a text node in place, remembering its English original
  const orig = new WeakMap();
  function doNode(n) {
    const p = n.parentNode; if (!p || p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE' || p.nodeName === 'TEXTAREA') return;
    const cur = n.data, o = orig.get(n);
    if (o && o.out === cur) return;                       // our own translation
    const en = o && lang === 'en' && o.out === cur ? o.en : cur;
    const out = tr(en);
    if (out !== cur) { orig.set(n, { en, out }); n.data = out; } else if (o) orig.delete(n);
  }
  function walk(root) {
    if (root.nodeType === 3) { doNode(root); return; }
    const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = it.nextNode())) doNode(n);
    if (root.querySelectorAll) for (const e of root.querySelectorAll('[title]')) {
      const en = e.dataset.enTitle || e.title; e.dataset.enTitle = en; e.title = lang === 'de' ? (DE[en] || en) : en;
    }
  }
  function restore(root) {
    const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
    while ((n = it.nextNode())) { const o = orig.get(n); if (o && o.out === n.data) { n.data = o.en; orig.delete(n); } }
    for (const e of root.querySelectorAll('[data-en-title]')) e.title = e.dataset.enTitle;
  }
  let obs = null;
  function start() {
    if (obs) return;
    obs = new MutationObserver(list => {
      if (lang !== 'de') return;
      for (const m of list) {
        if (m.type === 'characterData') doNode(m.target);
        else for (const n of m.addedNodes) walk(n);
      }
    });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true });
    if (lang === 'de') walk(document.body);
    document.documentElement.lang = lang;
  }
  function set(l) {
    if (l === lang) return; lang = l;
    try { localStorage.setItem('swissgolf.lang', l); } catch (e) { }
    document.documentElement.lang = l;
    if (l === 'de') walk(document.body); else restore(document.body);
    dispatchEvent(new Event('langchange'));
  }
  return { get lang() { return lang; }, set, start, tr };
})();
const L = s => I18N.tr(s);
