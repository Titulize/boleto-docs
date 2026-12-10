import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { validate } from './validate-versions.mjs';

const { parse } = createRequire(import.meta.url)('./vendor/smol-toml.cjs');
const here = dirname(fileURLToPath(import.meta.url));
const load = () => parse(readFileSync(resolve(here, '..', 'versions.toml'), 'utf8'));

test('versions.toml real é válido', () => {
  assert.deepEqual(validate(load()), []);
});

test('falha quando imagem não tem digest', () => {
  const data = load();
  delete data.images.postgres.digest;
  const errors = validate(data);
  assert.ok(errors.some((e) => e.includes('images.postgres') && e.includes('digest')));
});

test('falha quando imagem usa tag latest', () => {
  const data = load();
  data.images.valkey.tag = 'latest';
  assert.ok(validate(data).some((e) => e.includes('images.valkey')));
});

test('falha para versões com faixa', () => {
  for (const bad of ['^22.3.0', '~6.0.3', '22.x', '>=1.0.0', '*', 'latest', '1.0.0+']) {
    const data = load();
    data.frontend.packages.rxjs.version = bad;
    assert.ok(
      validate(data).some((e) => e.includes('frontend.packages.rxjs')),
      `deveria rejeitar "${bad}"`,
    );
  }
});

test('falha para download sem sha256', () => {
  const data = load();
  delete data.tools.squawk.sha256_linux_x64;
  assert.ok(validate(data).some((e) => e.includes('tools.squawk')));
});

test('falha quando o jar do Gradle wrapper não tem sha256, tem sha256 malformado ou URL sem https', () => {
  let data = load();
  delete data.tools.gradle.wrapper_sha256;
  assert.ok(validate(data).some((e) => e.includes('tools.gradle.wrapper_sha256')));
  data = load();
  data.tools.gradle.wrapper_sha256 = 'abc';
  assert.ok(validate(data).some((e) => e.includes('tools.gradle.wrapper_sha256')));
  data = load();
  delete data.tools.gradle.wrapper_url;
  assert.ok(validate(data).some((e) => e.includes('tools.gradle.wrapper_url')));
  data = load();
  data.tools.gradle.wrapper_url = 'http://services.gradle.org/distributions/gradle-9.9.2-wrapper.jar';
  assert.ok(validate(data).some((e) => e.includes('tools.gradle.wrapper_url')));
});

test('falha para JAR do Flyway sem sha256', () => {
  const data = load();
  delete data.tools.flyway.jars.flyway_core.sha256;
  assert.ok(validate(data).some((e) => e.includes('tools.flyway.jars.flyway_core.sha256')));
});

test('falha para JAR do Flyway com versão em faixa', () => {
  const data = load();
  data.tools.flyway.jars.postgresql.version = '[42.7,)';
  assert.ok(validate(data).some((e) => e.includes('tools.flyway.jars.postgresql')));
});

test('falha para JAR do Flyway duplicado', () => {
  const data = load();
  data.tools.flyway.jars.flyway_core_copia = { ...data.tools.flyway.jars.flyway_core };
  assert.ok(validate(data).some((e) => e.includes('JAR duplicado')));
});

test('falha para a entrada antiga do tarball do Flyway', () => {
  const data = load();
  data.tools.flyway.url_linux_x64 = 'https://example.com/flyway.tar.gz';
  data.tools.flyway.sha256_linux_x64 = 'a'.repeat(64);
  assert.ok(validate(data).some((e) => e.includes('tools.flyway.url_linux_x64')));
});

test('falha sem a classe principal do Flyway', () => {
  const data = load();
  delete data.tools.flyway.main_class;
  assert.ok(validate(data).some((e) => e.includes('main_class')));
});

test('falha para sha256 malformado', () => {
  const data = load();
  data.runtime.node.sha256_linux_x64 = 'abc123';
  assert.ok(validate(data).some((e) => e.includes('runtime.node.sha256_linux_x64')));
});

test('falha quando falta seção obrigatória', () => {
  const data = load();
  delete data.backend.libs;
  assert.ok(validate(data).some((e) => e.includes('[backend.libs]')));
});

test('falha quando o build do Corretto não pertence à versão do Java', () => {
  const data = load();
  data.runtime.java.corretto_build = '24.0.1.1.1';
  assert.ok(validate(data).some((e) => e.includes('corretto_build')));
});

test('falha para schema_version diferente de 1', () => {
  const data = load();
  data.schema_version = 2;
  assert.ok(validate(data).some((e) => e.includes('schema_version')));
});
