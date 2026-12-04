/** Prints one script that contains every file in servicenow/source. */
import { readdirSync, readFileSync } from 'node:fs';

const folder = new URL('../servicenow/', import.meta.url);
const read = (path) => readFileSync(new URL(path, folder), 'utf8').replaceAll('\r\n', '\n');

const sources = Object.fromEntries(
  readdirSync(new URL('source/', folder)).map((name) => [name, read(`source/${name}`)]));

console.log(`var SOURCES = ${JSON.stringify(sources)};\n${read('03-install-scripts.js')}`);
