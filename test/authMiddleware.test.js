const test = require('node:test');
const assert = require('node:assert/strict');
const { validarSessao, autorizarRota } = require('../config/authMiddleware');

test('usuário sem sessão é enviado ao login em rota protegida', async () => {
  const req = { path: '/chamados', session: {}, db: {} };
  const res = { locals: {}, redirect(destino) { this.destino = destino; } };
  await validarSessao(req, res, () => autorizarRota(req, res, () => assert.fail('não deveria continuar')));
  assert.equal(res.destino, '/login');
});

test('validação de sessão deixa o visitante chegar ao fallback de rota inexistente', async () => {
  const req = { path: '/pagina-inexistente', session: {} };
  const res = { locals: {} };
  let continuou = false;
  await validarSessao(req, res, () => { continuou = true; });
  assert.equal(continuou, true);
  assert.equal(res.locals.usuarioLogado, null);
});

test('validação da sessão sempre inclui usuário e tenant', async () => {
  const chamadas = [];
  const req = {
    path: '/chamados',
    session: { usuarioLogado: { id: 8, roleId: 3, tenantId: 4 } },
    db: { async query(sql, parametros) {
      chamadas.push({ sql, parametros });
      if (sql.includes('FROM users')) return [[{ name: 'Técnico', role_id: 3, tenant_id: 4, tema: 'system' }]];
      return [[{ total: 0 }]];
    } }
  };
  const res = { locals: {}, redirect(destino) { this.destino = destino; } };
  let continuou = false;
  await validarSessao(req, res, () => autorizarRota(req, res, () => { continuou = true; }));
  assert.equal(continuou, true);
  assert.deepEqual(chamadas[0].parametros, [8, 4]);
  assert.equal(req.usuario.tenantId, 4);
});

test('solicitante autenticado continua sem acesso ao dashboard', () => {
  const req = { path: '/dashboard', usuario: { roleId: 4 } };
  const res = { redirect(destino) { this.destino = destino; } };
  autorizarRota(req, res, () => assert.fail('acesso ao dashboard indevido'));
  assert.equal(res.destino, '/erro/403');
});
