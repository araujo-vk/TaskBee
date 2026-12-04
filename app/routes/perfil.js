const { registrarLog } = require('../../config/logger');

module.exports = function (app) {
  app.post("/perfil/atualizar", async function (req, res) {
    const usuario = req.session.usuarioLogado;
    const { novoNome } = req.body;

    if (!usuario) return res.redirect('/login');

    try {
      await req.db.query(
        "UPDATE users SET name = ? WHERE id = ? AND tenant_id = ?",
        [novoNome, usuario.id, usuario.tenantId]
      );

      await registrarLog(req.db, usuario.tenantId, usuario.id, 'Atualizar', 'Perfil', usuario.id, `Alterou o nome de perfil para: ${novoNome}`);

      req.session.usuarioLogado.nome = novoNome;

      return res.redirect("/perfil");
    } catch (error) {
      console.error('Erro ao atualizar perfil:', error);
      return res.status(500).send('Não foi possível atualizar o perfil.');
    }
  });
};
