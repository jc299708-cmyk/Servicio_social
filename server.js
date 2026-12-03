const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;

app.use(express.static('public'));
app.get('/carrito', (_, res) => res.sendFile(__dirname + '/public/index.html'));

// Estado en memoria: un solo carrito para la prueba
let estado = { track: [], km: 0, ultima: null };

function haversine(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const x = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

io.on('connection', (socket) => {
  socket.emit('estado', estado);

  socket.on('pos', (p) => {
    if (typeof p.lat !== 'number' || typeof p.lng !== 'number') return;
    const prev = estado.ultima;
    let vel = p.speed != null ? p.speed * 3.6 : null; // m/s -> km/h
    if (prev) {
      const d = haversine(prev, p);
      const dt = (p.t - prev.t) / 1000;
      // Ignora ruido del GPS: saltos menores a 2 m o lecturas muy imprecisas
      if (d >= 2 && (p.acc == null || p.acc < 40)) {
        estado.km += d / 1000;
        if (vel == null && dt > 0) vel = (d / dt) * 3.6;
      } else if (d < 2) {
        vel = vel ?? 0;
      }
    }
    const punto = { lat: p.lat, lng: p.lng, acc: p.acc, rumbo: p.heading, vel: vel ?? 0, t: p.t };
    const movio = !prev || haversine(prev, p) >= 2;
    estado.ultima = punto;
    if (movio) estado.track.push([p.lat, p.lng]);
    io.emit('pos', { punto, km: estado.km, nuevo: movio });
  });

  socket.on('reiniciar', () => {
    estado = { track: [], km: 0, ultima: null };
    io.emit('estado', estado);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Mapa (PC y celular):  http://localhost:${PORT}`);
  console.log(`Carrito (celular GPS): http://localhost:${PORT}/carrito`);
});
