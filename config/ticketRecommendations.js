const { rank } = require('./askBee');

const ticketTypes = [
  {
    id: 'incidente', name: 'Incidente', content: 'indisponível indisponibilidade travou quebrou falhou parou erro apagou queda',
    phrases: ['não funciona', 'não liga', 'não conecta', 'não imprime', 'fora do ar', 'parou de funcionar', 'sem conexão', 'tela azul', 'indisponível', 'travou']
  },
  {
    id: 'requisicao', name: 'Requisição', content: 'solicitação solicito conceder liberar solicitar aquisição cadastro desbloqueio',
    phrases: ['solicitação', 'solicito', 'preciso de acesso', 'liberar acesso', 'criar conta', 'novo usuário', 'instalar software', 'resetar senha', 'redefinir senha', 'novo equipamento', 'preciso de um notebook']
  },
  {
    id: 'problema', name: 'Problema', content: 'recorrente recorrentes repetido repetida recorrência reincidência intermitente',
    phraseWeight: 6,
    phrases: ['causa raiz', 'todo dia', 'todos os dias', 'volta a acontecer', 'recorrente', 'recorrentes', 'já aconteceu várias vezes']
  },
  {
    id: 'mudanca', name: 'Mudança', content: 'migração programada programado implantação reconfiguração substituição atualização',
    phrases: ['manutenção programada', 'janela de manutenção', 'atualização planejada', 'atualizar servidor', 'trocar infraestrutura', 'mudança planejada', 'migração']
  },
  { id: 'outro', name: 'Outro' }
];

// Os termos complementam os nomes das categorias existentes na empresa.
const categoryHints = [
  { names: /\bhardware\b/i, terms: 'computador notebook monitor teclado mouse bateria fonte' },
  { names: /impressor|impress[aã]o|perif[eé]rico/i, terms: 'impressora impressoras impressão imprimir toner cartucho scanner' },
  { names: /\bredes?\b|conectividade|internet/i, terms: 'vpn wifi internet roteador conexão conectividade switch dns wi-fi', phrases: ['wi fi', 'rede sem conexão'] },
  { names: /software|sistemas?|aplica[cç][aã]o/i, terms: 'aplicativo programa instalação licença erp sistema' },
  { names: /acesso|identidade|autentica[cç][aã]o/i, terms: 'senha senhas conta login autenticação credencial mfa permissão', phrases: ['reset de senha', 'dois fatores'] },
  { names: /e[- ]?mail|colabora[cç][aã]o|correio/i, terms: 'email mail outlook correio mensagem calendário teams', phrases: ['caixa postal', 'e-mail'] }
];

function recommendTicket(title, description, categories) {
  const text = `${title} ${description}`;
  const [type] = rank(text, ticketTypes, { uniqueBest: true });
  const candidates = categories.map(category => {
    const matching = categoryHints.filter(hint => hint.names.test(category.name));
    return {
      id: category.id,
      title: category.name,
      content: matching.map(hint => hint.terms).join(' '),
      phrases: matching.flatMap(hint => hint.phrases || [])
    };
  });
  const [category] = rank(text, candidates, { uniqueBest: true, minScore: 1 });
  return {
    tipo: type ? { id: type.id, nome: type.name } : null,
    categoria: category ? { id: category.id, nome: category.title } : null
  };
}

module.exports = { ticketTypes, recommendTicket };
