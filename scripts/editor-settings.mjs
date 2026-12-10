#!/usr/bin/env node
// Grava no settings.json do editor (Kiro, VS Code) o sha256 do gradle-wrapper.jar que o
// versions.toml declara, para a extensão Java não exibir "Security Warning! The gradle wrapper
// ... could be malicious" (ADR 0061).
//
// Uso:
//   node scripts/editor-settings.mjs apply --file <settings.json> --sha <sha256>
//   node scripts/editor-settings.mjs check --file <settings.json> --sha <sha256>
//
// apply  acrescenta { "sha256": "...", "allowed": true } em "java.imports.gradle.wrapper.checksums".
//        Mescla por edição de texto: nunca remove entrada, chave nem comentário, e não reformata o
//        arquivo. Se o hash já existe com "allowed": false, a decisão do dev vale e nada muda.
// check  sai com 0 se o hash está presente e permitido, 1 se não está.
//
// Códigos de saída: 0 ok, 1 pendente (só no check), 2 uso incorreto, 3 arquivo que não é JSONC
// válido ou com formato inesperado (o arquivo não é tocado).
// Sem dependências além do Node.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SETTING_KEY = 'java.imports.gradle.wrapper.checksums';
const SHA256 = /^[0-9a-f]{64}$/;

export class SettingsError extends Error {}

// ---------------------------------------------------------------------------
// Leitura de JSONC com posições (comentários e vírgula final são aceitos)
// ---------------------------------------------------------------------------

/** Lê o texto e devolve a árvore com posições, ou null se só houver espaço e comentários. */
export function parseJsonc(text) {
  let i = 0;
  const fail = (msg) => {
    const line = text.slice(0, i).split('\n').length;
    throw new SettingsError(`${msg} (linha ${line})`);
  };
  const skip = () => {
    for (;;) {
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') i++;
      else if (c === '/' && text[i + 1] === '/') {
        while (i < text.length && text[i] !== '\n') i++;
      } else if (c === '/' && text[i + 1] === '*') {
        const end = text.indexOf('*/', i + 2);
        if (end === -1) fail('comentário de bloco sem fim');
        i = end + 2;
      } else return;
    }
  };
  const string = () => {
    const start = i;
    i++;
    while (i < text.length && text[i] !== '"') {
      if (text[i] === '\\') i++;
      if (text[i] === '\n') fail('texto sem aspas de fechamento');
      i++;
    }
    if (i >= text.length) fail('texto sem aspas de fechamento');
    i++;
    let value;
    try {
      value = JSON.parse(text.slice(start, i));
    } catch {
      i = start;
      fail('texto com escape inválido');
    }
    return { type: 'string', start, end: i, value };
  };
  const value = () => {
    skip();
    const c = text[i];
    if (c === '{') return object();
    if (c === '[') return array();
    if (c === '"') return string();
    const m = /^(?:true|false|null|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(text.slice(i, i + 40));
    if (!m) fail(c === undefined ? 'fim inesperado do arquivo' : `caractere inesperado "${c}"`);
    const start = i;
    i += m[0].length;
    return { type: 'literal', start, end: i, value: JSON.parse(m[0]) };
  };
  const object = () => {
    const node = { type: 'object', start: i, props: [] };
    i++;
    for (;;) {
      skip();
      if (text[i] === '}') break;
      if (text[i] !== '"') fail('esperado o nome de uma chave entre aspas');
      const key = string();
      skip();
      if (text[i] !== ':') fail('esperado ":" depois da chave');
      i++;
      const val = value();
      node.props.push({ key: key.value, keyStart: key.start, value: val });
      skip();
      if (text[i] === ',') {
        i++;
        node.props.at(-1).commaAt = i - 1;
      } else if (text[i] !== '}') fail('esperado "," ou "}"');
    }
    i++;
    node.end = i;
    return node;
  };
  const array = () => {
    const node = { type: 'array', start: i, items: [] };
    i++;
    for (;;) {
      skip();
      if (text[i] === ']') break;
      const item = value();
      skip();
      if (text[i] === ',') {
        i++;
        item.commaAt = i - 1;
      } else if (text[i] !== ']') fail('esperado "," ou "]"');
      node.items.push(item);
    }
    i++;
    node.end = i;
    return node;
  };

  skip();
  if (i >= text.length) return null;
  const root = value();
  skip();
  if (i < text.length) fail('conteúdo depois do fim do objeto');
  return root;
}

// ---------------------------------------------------------------------------
// Edição
// ---------------------------------------------------------------------------

const entryText = (sha) => `{ "sha256": "${sha}", "allowed": true }`;

/** Procura o elemento do array com este sha256. */
function findEntry(array, sha) {
  for (const item of array.items) {
    if (item.type !== 'object') continue;
    const prop = item.props.find((p) => p.key === 'sha256');
    if (prop?.value.type === 'string' && prop.value.value.toLowerCase() === sha) {
      const allowed = item.props.find((p) => p.key === 'allowed');
      return { allowed: allowed?.value.value === true };
    }
  }
  return null;
}

/** Recuo (espaços ou tabs) da linha onde começa a posição, se antes dela só houver espaço. */
function indentAt(text, pos) {
  const lineStart = text.lastIndexOf('\n', pos - 1) + 1;
  const before = text.slice(lineStart, pos);
  return /^[ \t]*$/.test(before) ? before : null;
}

/** Insere `entry` como último elemento de uma lista (propriedades de objeto ou itens de array). */
function insertLast(text, open, items, entry, nl, baseIndent, unit) {
  const childIndent =
    (items.length > 0 && indentAt(text, items[0].keyStart ?? items[0].start)) || baseIndent + unit;
  if (items.length === 0) {
    return text.slice(0, open + 1) + nl + childIndent + entry + nl + baseIndent + text.slice(open + 1);
  }
  const last = items.at(-1);
  const valueEnd = 'keyStart' in last ? last.value.end : last.end;
  if (last.commaAt !== undefined) {
    // Vírgula final já existe: mantém o estilo, a entrada nova também termina em vírgula.
    return text.slice(0, last.commaAt + 1) + nl + childIndent + entry + ',' + text.slice(last.commaAt + 1);
  }
  return text.slice(0, valueEnd) + ',' + nl + childIndent + entry + text.slice(valueEnd);
}

/**
 * Garante o hash em java.imports.gradle.wrapper.checksums.
 * Devolve { text, status }: "adicionado", "presente" ou "recusado" (existe com allowed false).
 * Lança SettingsError se o texto não é JSONC válido ou tem formato inesperado.
 */
export function applyChecksum(text, sha) {
  const bom = text.startsWith('\uFEFF') ? '\uFEFF' : '';
  const src = bom ? text.slice(1) : text;
  const nl = src.includes('\r\n') ? '\r\n' : '\n';
  const root = parseJsonc(src);
  const entry = entryText(sha);

  if (root === null) {
    const block = `{${nl}  "${SETTING_KEY}": [${nl}    ${entry}${nl}  ]${nl}}${nl}`;
    const prefix = src.trim() === '' ? '' : src.replace(/\s*$/, nl);
    return { text: bom + prefix + block, status: 'adicionado' };
  }
  if (root.type !== 'object') throw new SettingsError('a raiz do arquivo não é um objeto JSON');

  const prop = root.props.find((p) => p.key === SETTING_KEY);
  if (!prop) {
    const unit = (root.props[0] && indentAt(src, root.props[0].keyStart)) || '  ';
    const base = indentAt(src, root.start) ?? '';
    const child = root.props.length ? unit : base + '  ';
    const line = `"${SETTING_KEY}": [${nl}${child}  ${entry}${nl}${child}]`;
    const out = insertLast(src, root.start, root.props, line, nl, base, '  ');
    return { text: bom + out, status: 'adicionado' };
  }
  if (prop.value.type !== 'array') {
    throw new SettingsError(`"${SETTING_KEY}" existe mas não é uma lista`);
  }
  const found = findEntry(prop.value, sha);
  if (found) return { text, status: found.allowed ? 'presente' : 'recusado' };

  const arr = prop.value;
  const base = indentAt(src, prop.keyStart) ?? '';
  const out = insertLast(src, arr.start, arr.items, entry, nl, base, '  ');
  return { text: bom + out, status: 'adicionado' };
}

/** true se o hash está presente e permitido. */
export function isChecksumAllowed(text, sha) {
  const root = parseJsonc(text.replace(/^\uFEFF/, ''));
  if (!root || root.type !== 'object') return false;
  const prop = root.props.find((p) => p.key === SETTING_KEY);
  if (!prop || prop.value.type !== 'array') return false;
  return findEntry(prop.value, sha)?.allowed === true;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const opts = { command };
  for (let i = 0; i < rest.length; i += 2) {
    if (!rest[i]?.startsWith('--') || rest[i + 1] === undefined) throw new Error(`argumento inesperado: ${rest[i]}`);
    opts[rest[i].slice(2)] = rest[i + 1];
  }
  return opts;
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(e.message);
    opts = {};
  }
  const sha = String(opts.sha ?? '').toLowerCase();
  if (!['apply', 'check'].includes(opts.command) || !opts.file || !SHA256.test(sha)) {
    console.error('uso: editor-settings.mjs <apply|check> --file <settings.json> --sha <sha256 com 64 hex>');
    process.exit(2);
  }
  const file = resolve(opts.file);
  const exists = existsSync(file);
  try {
    if (opts.command === 'check') {
      const ok = exists && isChecksumAllowed(readFileSync(file, 'utf8'), sha);
      console.log(ok ? `${file}: wrapper ${sha.slice(0, 12)}... permitido` : `${file}: wrapper ${sha.slice(0, 12)}... não está permitido`);
      process.exit(ok ? 0 : 1);
    }
    const current = exists ? readFileSync(file, 'utf8') : '';
    const result = applyChecksum(current, sha);
    if (result.status === 'adicionado') {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, result.text);
      console.log(`${file}: wrapper ${sha.slice(0, 12)}... permitido (gravado)`);
    } else if (result.status === 'presente') {
      console.log(`${file}: wrapper ${sha.slice(0, 12)}... já estava permitido (sem alterações)`);
    } else {
      console.log(`${file}: wrapper ${sha.slice(0, 12)}... está com "allowed": false. Decisão sua, mantida (sem alterações)`);
    }
  } catch (e) {
    if (!(e instanceof SettingsError)) throw e;
    console.error(`${file}: não alterei o arquivo. ${e.message}. Corrija o arquivo ou acrescente à mão: ${SETTING_KEY}`);
    process.exit(3);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
