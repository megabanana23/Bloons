const games = [...document.querySelectorAll('.game')];
const sound = document.querySelector('#sound');
const label = document.querySelector('#sound-label');
let selected = games[0];
let audio;
let muted = false;

try {
  muted = localStorage.getItem('pixel-arcade-muted') === 'true';
} catch { /* Storage can be disabled in private browsing. */ }

function renderSound() {
  sound.setAttribute('aria-pressed', String(!muted));
  label.textContent = muted ? 'Sound off' : 'Sound on';
}

function beep(frequency) {
  if (muted || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume().catch(() => {});
  const note = audio.createOscillator();
  const volume = audio.createGain();
  const now = audio.currentTime;
  note.type = 'square';
  note.frequency.value = frequency;
  volume.gain.setValueAtTime(0.028, now);
  volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
  note.connect(volume).connect(audio.destination);
  note.start();
  note.stop(now + 0.1);
}

sound.addEventListener('click', () => {
  muted = !muted;
  try { localStorage.setItem('pixel-arcade-muted', String(muted)); } catch {}
  renderSound();
  beep(720);
});
renderSound();

function select(game) {
  if (selected === game) return;
  selected.classList.remove('selected');
  selected = game;
  selected.classList.add('selected');
  beep(420 + games.indexOf(game) * 90);
}

for (const game of games) {
  game.addEventListener('focus', () => select(game));
  game.addEventListener('click', () => select(game));
}

document.addEventListener('keydown', event => {
  if (event.metaKey || event.altKey || event.ctrlKey || event.defaultPrevented) return;
  const direction = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[event.key];
  if (direction) {
    event.preventDefault();
    const next = (games.indexOf(selected) + direction + games.length) % games.length;
    games[next].focus();
  } else if (event.key === 'Enter' && event.target === document.body && selected.hasAttribute('href')) {
    event.preventDefault();
    selected.click();
  }
});
