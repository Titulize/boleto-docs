// Regras do docker-compose.yml (raiz) que não podem regredir.
// Leitura por texto (o repositório não tem parser de YAML): o teste supõe o formato do arquivo,
// com serviços em 2 espaços de recuo e chaves em 4, sem fluxo `{ }`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');
const stripComments = (text) =>
  text
    .split(/\r?\n/)
    .filter((l) => !/^\s*#/.test(l))
    .join('\n');
const envKeys = (text) =>
  new Map(
    text
      .split(/\r?\n/)
      .filter((l) => /^[A-Z0-9_]+=/.test(l))
      .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
  );
const compose = stripComments(read('docker-compose.yml'));
const example = envKeys(read('.env.example'));
// Âncoras do bloco gerado: nome -> imagem.
const anchors = new Map(
  [...compose.matchAll(/^ {2}[a-z0-9_-]+:\s+&([a-z0-9-]+)\s+(\S+)\s*$/gm)].map((m) => [m[1], m[2]]),
);
// Blocos de cada serviço: do nome (2 espaços) até o próximo nome ou a próxima chave da raiz.
function services() {
  const body = compose.split(/^services:\s*$/m)[1].split(/^\S/m)[0];
  return [...body.matchAll(/^ {2}([a-z0-9_-]+):\s*$([\s\S]*?)(?=^ {2}[a-z0-9_-]+:\s*$|(?![\s\S]))/gm)].map(
    (m) => ({ name: m[1], text: m[2] }),
  );
}
// Serviços do `up` padrão (sem profile) e os que vêm de um registro (sem build local).
const padrao = () => services().filter((s) => !/^ {4}profiles:/m.test(s.text));
const infra = () => padrao().filter((s) => !/^ {4}build:/m.test(s.text) && s.name !== 'guarda-worktree');
test('o compose usa o projeto boleto-dev (os volumes do dev continuam os mesmos)', () => {
  assert.match(compose, /^name: boleto-dev\s*$/m);
});
test('só existe o compose da raiz (arquivos rastreados de compose/ foram removidos)', () => {
  // Não testa a pasta: um compose/.env do dev (ignorado pelo git) pode continuar nela (ADR 0022).
  for (const p of [
    'compose/docker-compose.yml',
    'compose/.env.example',
    'compose/dev.ps1',
    'compose/dev.sh',
    'compose/tests/verify.ps1',
    'compose/tests/verify.sh',
  ])
    assert.ok(!existsSync(resolve(root, p)), `${p} foi removido (ADR 0022)`);
});
test('o up padrão sobe infraestrutura, flyway, backend e frontend; só o site fica no profile docs', () => {
  assert.deepEqual(
    padrao().map((s) => s.name),
    ['postgres', 'valkey', 'mailpit', 'guarda-worktree', 'flyway', 'backend', 'frontend'],
  );
  assert.deepEqual(
    infra().map((s) => s.name),
    ['postgres', 'valkey', 'mailpit'],
  );
  const docs = services().find((s) => s.name === 'docs');
  assert.ok(docs, 'serviço docs ausente');
  assert.match(docs.text, /^ {4}profiles:\s*\[docs\]\s*$/m);
});
test('o flyway sobe sem profile, roda uma vez e espera o banco saudável', () => {
  const flyway = services().find((s) => s.name === 'flyway');
  assert.ok(flyway, 'serviço flyway ausente');
  assert.doesNotMatch(flyway.text, /^ {4}profiles:/m, 'o flyway sobe no up padrão (ADR 0035)');
  assert.match(flyway.text, /^ {4}restart:\s*['"]?no['"]?\s*$/m);
  assert.match(flyway.text, /^ {6}postgres:\s*\n {8}condition:\s*service_healthy\s*$/m);
  assert.match(flyway.text, /^ {6}FLYWAY_URL:\s*jdbc:postgresql:\/\/postgres:5432\//m);
  assert.match(flyway.text, /^ {6}FLYWAY_PLACEHOLDERS_APP_PASSWORD:/m);
});
test('o backend sobe sem profile, em 127.0.0.1, depois do banco saudável e da migração', () => {
  const backend = services().find((s) => s.name === 'backend');
  assert.ok(backend, 'serviço backend ausente');
  assert.doesNotMatch(backend.text, /^ {4}profiles:/m, 'o backend sobe no up padrão (ADR 0035)');
  assert.match(backend.text, /^ {4}restart:\s*['"]?no['"]?\s*$/m);
  assert.match(backend.text, /^ {6}- '127\.0\.0\.1:\$\{BACKEND_PORT:-8080\}:8080'\s*$/m);
  assert.match(backend.text, /^ {6}postgres:\s*\n {8}condition:\s*service_healthy\s*$/m);
  assert.match(backend.text, /^ {6}flyway:\s*\n {8}condition:\s*service_completed_successfully\s*$/m);
  assert.match(backend.text, /^ {6}valkey:\s*\n {8}condition:\s*service_healthy\s*$/m, 'o backend espera o valkey (ADR 0046)');
  assert.match(backend.text, /^ {6}SPRING_DATA_REDIS_HOST:\s*valkey\s*$/m);
  assert.match(backend.text, /^ {6}BOLETO_JWT_GERAR_CHAVE_EFEMERA:\s*'true'\s*$/m, 'chave efêmera só no dev (ADR 0044)');
  assert.match(backend.text, /^ {6}BOLETO_ADMIN_INICIAL_EMAIL:/m);
  assert.match(backend.text, /^ {6}BOLETO_ADMIN_INICIAL_SENHA:/m);
  assert.match(backend.text, /^ {6}mailpit:\s*\n {8}condition:\s*service_healthy\s*$/m, 'o backend espera o mailpit (ADR 0053)');
  assert.match(backend.text, /^ {6}SPRING_MAIL_HOST:\s*mailpit\s*$/m);
  assert.match(backend.text, /^ {6}SPRING_MAIL_PORT:\s*1025\s*$/m);
  assert.match(backend.text, /^ {6}BOLETO_APP_URL_BASE:/m);
  assert.match(backend.text, /^ {6}BOLETO_PII_CPF_VERSAO_ATUAL:\s*'1'\s*$/m);
  assert.doesNotMatch(backend.text, /BOLETO_PII_GERAR_CHAVES_EFEMERAS/, 'a chave efêmera não serve no Compose: o CPF ficaria ilegível no restart (ADR 0054)');
  // As chaves de CPF do Compose são constantes públicas de dev: os bytes decodificados começam com DEV-ONLY-.
  for (const nome of ['BOLETO_PII_CPF_CHAVES_1', 'BOLETO_PII_CPF_INDICE_CHAVE']) {
    const m = backend.text.match(new RegExp(String.raw`^ {6}${nome}:\s*\$\{${nome}:-([A-Za-z0-9+/=]+)\}\s*$`, 'm'));
    assert.ok(m, nome + ' sem valor padrão de dev');
    const bytes = Buffer.from(m[1], 'base64');
    assert.equal(bytes.length, 32, nome + ' precisa ter 32 bytes');
    assert.ok(bytes.toString('utf8').startsWith('DEV-ONLY-'), nome + ' deve ser a constante pública de dev, nunca uma chave real');
  }
  // Chave das configurações (ADR 0065): própria, constante pública de dev, versão atual 1.
  assert.match(backend.text, /^ {6}BOLETO_CONFIG_VERSAO_ATUAL:\s*'1'\s*$/m);
  const config = backend.text.match(/^ {6}BOLETO_CONFIG_CHAVES_1:\s*\$\{BOLETO_CONFIG_CHAVES_1:-([A-Za-z0-9+/=]+)\}\s*$/m);
  assert.ok(config, 'BOLETO_CONFIG_CHAVES_1 sem valor padrão de dev');
  const bytesConfig = Buffer.from(config[1], 'base64');
  assert.equal(bytesConfig.length, 32, 'BOLETO_CONFIG_CHAVES_1 precisa ter 32 bytes');
  assert.ok(bytesConfig.toString('utf8').startsWith('DEV-ONLY-'), 'BOLETO_CONFIG_CHAVES_1 deve ser a constante pública de dev');
  assert.match(backend.text, /^ {4}healthcheck:/m);
  // Imagem construída localmente (build), por isso sem âncora do bloco gerado.
  assert.match(backend.text, /^ {4}image:\s*boleto-backend:dev\s*$/m);
  assert.match(backend.text, /^ {6}SPRING_DATASOURCE_USERNAME:\s*boleto_app\s*$/m);
});

test('o frontend sobe sem profile, em 127.0.0.1:4200, depois do backend saudável (ADR 0082)', () => {
  const frontend = services().find((s) => s.name === 'frontend');
  assert.ok(frontend, 'serviço frontend ausente');
  assert.doesNotMatch(frontend.text, /^ {4}profiles:/m, 'o frontend sobe no up padrão (ADR 0082)');
  assert.match(frontend.text, /^ {4}restart:\s*['"]?no['"]?\s*$/m);
  assert.match(frontend.text, /^ {6}context:\s*\$\{FRONTEND_CONTEXT:-\.\.\/boleto-frontend\}\s*$/m);
  assert.match(frontend.text, /^ {4}image:\s*boleto-frontend:dev\s*$/m);
  assert.match(frontend.text, /^ {6}- '127\.0\.0\.1:\$\{FRONTEND_PORT:-4200\}:8080'\s*$/m);
  assert.match(frontend.text, /^ {6}backend:\s*\n {8}condition:\s*service_healthy\s*$/m);
  assert.match(frontend.text, /^ {6}FRONTEND_API_BASE_URL:\s*\/api\s*$/m, 'mesma origem por proxy (ADR 0076)');
  assert.match(frontend.text, /^ {6}FRONTEND_BACKEND_URL:\s*http:\/\/backend:8080\s*$/m);
  assert.match(frontend.text, /^ {4}healthcheck:/m);
  assert.doesNotMatch(frontend.text, /PASSWORD|SENHA|SECRET|CHAVE/i, 'o config.json do frontend é público: sem segredo (ADR 0077)');
  assert.equal(example.get('FRONTEND_PORT'), '4200');
  assert.equal(example.get('BOLETO_APP_URL_BASE'), 'http://localhost:4200', 'o link do e-mail aponta para o frontend');
});
test('o otel-lgtm só sobe no profile observability, com imagem por digest, Grafana em 127.0.0.1 e login', () => {
  const lgtm = services().find((s) => s.name === 'otel-lgtm');
  assert.ok(lgtm, 'serviço otel-lgtm ausente');
  assert.match(lgtm.text, /^ {4}profiles:\s*\[observability\]\s*$/m, 'fora do up padrão (ADR 0059)');
  assert.ok(!padrao().some((s) => s.name === 'otel-lgtm'));
  const m = lgtm.text.match(/^ {4}image:\s*\*([a-z0-9-]+)\s*$/m);
  assert.ok(m && anchors.has(m[1]), 'imagem deve vir de uma âncora do bloco gerado');
  assert.match(anchors.get(m[1]), /^docker\.io\/grafana\/otel-lgtm:[^@]+@sha256:[0-9a-f]{64}$/);
  assert.match(lgtm.text, /^ {6}- '127\.0\.0\.1:\$\{GRAFANA_PORT:-3001\}:3000'\s*$/m);
  // As portas OTLP (4317 e 4318) ficam só na rede interna do Compose.
  assert.doesNotMatch(lgtm.text, /4317|4318/);
  assert.match(lgtm.text, /^ {6}GF_AUTH_ANONYMOUS_ENABLED:\s*'false'\s*$/m, 'Grafana exige login');
  assert.match(lgtm.text, /^ {6}GF_SECURITY_ADMIN_PASSWORD:\s*\$\{GRAFANA_ADMIN_PASSWORD:-[^}]+\}\s*$/m);
  assert.match(lgtm.text, /^ {4}healthcheck:/m);
  assert.match(lgtm.text, /^ {6}- lgtm_data:\/data\s*$/m);
  assert.match(lgtm.text, /^ {6}- \.\/observabilidade\/dashboards:\/otel-lgtm\/boleto-dashboards:ro\s*$/m);
  assert.match(lgtm.text, /^ {6}- \.\/observabilidade\/provisionamento\/dashboards\.yaml:\/otel-lgtm\/grafana\/conf\/provisioning\/dashboards\/boleto\.yaml:ro\s*$/m);
  assert.match(compose, /^ {2}lgtm_data:\s*$/m);
});

test('o backend só envia telemetria quando BOLETO_OTEL_ATIVO=true (padrão false) e o endpoint é interno', () => {
  const backend = services().find((s) => s.name === 'backend');
  assert.match(backend.text, /^ {6}BOLETO_OTEL_ATIVO:\s*\$\{BOLETO_OTEL_ATIVO:-false\}\s*$/m);
  assert.equal(example.get('BOLETO_OTEL_ATIVO'), 'false');
  assert.match(backend.text, /^ {6}OTEL_EXPORTER_OTLP_ENDPOINT:\s*http:\/\/otel-lgtm:4318\s*$/m);
  const dependsOn = backend.text.match(/^ {4}depends_on:\s*\n((?: {6,}\S.*\n?)+)/m);
  assert.ok(dependsOn, 'bloco depends_on do backend não encontrado');
  assert.doesNotMatch(dependsOn[1], /otel-lgtm/, 'o backend não depende do otel-lgtm (opcional)');
});

test('toda imagem de infraestrutura vem de uma âncora do bloco gerado, com digest', () => {
  for (const s of infra()) {
    const m = s.text.match(/^ {4}image:\s*(.+)$/m);
    assert.ok(m, `${s.name} sem image`);
    const a = m[1].trim().match(/^\*([a-z0-9-]+)$/);
    assert.ok(a, `${s.name}: image deve ser uma âncora (*nome-image), encontrado ${m[1]}`);
    assert.ok(anchors.has(a[1]), `âncora ${a[1]} não existe no bloco gerado`);
    assert.match(anchors.get(a[1]), /@sha256:[0-9a-f]{64}$/, `${a[1]} sem digest`);
  }
});
test('todo serviço de infraestrutura tem healthcheck (o --wait depende dele)', () => {
  for (const s of infra()) assert.match(s.text, /^ {4}healthcheck:/m, `${s.name} sem healthcheck`);
});
test('a CI do boleto-docs sobe só a infraestrutura, nomeando os serviços (sem acesso aos repos privados)', () => {
  const ci = read('.github/workflows/ci.yml');
  const ups = [...ci.matchAll(/^\s*docker compose up\b.*$/gm)].map((m) => m[0].trim());
  assert.ok(ups.length > 0);
  for (const u of ups) assert.match(u, /postgres valkey mailpit$/, `up sem nomear a infraestrutura: ${u}`);
  assert.match(ci, /docker compose config --images postgres valkey mailpit/);
  assert.match(ci, /docker compose pull postgres valkey mailpit/);
});
test('toda porta publicada fica em 127.0.0.1', () => {
  const ports = [...compose.matchAll(/^\s+- ['"]?([^'"\n]+:\d+)['"]?\s*$/gm)]
    .map((m) => m[1])
    .filter((p) => /:\d+$/.test(p) && !p.includes('/'));
  assert.ok(ports.length > 0);
  for (const p of ports) assert.ok(p.startsWith('127.0.0.1:'), `porta exposta na rede: ${p}`);
});
test('toda variável tem valor padrão no compose e consta no .env.example', () => {
  const vars = [...compose.matchAll(/\$\{([A-Z0-9_]+)([^}]*)\}/g)];
  assert.ok(vars.length > 0);
  for (const [, name, rest] of vars) {
    assert.match(rest, /^:-[^}]+$/, `${name} sem valor padrão (o .env deve ser opcional)`);
    assert.ok(example.has(name), `${name} não consta no .env.example`);
  }
});
test('os valores do .env.example são os padrões do compose', () => {
  for (const [, name, def] of compose.matchAll(/\$\{([A-Z0-9_]+):-([^}]+)\}/g)) {
    assert.equal(example.get(name), def, `${name}: .env.example diferente do padrão do compose`);
  }
});

// Guarda de worktree (ADR 0083).
const guardPath = 'docker/guarda-worktree.sh';
test('o guarda-worktree recebe os três *_CONTEXT e a liberação, e o flyway, o backend e o frontend esperam por ele', () => {
  const guarda = services().find((s) => s.name === 'guarda-worktree');
  assert.ok(guarda, 'serviço guarda-worktree ausente');
  assert.doesNotMatch(guarda.text, /^ {4}profiles:/m, 'o guarda sobe no up padrão');
  assert.match(guarda.text, /^ {4}restart:\s*['"]?no['"]?\s*$/m);
  assert.match(guarda.text, /^ {4}network_mode:\s*none\s*$/m);
  assert.match(guarda.text, /^ {4}image:\s*\*postgres-image\s*$/m);
  assert.match(guarda.text, /^ {6}- \.\/docker\/guarda-worktree\.sh:\/guarda\/guarda-worktree\.sh:ro\s*$/m);
  for (const [nome, def] of [
    ['BACKEND_CONTEXT', '../boleto-backend'],
    ['MIGRATIONS_CONTEXT', '../boleto-migrations'],
    ['FRONTEND_CONTEXT', '../boleto-frontend'],
    ['BOLETO_PERMITIR_WORKTREE', '0'],
  ]) {
    assert.ok(guarda.text.includes(`      ${nome}: \${${nome}:-${def}}`), `${nome} não chega ao guarda com o mesmo padrão`);
  }
  for (const nome of ['flyway', 'backend', 'frontend']) {
    const s = services().find((x) => x.name === nome);
    assert.match(
      s.text,
      /^ {6}guarda-worktree:\s*\n {8}condition:\s*service_completed_successfully\s*$/m,
      `${nome} não espera o guarda-worktree`,
    );
  }
  assert.ok(existsSync(resolve(root, guardPath)), `${guardPath} ausente`);
});
// Roda o script de verdade com `sh` (Linux, macOS, Git Bash). Sem `sh` no PATH, o teste é pulado.
const sh = spawnSync('sh', ['-c', 'exit 0']);
const semSh = sh.error ? 'sh não encontrado no PATH' : false;
function rodaGuarda(env) {
  const r = spawnSync('sh', [resolve(root, guardPath)], {
    env: { PATH: process.env.PATH, ...env },
    encoding: 'utf8',
  });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}
test('o guarda aceita os contextos padrão', { skip: semSh }, () => {
  const r = rodaGuarda({
    BACKEND_CONTEXT: '../boleto-backend',
    MIGRATIONS_CONTEXT: '../boleto-migrations',
    FRONTEND_CONTEXT: '../boleto-frontend',
    BOLETO_PERMITIR_WORKTREE: '0',
  });
  assert.equal(r.code, 0, r.out);
});
test('o guarda recusa cada *_CONTEXT dentro de .worktrees, com mensagem em português', { skip: semSh }, () => {
  const ok = {
    BACKEND_CONTEXT: '../boleto-backend',
    MIGRATIONS_CONTEXT: '../boleto-migrations',
    FRONTEND_CONTEXT: '../boleto-frontend',
    BOLETO_PERMITIR_WORKTREE: '0',
  };
  for (const [nome, valor] of [
    ['FRONTEND_CONTEXT', 'C:\\ws\\boleto-frontend\\.worktrees\\task-13-cobertura'],
    ['BACKEND_CONTEXT', '/ws/boleto-backend/.worktrees/x'],
    ['MIGRATIONS_CONTEXT', '../boleto-migrations/.worktrees/y'],
  ]) {
    const r = rodaGuarda({ ...ok, [nome]: valor });
    assert.equal(r.code, 1, `${nome} dentro de .worktrees devia falhar: ${r.out}`);
    assert.ok(r.out.includes(`${nome}=${valor}`), `a mensagem não cita ${nome}: ${r.out}`);
    assert.match(r.out, /ERRO: caminho de build dentro de \.worktrees/);
    assert.match(r.out, /BOLETO_PERMITIR_WORKTREE=1/);
  }
});
test('o guarda deixa passar com BOLETO_PERMITIR_WORKTREE=1 e só com o valor 1', { skip: semSh }, () => {
  const wt = {
    BACKEND_CONTEXT: '/ws/boleto-backend/.worktrees/x',
    MIGRATIONS_CONTEXT: '../boleto-migrations',
    FRONTEND_CONTEXT: '../boleto-frontend',
  };
  assert.equal(rodaGuarda({ ...wt, BOLETO_PERMITIR_WORKTREE: '1' }).code, 0);
  for (const v of ['0', 'true', 'sim', '']) {
    assert.equal(rodaGuarda({ ...wt, BOLETO_PERMITIR_WORKTREE: v }).code, 1, `valor "${v}" não deve liberar`);
  }
});
test('a CI do boleto-docs exercita o guarda no Compose (padrão, recusa e liberação)', () => {
  const ci = read('.github/workflows/ci.yml');
  assert.match(ci, /docker compose run --rm --no-deps guarda-worktree/);
  assert.match(ci, /BOLETO_PERMITIR_WORKTREE=1 docker compose run --rm --no-deps guarda-worktree/);
});