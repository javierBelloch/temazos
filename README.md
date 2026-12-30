# Temazos en el tiempo · Edición México

Juego musical para jugar en familia. La música suena en el ordenador (o la tele) y cada jugador juega desde su móvil: coloca canciones en su línea del tiempo según el año, adivina título y artista, apuesta y roba cartas.

## Cómo jugar

1. En el ordenador, abre la web y pulsa **Crear partida en esta pantalla**. Si puedes, conecta el ordenador a la tele y a un altavoz.
2. Cada jugador escanea el **código QR** con el móvil, o abre la web y escribe el **código de 4 letras**. Luego pone su nombre.
3. Elige los ajustes (cartas para ganar, música, época, tiempo por turno) y pulsa **Empezar partida**.

No hace falta instalar nada. Lo mejor es que todos estén conectados al mismo wifi.

## Normas

- Cada jugador empieza con 1 carta descubierta y 2 fichas (máximo 5).
- En su turno, el jugador coloca la canción en su línea del tiempo desde el móvil. Si acierta el hueco, se queda la carta.
- Modo clásico: por turnos y con tiempo limitado. Solo el jugador del turno coloca la carta y escribe el título y el artista (1 ficha por cada acierto). Los demás miran.
- Modo fiesta: todos pueden escribir el título o el artista. Si lo acierta el jugador del turno, la ficha es suya aunque lo escriba después; si no, es del primero que acertó. No importan las tildes ni las pequeñas erratas.
- En el modo fiesta, los demás pueden apostar 1 ficha a si la canción es de antes o de después de un año. Si aciertan, recuperan la ficha y ganan otra.
- Robar (1 ficha, modo fiesta): cuando el del turno ha colocado la carta, otro jugador puede elegir un hueco distinto. Si el del turno falla y el ladrón acierta, la carta es para el ladrón.
- Saltar canción: 1 ficha.
- En la pantalla del ordenador hay botones para pausar el juego y para volver a la sala.
- Gana quien junte primero las cartas acordadas.

## Detalles técnicos

- Web estática, sin servidor propio: `index.html`, `styles.css`, `app.js` y `songs.js`.
- Los móviles se conectan al ordenador con WebRTC mediante [PeerJS](https://peerjs.com/), usando su servidor público gratuito para encontrarse.
- La música son fragmentos de 30 segundos de la búsqueda pública de iTunes (catálogo de México).
- Para añadir o quitar canciones, edita `songs.js`: cada línea es `{"y": año, "t": "título", "a": "artista", "g": "mx" | "la" | "en"}`.
