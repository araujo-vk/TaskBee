const periodos = new Map([['7', 7], ['30', 30], ['90', 90], ['todos', null]]);

function normalizarPeriodo(periodo, padrao = '') {
  return periodos.has(periodo) ? periodo : padrao;
}

function filtroPeriodo(periodo) {
  const dias = periodos.get(periodo);
  return dias
    ? { clausula: ' AND t.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)', parametros: [dias] }
    : { clausula: '', parametros: [] };
}

module.exports = { normalizarPeriodo, filtroPeriodo };
