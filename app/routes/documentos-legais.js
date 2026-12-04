module.exports = function (app) {
  app.get('/politica-de-privacidade', (_req, res) => {
    res.render('documento-legal', {
      titulo: 'Política de Privacidade',
      documento: 'legais/privacidade',
      outroDocumento: { href: '/termos-de-uso', titulo: 'Termos de Uso' }
    });
  });

  app.get('/termos-de-uso', (_req, res) => {
    res.render('documento-legal', {
      titulo: 'Termos de Uso',
      documento: 'legais/termos',
      outroDocumento: { href: '/politica-de-privacidade', titulo: 'Política de Privacidade' }
    });
  });
};
