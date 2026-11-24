import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { SETTING_KEY, SettingsError, applyChecksum, isChecksumAllowed, parseJsonc } from './editor-settings.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, 'editor-settings.mjs');
const SHA = '621008afc4f5d59357fcf06ffa644dd5aade5e091bdc363742710445f73cdaf8';
const OTHER = 'a'.repeat(64);

const tmpDirs = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'editor-settings-'));
  tmpDirs.push(d);
  return d;
};
test.after(() => {
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
});
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
// Lê o resultado como JSON (sem comentários) para conferir o conteúdo.
const entries = (text) => parseJsonc(text).props.find((p) => p.key === SETTING_KEY).value.items;

test('arquivo inexistente ou vazio: cria o objeto com a chave', () => {
  for (const text of ['', '  \n']) {
    const r = applyChecksum(text, SHA);
    assert.equal(r.status, 'adicionado');
    const data = JSON.parse(r.text);
    assert.deepEqual(data[SETTING_KEY], [{ sha256: SHA, allowed: true }]);
  }
});

test('só comentários: mantém os comentários e acrescenta o objeto', () => {
  const r = applyChecksum('// minhas notas\n', SHA);
  assert.ok(r.text.startsWith('// minhas notas\n{'));
  assert.equal(entries(r.text).length, 1);
});

test('objeto com outras chaves e comentários: preserva tudo e insere a chave', () => {
  const original = `{
  // formatação
  "editor.formatOnSave": true, /* nota */
  "files.exclude": { "**/.git": true }
}
`;
  const r = applyChecksum(original, SHA);
  assert.equal(r.status, 'adicionado');
  assert.ok(r.text.includes('// formatação'));
  assert.ok(r.text.includes('/* nota */'));
  assert.ok(r.text.includes('"editor.formatOnSave": true,'));
  const data = JSON.parse(r.text.replace(/\/\/.*|\/\*.*?\*\//g, ''));
  assert.equal(data['editor.formatOnSave'], true);
  assert.deepEqual(data['files.exclude'], { '**/.git': true });
  assert.deepEqual(data[SETTING_KEY], [{ sha256: SHA, allowed: true }]);
  // o recuo das chaves existentes é mantido
  assert.match(r.text, /\n {2}"java\.imports\.gradle\.wrapper\.checksums": \[/);
});

test('vírgula final no objeto: mantém o estilo e continua válido', () => {
  const original = '{\n  "a": 1,\n}\n';
  const r = applyChecksum(original, SHA);
  assert.equal(entries(r.text).length, 1);
  assert.ok(r.text.includes('"a": 1,'));
  // idempotente
  assert.equal(applyChecksum(r.text, SHA).status, 'presente');
});

test('objeto vazio {}', () => {
  const r = applyChecksum('{}', SHA);
  assert.equal(entries(r.text).length, 1);
});

test('chave existente sem o hash: acrescenta e não remove os antigos', () => {
  const original = `{
  "java.imports.gradle.wrapper.checksums": [
    { "sha256": "${OTHER}", "allowed": true },
    { "sha256": "${'b'.repeat(64)}", "allowed": false }
  ],
  "outra": 1
}
`;
  const r = applyChecksum(original, SHA);
  assert.equal(r.status, 'adicionado');
  const list = entries(r.text);
  assert.equal(list.length, 3);
  assert.ok(r.text.includes(`"${OTHER}"`));
  assert.ok(r.text.includes(`"${'b'.repeat(64)}"`));
  assert.ok(r.text.includes('"outra": 1'));
  assert.deepEqual(JSON.parse(r.text)[SETTING_KEY].at(-1), { sha256: SHA, allowed: true });
});

test('chave existente com lista vazia, em uma linha ou com vírgula final', () => {
  for (const original of ['{ "java.imports.gradle.wrapper.checksums": [] }', `{"java.imports.gradle.wrapper.checksums": [{"sha256": "${OTHER}", "allowed": true},]}`]) {
    const r = applyChecksum(original, SHA);
    assert.equal(r.status, 'adicionado');
    assert.ok(entries(r.text).length >= 1);
    assert.equal(applyChecksum(r.text, SHA).status, 'presente');
  }
});

test('hash já presente e permitido: não altera nada (idempotente)', () => {
  const original = `{ "java.imports.gradle.wrapper.checksums": [ { "sha256": "${SHA.toUpperCase()}", "allowed": true } ] }`;
  const r = applyChecksum(original, SHA);
  assert.equal(r.status, 'presente');
  assert.equal(r.text, original);
});

test('hash com "allowed": false: a decisão do dev vale e o texto não muda', () => {
  const original = `{ "java.imports.gradle.wrapper.checksums": [ { "sha256": "${SHA}", "allowed": false } ] }`;
  const r = applyChecksum(original, SHA);
  assert.equal(r.status, 'recusado');
  assert.equal(r.text, original);
  assert.equal(isChecksumAllowed(original, SHA), false);
});

test('CRLF e BOM são preservados', () => {
  const original = '\uFEFF{\r\n  "a": 1\r\n}\r\n';
  const r = applyChecksum(original, SHA);
  assert.ok(r.text.startsWith('\uFEFF{'));
  assert.ok(!/[^\r]\n/.test(r.text), 'todo \\n deve ser \\r\\n');
  assert.equal(entries(r.text.slice(1)).length, 1);
});

test('texto com // dentro de string não é comentário', () => {
  const original = '{ "url": "https://exemplo.com/a", "b": "/* nao */" }';
  const r = applyChecksum(original, SHA);
  assert.ok(r.text.includes('"https://exemplo.com/a"'));
  assert.ok(r.text.includes('"/* nao */"'));
  assert.equal(entries(r.text).length, 1);
});

test('arquivo inválido ou com formato inesperado lança SettingsError', () => {
  for (const bad of ['{ "a": ', '{ a: 1 }', '[1, 2]', '{ "a": 1 } x', '{ "a" 1 }', `{ "${SETTING_KEY}": "texto" }`, '{ "a": "sem fim }']) {
    assert.throws(() => applyChecksum(bad, SHA), SettingsError, bad);
  }
});

test('isChecksumAllowed', () => {
  assert.equal(isChecksumAllowed('', SHA), false);
  assert.equal(isChecksumAllowed('{}', SHA), false);
  assert.equal(isChecksumAllowed(applyChecksum('{}', SHA).text, SHA), true);
  assert.equal(isChecksumAllowed(applyChecksum('{}', SHA).text, OTHER), false);
});

test('CLI apply cria pasta e arquivo, é idempotente e o check confirma', () => {
  const dir = join(tmp(), '.vscode');
  const file = join(dir, 'settings.json');
  let r = run('apply', '--file', file, '--sha', SHA);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(file));
  const first = readFileSync(file, 'utf8');
  r = run('apply', '--file', file, '--sha', SHA);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /sem alterações/);
  assert.equal(readFileSync(file, 'utf8'), first);
  assert.equal(run('check', '--file', file, '--sha', SHA).status, 0);
  assert.equal(run('check', '--file', file, '--sha', OTHER).status, 1);
  assert.equal(run('check', '--file', join(dir, 'nao-existe.json'), '--sha', SHA).status, 1);
});

test('CLI: arquivo inválido sai com 3 e não é tocado; uso incorreto sai com 2', () => {
  const file = join(tmp(), 'settings.json');
  const bad = '{ "a": 1, // sem fechar\n';
  writeFileSync(file, bad);
  const r = run('apply', '--file', file, '--sha', SHA);
  assert.equal(r.status, 3);
  assert.match(r.stderr, /não alterei o arquivo/);
  assert.equal(readFileSync(file, 'utf8'), bad);
  assert.equal(run('check', '--file', file, '--sha', SHA).status, 3);
  assert.equal(run('apply', '--file', file, '--sha', 'curto').status, 2);
  assert.equal(run('apagar', '--file', file, '--sha', SHA).status, 2);
  assert.equal(run('apply', '--sha', SHA).status, 2);
});

test('o sha256 do versions.toml é o aceito pelo script (64 hex)', () => {
  const toml = readFileSync(resolve(here, '..', 'versions.toml'), 'utf8');
  const m = toml.match(/^wrapper_sha256 = "([0-9a-f]{64})"$/m);
  assert.ok(m);
  const file = join(tmp(), 'settings.json');
  assert.equal(run('apply', '--file', file, '--sha', m[1]).status, 0);
});
