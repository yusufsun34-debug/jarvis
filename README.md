# JARVIS

Ein Sprachinterface im Stil von Tony Starks JARVIS: ein großer, reagierender
HUD-Kern in der Mitte des Bildschirms, mit dem man spricht und dem man Ziele
gibt — zum Beispiel "Nenn mir die neuesten Nachrichten".

## Was ist drin

- **`web/`** — reines HTML/CSS/JavaScript (kein Build-Schritt, keine
  Abhängigkeiten). Nutzt die Web Speech API des Browsers für
  Spracherkennung und Sprachausgabe, sowie die Web Audio API, damit der
  Reaktor-Kern visuell auf die Lautstärke deiner Stimme reagiert.
- **`server/`** — ein abhängigkeitsfreier Node-Server, der die Oberfläche
  ausliefert und `/api/news` bereitstellt (ruft RSS-Feeds serverseitig ab,
  damit der Browser nicht an CORS scheitert).

## Starten

```bash
cd server
node server.js
```

Dann im Browser (am besten **Chrome** oder **Edge**, da diese die beste
Unterstützung für die Web Speech API haben) `http://localhost:3000` öffnen.

## Bedienung

- Auf den leuchtenden Kern tippen oder die **Leertaste** drücken, um eine
  Spracheingabe zu starten.
- **Dauerlauschen** aktiviert fortlaufendes Zuhören — JARVIS hört nach jeder
  Antwort automatisch wieder zu.
- **Stopp** bricht die aktuelle Sprachausgabe/-erkennung ab.

Beispielbefehle:

- „Nenn mir die neuesten Nachrichten"
- „Wie spät ist es"
- „Welches Datum haben wir heute"
- „Hallo Jarvis"

## Neue Fähigkeiten hinzufügen

Befehle werden in `web/commands.js` als kleine „Skills" definiert: ein
`test(text)`, das prüft ob eine Äußerung passt, und ein `run(text)`, das eine
`{ speak, lines? }`-Antwort liefert. Ein neuer Skill braucht keinen Eintrag
irgendwo sonst — einfach zum `SKILLS`-Array hinzufügen.

Braucht ein Skill einen serverseitigen Aufruf (z. B. wegen CORS oder eines
API-Keys), einen passenden Endpunkt in `server/server.js` ergänzen, so wie
`/api/news` es vormacht.

## Hinweise

- Die Spracherkennung (`SpeechRecognition`) läuft über den Browser und damit
  teils über einen Cloud-Dienst des Browser-Herstellers — sie funktioniert
  nur mit Internetverbindung und nur in Browsern, die die Web Speech API
  unterstützen (Chrome/Edge; Firefox/Safari nur eingeschränkt).
- Für Mikrofonzugriff außerhalb von `localhost` wird HTTPS benötigt.
