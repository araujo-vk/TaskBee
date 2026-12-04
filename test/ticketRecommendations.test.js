const test = require('node:test');
const assert = require('node:assert/strict');
const { recommendTicket } = require('../config/ticketRecommendations');

const categories = [
  { id: 1, name: 'Hardware' },
  { id: 2, name: 'Redes e Conectividade' },
  { id: 3, name: 'Impressoras e Periféricos' },
  { id: 4, name: 'Acesso e Identidade' },
  { id: 5, name: 'ERP Financeiro' }
];

test('a classificação distingue falha pontual, recorrência, solicitação e mudança', () => {
  const scenarios = [
    ['IMPRESSORA NÃO IMPRIME', 'Sem toner', 'incidente', 3],
    ['A VPN não conecta', 'Isso acontece todos os dias.', 'problema', 2],
    ['Preciso de acesso', 'Criar conta para novo usuário.', 'requisicao', 4],
    ['Manutenção programada', 'Migração do roteador no fim de semana.', 'mudanca', 2]
  ];
  for (const [title, description, type, categoryId] of scenarios) {
    const result = recommendTicket(title, description, categories);
    assert.equal(result.tipo?.id, type, title);
    assert.equal(result.categoria?.id, categoryId, title);
  }
});

test('tema personalizado pode ser sugerido e o tipo fica em aberto sem evidência', () => {
  const result = recommendTicket('ERP Financeiro', '', categories);
  assert.equal(result.categoria?.id, 5);
  assert.equal(result.tipo, null);
});

test('empate ou falta de categoria na empresa mantém a seleção manual', () => {
  assert.equal(recommendTicket('Notebook e VPN', '', categories).categoria, null);
  assert.equal(recommendTicket('Impressora não imprime', '', [{ id: 123, name: 'Geral' }]).categoria, null);
  assert.deepEqual(recommendTicket('Preciso de ajuda', '', categories), { tipo: null, categoria: null });
});
