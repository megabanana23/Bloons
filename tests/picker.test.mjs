import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, accessSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const html = read('index.html');

test('picker assets and game links resolve under the project directory', () => {
  for (const file of ['index.html', 'tower-defense.html', 'angry-birds.html', 'cutting-up.html']) {
    for (const [, path] of read(file).matchAll(/(?:href|src)="(\.\/[^"?]*)/g)) {
      accessSync(new URL(path, root));
    }
  }
  for (const [, path] of read('arcade/menu.css').matchAll(/url\(([^)]+)\)/g)) {
    accessSync(new URL('arcade/' + path, root));
  }
  assert.match(read('tower-defense.html'), /class="arcade-link" href="\.\/index.html"/);
  assert.match(read('angry-birds.html'), /class="arcade-link" href="\.\/index.html"/);
  assert.match(read('cutting-up.html'), /class="arcade-link" href="\.\/index.html"/);
});

test('old room links bypass the picker and keep the code and other parameters', () => {
  const redirect = html.match(/<script>([\s\S]+?)<\/script>/)[1];
  for (const search of ['', '?room=', '?room=AB123C&x=2']) {
    let destination;
    const location = { search, hash: '#coop', replace: url => { destination = url; } };
    runInNewContext(redirect, { location, URLSearchParams });
    assert.equal(destination, search.includes('AB123C')
      ? './tower-defense.html?room=AB123C&x=2#coop' : undefined);
  }
});

test('arrow keys wrap, Enter launches the selected game, and placeholders have no target', () => {
  const events = () => ({
    addEventListener(type, fn) { this[type] = fn; },
    setAttribute() {},
  });
  const launches = [];
  const games = [...html.matchAll(/<a class="game[^"]*"([^>]*)>/g)].map(([, attrs]) => {
    const href = attrs.match(/href="([^"]+)"/)?.[1];
    if (!href) assert.match(attrs, /aria-disabled="true"/);
    return {
      ...events(),
      classList: new Set(),
      hasAttribute: name => name === 'href' && !!href,
      addEventListener(type, fn) { this['on' + type] = fn; },
      focus() { this.onfocus(); },
      click() { this.onclick(); if (href) launches.push(href); }
    };
  });
  for (const game of games) game.classList.remove = game.classList.delete;
  const document = { ...events(), body: {}, querySelector: events, querySelectorAll: () => games };
  runInNewContext(read('arcade/menu.js'), { document, window: {} });
  const press = key => document.keydown({ key, target: document.body, preventDefault() {} });
  press('Enter');
  assert.deepEqual(launches, ['./tower-defense.html']);
  press('ArrowLeft');
  assert.ok(games.at(-1).classList.has('selected'));
  press('Enter');
  assert.deepEqual(launches, ['./tower-defense.html', './cutting-up.html']);
  press('ArrowLeft');
  press('Enter');
  assert.deepEqual(launches, ['./tower-defense.html', './cutting-up.html', './angry-birds.html']);
  press('ArrowLeft');
  press('Enter');
  assert.deepEqual(launches, ['./tower-defense.html', './cutting-up.html', './angry-birds.html', './tower-defense.html']);
});
