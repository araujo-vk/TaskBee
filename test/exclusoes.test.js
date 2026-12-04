const test = require('node:test');
const assert = require('node:assert/strict');

const rotas = new Map();
const app = { get() {}, post: (caminho, ...handlers) => rotas.set(caminho, handlers) };
require('../app/routes/chamados')(app);
require('../app/routes/base-de-conhecimento')(app);

const exclusoes = [
  {
    rota: '/chamados/:id/excluir', entity: 'Chamado', destino: '/chamados?excluido=1',
    sql: /UPDATE tickets SET deleted_at = NOW\(\) WHERE id = \? AND tenant_id = \? AND deleted_at IS NULL/
  },
  {
    rota: '/base-de-conhecimento/:id/excluir', entity: 'Artigo', destino: '/base-de-conhecimento?excluido=1',
    sql: /UPDATE kb_articles SET is_published = FALSE WHERE id = \? AND tenant_id = \? AND is_published = TRUE/
  }
];

async function executarExclusao(caso, { perfil = 2, id = '65', alterado = true, falhaAuditoria = false } = {}) {
  const operacoes = [];
  const conexao = {
    async beginTransaction() { operacoes.push('iniciar'); },
    async commit() { operacoes.push('confirmar'); },
    async rollback() { operacoes.push('reverter'); },
    release() { operacoes.push('liberar'); },
    async query(sql, valores) {
      if (sql.includes('INSERT INTO audit_logs')) {
        assert.deepEqual(valores.slice(0, 5), [4, 9, 'Excluir', caso.entity, 65]);
        operacoes.push('auditoria');
        if (falhaAuditoria) throw new Error('Indisponibilidade de auditoria simulada');
        return [{ affectedRows: 1 }];
      }
      assert.match(sql, caso.sql);
      assert.deepEqual(valores, [65, 4]);
      operacoes.push('excluir');
      return [{ affectedRows: Number(alterado) }];
    }
  };
  const req = {
    path: caso.rota, params: { id },
    session: perfil ? { usuarioLogado: { id: 9, tenantId: 4, roleId: perfil } } : {},
    db: { async getConnection() { return conexao; } }
  };
  const res = {
    redirect(destino) { this.destino = destino; },
    status(codigo) { this.codigo = codigo; return this; },
    send(mensagem) { this.mensagem = mensagem; }
  };
  const [autorizar, excluir] = rotas.get(caso.rota);
  await autorizar(req, res, () => excluir(req, res));
  return { res, operacoes };
}

test('gestor e administrador excluem apenas da própria empresa com auditoria na mesma transação', async () => {
  for (const caso of exclusoes) {
    for (const perfil of [1, 2]) {
      const { res, operacoes } = await executarExclusao(caso, { perfil });
      assert.equal(res.destino, caso.destino);
      assert.deepEqual(operacoes, ['iniciar', 'excluir', 'auditoria', 'confirmar', 'liberar']);
    }
  }
});

test('exclusão exige sessão, perfil autorizado e identificador válido', async () => {
  for (const caso of exclusoes) {
    for (const [opcoes, destino] of [
      [{ perfil: 0 }, '/login'], [{ perfil: 3 }, '/erro/403'], [{ perfil: 4 }, '/erro/403'],
      [{ id: 'inválido' }, '/erro/404']
    ]) {
      const { res, operacoes } = await executarExclusao(caso, opcoes);
      assert.equal(res.destino, destino);
      assert.deepEqual(operacoes, []);
    }
  }
});

test('registro de outra empresa ou já excluído retorna 404 sem gravar auditoria', async () => {
  for (const caso of exclusoes) {
    const { res, operacoes } = await executarExclusao(caso, { alterado: false });
    assert.equal(res.destino, '/erro/404');
    assert.deepEqual(operacoes, ['iniciar', 'excluir', 'confirmar', 'liberar']);
  }
});

test('falha de auditoria reverte a exclusão', async t => {
  t.mock.method(console, 'error', () => {});
  for (const caso of exclusoes) {
    const { res, operacoes } = await executarExclusao(caso, { falhaAuditoria: true });
    assert.equal(res.codigo, 500);
    assert.deepEqual(operacoes, ['iniciar', 'excluir', 'auditoria', 'reverter', 'liberar']);
  }
});
