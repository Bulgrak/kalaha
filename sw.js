// Keeps the files of the page on the device, so that it opens without a connection. (The game's data is kept by
// js/store.js.) A new version is fetched in the background and used from the next start on, all files together.

// Has to change with every change to one of the files. The tests say so, and what it should be.
const VERSION = 'cd70eb6fb06b';
const FILES = [
  './', 'style.css', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/cd.js', 'js/chance.js', 'js/clock.js', 'js/director.js', 'js/figure.js', 'js/gamedata.js', 'js/main.js',
  'js/noises.js', 'js/panels.js', 'js/screen.js', 'js/sound.js', 'js/stage.js', 'js/store.js', 'js/toolbar.js',
  'js/wav.js',
  'js/kalaha/board.js', 'js/kalaha/computer.js', 'js/kalaha/computer-worker.js', 'js/kalaha/counter.js',
  'js/kalaha/flights.js', 'js/kalaha/game.js', 'js/kalaha/places.js', 'js/kalaha/rules.js', 'js/kalaha/scenes.js',
  'js/kalaha/teacher.js', 'js/kalaha/think.js',
];
const PREFIX = 'strategispil-', CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  const fresh = FILES.map((file) => new Request(file, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(fresh)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(names
    .filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)))));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const wanted = request.mode === 'navigate' ? './' : request;       // there is only one page
  event.respondWith(caches.open(CACHE)
    .then((cache) => cache.match(wanted, { ignoreSearch: true }))
    .then((kept) => kept || fetch(request)));
});
