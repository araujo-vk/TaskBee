const test = require('node:test');
const assert = require('node:assert/strict');

const rotas = new Map();
require('../app/routes/chamados')({
  get: (caminho, handler) => rotas.set(`GET ${caminho}`, handler),
  post: (caminho, handler) => rotas.set(`POST ${caminho}`, handler)
});

const usuario = { id: 3, tenantId: 1, roleId: 3 };

function ambiente({ statusId = 1, autor = usuario } = {}) {
  const comandos = [];
  const ticket = { id: 65, requester_id: 4, assigned_to: 3, title: 'Chamado de teste', status_id: statusId };
  const conexao = {
    async query(sql, parametros) {
      comandos.push({ sql, parametros });
      if (sql.includes('FROM tickets')) return [[ticket]];
      if (sql.includes('FROM statuses')) return [[
        { id: 1, name: 'Aberto' }, { id: 2, name: 'Em Andamento' },
        { id: 3, name: 'Resolvido' }, { id: 4, name: 'Fechado' }
      ]];
      if (sql.includes('FROM users')) return [[{ id: 4 }]];
      return [{ insertId: 12 }];
    },
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {}
  };
  const req = {
    session: { usuarioLogado: autor }, params: { id: '65' },
    db: { query: conexao.query, async getConnection() { return conexao; } }
  };
  const res = { locals: {}, redirect(destino) { this.destino = destino; } };
  return { req, res, comandos };
}

test('estado em andamento não registra primeira resposta e salvar o estado atual é uma operação neutra', async () => {
  const atualizar = rotas.get('POST /chamados/:id/status');
  const { req, res, comandos } = ambiente();
  req.body = { status_id: '2' };
  await atualizar(req, res);
  assert.ok(comandos.some(c => c.sql.includes('INSERT INTO ticket_history')));
  assert.ok(!comandos.some(c => c.sql.includes('responded_at')));

  comandos.length = 0;
  req.body.status_id = '1';
  await atualizar(req, res);
  assert.equal(comandos.length, 1);
});

test('finalização exige solução pública e notifica com o nome real do estado', async () => {
  const atualizar = rotas.get('POST /chamados/:id/status');
  const { req, res, comandos } = ambiente();
  req.body = { status_id: '4', solucao: '   ' };
  await atualizar(req, res);
  assert.match(res.destino, /erroStatus=solucao/);
  assert.ok(!comandos.some(c => /\b(INSERT|UPDATE)\b/.test(c.sql.replace('FOR UPDATE', ''))));

  comandos.length = 0;
  req.body.solucao = 'Reconectei a VPN.';
  await atualizar(req, res);
  const comentario = comandos.find(c => c.sql.includes('INSERT INTO ticket_comments'));
  assert.deepEqual(comentario.parametros, [1, 65, 3, 'Solução registrada:\nReconectei a VPN.', false]);
  assert.ok(comandos.some(c => c.sql.includes('st.responded_at IS NULL')));
  const notificacao = comandos.find(c => c.sql.includes('INSERT INTO notifications'));
  assert.equal(notificacao.parametros[2], 'Chamado Fechado');
  assert.match(notificacao.parametros[3], /“Fechado”/);
});

test('somente comentário público da equipe para outra pessoa registra primeira resposta', async () => {
  for (const [autor, interno, registraResposta] of [
    [usuario, '1', false], [usuario, undefined, true],
    [{ ...usuario, id: 4, roleId: 4 }, undefined, false],
    [{ ...usuario, id: 4 }, undefined, false]
  ]) {
    const { req, res, comandos } = ambiente({ autor });
    req.body = { comentario: 'Comentário de teste', interno };
    await rotas.get('POST /chamados/:id/comentarios')(req, res);
    assert.ok(comandos.some(c => c.sql.includes('INSERT INTO ticket_comments')));
    const resposta = comandos.find(c => c.sql.includes('st.responded_at IS NULL'));
    assert.equal(Boolean(resposta), registraResposta);
    if (resposta) assert.deepEqual(resposta.parametros, [1, 65, 12]);
  }
});

test('período do dashboard se aplica à listagem e à contagem paginada', async () => {
  const chamadas = [];
  const req = {
    session: { usuarioLogado: usuario }, query: { periodo: '7', dashboard: 'abertos', pagina: '2' },
    db: { async query(sql, parametros) {
      chamadas.push({ sql, parametros });
      return [sql.includes('COUNT(*)') ? [{ total: 21 }] : []];
    } }
  };
  const res = { render(view, dados) {
    assert.equal(view, 'chamados');
    assert.equal(new URLSearchParams(dados.queryBase).get('periodo'), '7');
    assert.equal(dados.paginaAtual, 2);
  } };
  await rotas.get('GET /chamados')(req, res);
  for (const chamada of chamadas.slice(0, 2)) {
    assert.match(chamada.sql, /DATE_SUB\(NOW\(\), INTERVAL \? DAY\)/);
    assert.deepEqual(chamada.parametros.slice(0, 2), [1, 7]);
  }
});
