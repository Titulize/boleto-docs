// Regras do dashboard provisionado "Boleto: backend" (ADR 0058) que não podem regredir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');
const raw = read('observabilidade/dashboards/boleto-backend.json');
const dash = JSON.parse(raw);

// Todo painel e alvo, inclusive aninhados.
const panels = [];
const walk = (list) => {
  for (const p of list ?? []) {
    panels.push(p);
    walk(p.panels);
  }
};
walk(dash.panels);
const exprs = panels.flatMap((p) => (p.targets ?? []).map((t) => t.expr).filter(Boolean));

test('o dashboard tem uid e título fixos e vem de arquivo (não editável pela interface)', () => {
  assert.equal(dash.uid, 'boleto-backend');
  assert.equal(dash.title, 'Boleto: backend');
  assert.equal(dash.editable, false);
  assert.ok(panels.length >= 10);
  assert.equal(new Set(panels.map((p) => p.id)).size, panels.length, 'ids de painel repetidos');
});

test('só referencia os datasources prometheus, loki e tempo, por uid', () => {
  const uids = new Set();
  const visit = (v) => {
    if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === 'object') {
      if ('datasource' in v) {
        assert.equal(typeof v.datasource, 'object', 'datasource deve ser { type, uid }');
        uids.add(v.datasource.uid);
      }
      Object.values(v).forEach(visit);
    }
  };
  visit(dash);
  assert.ok(uids.size > 0);
  for (const uid of uids) assert.ok(['prometheus', 'loki', 'tempo'].includes(uid), `datasource inesperado: ${uid}`);
  assert.ok(uids.has('prometheus') && uids.has('loki') && uids.has('tempo'),
    'dashboard deve referenciar prometheus, loki e tempo');
});

test('tem os painéis pedidos: latência, erros, logins, bloqueios, limites, falha de e-mail e logs', () => {
  const titles = panels.map((p) => p.title.toLowerCase());
  for (const parte of ['latência', 'erro', 'logins por resultado', 'bloqueios', 'limites excedidos', 'falhas de envio de e-mail por tipo', 'logs do backend']) {
    assert.ok(titles.some((t) => t.includes(parte)), `falta o painel com "${parte}"`);
  }
});

test('a métrica de falha de e-mail do Task 10 está no dashboard', () => {
  assert.ok(exprs.some((e) => /boleto_email_envio_total\{[^}]*resultado="falha"/.test(e)));
});

test('as métricas próprias e as séries HTTP seguem os nomes do ADR 0058', () => {
  for (const nome of ['boleto_login_total', 'boleto_conta_bloqueios_total', 'boleto_limite_excedido_total', 'boleto_email_envio_total', 'http_server_requests_seconds_bucket', 'http_server_requests_seconds_count']) {
    assert.ok(exprs.some((e) => e.includes(nome)), `nenhuma consulta usa ${nome}`);
  }
});

test('o painel de logs filtra o Loki por traceId com uma variável do dashboard', () => {
  const logs = panels.find((p) => p.type === 'logs');
  assert.ok(logs);
  assert.equal(logs.datasource.uid, 'loki');
  assert.match(logs.targets[0].expr, /trace_id=~"\$traceId"/);
  assert.ok(dash.templating.list.some((v) => v.name === 'traceId'));
});

test('nenhuma consulta usa rótulo que identifique pessoa (e-mail, CPF, token, senha, IP, ids)', () => {
  const proibidos = ['email', 'cpf', 'token', 'senha', 'ip', 'client_ip', 'usuario_id', 'usuarioid', 'empresa_id', 'empresaid', 'user_id', 'tenant_id'];
  for (const expr of exprs.filter((e) => !e.startsWith('{'))) {
    // nomes de rótulo em `by (...)`, `without (...)` e nos seletores `{rotulo="valor"}`
    const labels = [
      ...[...expr.matchAll(/\b(?:by|without)\s*\(([^)]*)\)/g)].flatMap((m) => m[1].split(',')),
      ...[...expr.matchAll(/\{([^}]*)\}/g)].flatMap((m) => [...m[1].matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s*(?:=~|!=|!~|=)/g)].map((x) => x[1])),
    ].map((l) => l.trim().toLowerCase());
    for (const l of labels) assert.ok(!proibidos.includes(l), `rótulo proibido "${l}" em: ${expr}`);
  }
  for (const p of panels) {
    for (const t of p.targets ?? []) {
      for (const proibido of ['{{email}}', '{{cpf}}', '{{token}}', '{{ip}}', '{{usuario']) {
        assert.ok(!(t.legendFormat ?? '').toLowerCase().includes(proibido), `legenda proibida em ${p.title}`);
      }
    }
  }
});

test('o provider de provisionamento aponta para a pasta montada pelo compose e não deixa editar pela interface', () => {
  const yaml = read('observabilidade/provisionamento/dashboards.yaml');
  assert.match(yaml, /^apiVersion: 1$/m);
  assert.match(yaml, /^ {6}path: \/otel-lgtm\/boleto-dashboards$/m);
  assert.match(yaml, /^ {4}allowUiUpdates: false$/m);
  assert.match(yaml, /^ {4}type: file$/m);
  const compose = read('docker-compose.yml');
  assert.ok(compose.includes('./observabilidade/dashboards:/otel-lgtm/boleto-dashboards:ro'));
  assert.ok(compose.includes('./observabilidade/provisionamento/dashboards.yaml:/otel-lgtm/grafana/conf/provisioning/dashboards/boleto.yaml:ro'));
});
