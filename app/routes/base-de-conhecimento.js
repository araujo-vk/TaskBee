const { registrarLog } = require('../../config/logger');
const { exigirPerfis, possuiPerfil } = require('../../config/roleMiddleware');
const { comTransacao } = require('../../config/transaction');

module.exports = function (app) {
  app.get('/base-de-conhecimento', async (req, res) => {
    const usuario = req.session.usuarioLogado;
    if (!usuario) return res.redirect('/login');
    const busca = String(req.query.busca || '').trim().slice(0, 100);
    try {
      let sql = `
        SELECT a.id, a.title, a.content, a.views_count, a.created_at, c.name AS categoria, u.name AS autor
        FROM kb_articles a
        LEFT JOIN kb_categories c ON c.id = a.kb_category_id AND c.tenant_id = a.tenant_id
        LEFT JOIN users u ON u.id = a.created_by AND u.tenant_id = a.tenant_id
        WHERE a.tenant_id = ? AND a.is_published = TRUE`;
      const parametros = [usuario.tenantId];
      if (busca) {
        sql += ' AND (a.title LIKE ? OR a.content LIKE ? OR c.name LIKE ?)';
        parametros.push(`%${busca}%`, `%${busca}%`, `%${busca}%`);
      }
      sql += ' ORDER BY a.updated_at DESC, a.created_at DESC';
      const [[artigos], [categorias]] = await Promise.all([
        req.db.query(sql, parametros),
        req.db.query('SELECT id, name FROM kb_categories WHERE tenant_id = ? ORDER BY name', [usuario.tenantId])
      ]);
      return res.render('base-de-conhecimento', {
        artigos, categorias, busca, equipe: possuiPerfil(usuario, 1, 2, 3),
        erro: req.query.erro || null,
        sucesso: req.query.excluido === '1' ? 'Artigo excluído.' : req.query.sucesso || null
      });
    } catch (erro) {
      console.error('Erro ao carregar base de conhecimento:', erro);
      return res.status(500).send('Não foi possível carregar a base de conhecimento.');
    }
  });

  app.post('/base-de-conhecimento/categorias', async (req, res) => {
    const usuario = req.session.usuarioLogado;
    if (!possuiPerfil(usuario, 1, 2, 3)) return res.redirect('/erro/403');
    const nome = String(req.body.nome || '').trim();
    if (!nome || nome.length > 100) return res.status(400).send('Categoria inválida.');
    await req.db.query('INSERT INTO kb_categories (tenant_id, name) VALUES (?, ?)', [usuario.tenantId, nome]);
    return res.redirect('/base-de-conhecimento?sucesso=Categoria criada.');
  });

  app.post('/base-de-conhecimento/artigos', async (req, res) => {
    const usuario = req.session.usuarioLogado;
    if (!possuiPerfil(usuario, 1, 2, 3)) return res.redirect('/erro/403');
    const titulo = String(req.body.titulo || '').trim();
    const conteudo = String(req.body.conteudo || '').trim();
    const categoriaId = Number(req.body.categoria_id) || null;
    if (!titulo || titulo.length > 200 || conteudo.length < 20) return res.status(400).send('Informe título e conteúdo com ao menos 20 caracteres.');
    if (categoriaId) {
      const [categoria] = await req.db.query('SELECT id FROM kb_categories WHERE id = ? AND tenant_id = ?', [categoriaId, usuario.tenantId]);
      if (!categoria.length) return res.status(400).send('Categoria inválida.');
    }
    const [resultado] = await req.db.query(`
      INSERT INTO kb_articles (tenant_id, title, content, kb_category_id, created_by, is_published)
      VALUES (?, ?, ?, ?, ?, TRUE)
    `, [usuario.tenantId, titulo, conteudo, categoriaId, usuario.id]);
    return res.redirect(`/base-de-conhecimento/${resultado.insertId}`);
  });

  app.get('/base-de-conhecimento/:id', async (req, res) => {
    const usuario = req.session.usuarioLogado;
    if (!usuario) return res.redirect('/login');
    try {
      const artigo = await comTransacao(req.db, async conexao => {
        const parametros = [req.params.id, usuario.tenantId];
        const [artigos] = await conexao.query(`
          SELECT a.id, a.title, a.content, a.views_count, a.created_at, c.name AS categoria, u.name AS autor
          FROM kb_articles a
          LEFT JOIN kb_categories c ON c.id = a.kb_category_id AND c.tenant_id = a.tenant_id
          LEFT JOIN users u ON u.id = a.created_by AND u.tenant_id = a.tenant_id
          WHERE a.id = ? AND a.tenant_id = ? AND a.is_published = TRUE
        `, parametros);
        if (!artigos.length) return null;
        const [visualizacao] = await conexao.query(`
          UPDATE kb_articles SET views_count = COALESCE(views_count, 0) + 1
          WHERE id = ? AND tenant_id = ? AND is_published = TRUE
        `, parametros);
        return visualizacao.affectedRows ? artigos[0] : null;
      });
      if (!artigo) return res.redirect('/erro/404');
      return res.render('artigo-conhecimento', {
        artigo, podeExcluir: possuiPerfil(usuario, 1, 2), feedbackRegistrado: req.query.feedback === 'ok'
      });
    } catch (erro) {
      return res.status(500).send('Não foi possível abrir o artigo.');
    }
  });

  app.post('/base-de-conhecimento/:id/feedback', async (req, res) => {
    const usuario = req.session.usuarioLogado;
    if (!usuario) return res.redirect('/login');
    const util = req.body.util === '1';
    const dados = [usuario.tenantId, req.params.id, usuario.id];
    const registrado = await comTransacao(req.db, async conexao => {
      const [artigos] = await conexao.query(`
        SELECT id FROM kb_articles WHERE id = ? AND tenant_id = ? AND is_published = TRUE FOR UPDATE
      `, [req.params.id, usuario.tenantId]);
      if (!artigos.length) return false;
      await conexao.query('DELETE FROM kb_feedback WHERE tenant_id = ? AND kb_article_id = ? AND user_id = ?', dados);
      await conexao.query('INSERT INTO kb_feedback (tenant_id, kb_article_id, user_id, is_helpful) VALUES (?, ?, ?, ?)', [...dados, util]);
      return true;
    });
    if (!registrado) return res.redirect('/erro/404');
    return res.redirect(`/base-de-conhecimento/${req.params.id}?feedback=ok`);
  });

  app.post('/base-de-conhecimento/:id/excluir', exigirPerfis(1, 2), async (req, res) => {
    const usuario = req.usuario;
    const artigoId = Number(req.params.id);
    if (!Number.isSafeInteger(artigoId) || artigoId <= 0) return res.redirect('/erro/404');

    try {
      const excluido = await comTransacao(req.db, async conexao => {
        const [resultado] = await conexao.query(`
          UPDATE kb_articles SET is_published = FALSE WHERE id = ? AND tenant_id = ? AND is_published = TRUE
        `, [artigoId, usuario.tenantId]);
        if (!resultado.affectedRows) return false;
        await registrarLog(conexao, usuario.tenantId, usuario.id, 'Excluir', 'Artigo', artigoId,
          `Artigo #${artigoId} retirado da base de conhecimento.`, { obrigatorio: true });
        return true;
      });
      return res.redirect(excluido ? '/base-de-conhecimento?excluido=1' : '/erro/404');
    } catch (erro) {
      console.error('Erro ao excluir artigo:', erro);
      return res.status(500).send('Não foi possível excluir o artigo.');
    }
  });
};
