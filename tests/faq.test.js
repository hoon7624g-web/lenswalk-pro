import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const page = read('index.html');
const clean = (html) =>
  html
    .replace(/<button[\s\S]*?<\/button>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const shown = [
  ...page
    .match(/<section id="faq"[\s\S]*?<\/section>/)[0]
    .matchAll(/<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>/g),
].map((m) => [clean(m[1]), clean(m[2])]);

test('the FAQ given to search engines is the FAQ on the page', () => {
  const graph = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
  const data = graph.find((x) => x['@type'] === 'FAQPage').mainEntity;
  assert.ok(shown.length);
  assert.deepEqual(
    data.map((x) => [x.name, x.acceptedAnswer.text]),
    shown
  );
});

test('buttons the FAQ names are on the result screen', () => {
  const screen = read('js/ui/simple-report.js');
  const names = shown.flatMap(([, answer]) => [...answer.matchAll(/‘([^’]+)’/g)].map((m) => m[1]));
  assert.ok(names.length);
  assert.deepEqual(
    names.filter((name) => !screen.includes("'" + name + "'")),
    []
  );
});
