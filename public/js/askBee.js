(() => {
  const form = document.getElementById('askbee-chat');
  const status = document.getElementById('askbee-status');
  const { csrf } = JSON.parse(document.getElementById('taskbee-appearance').textContent);

  function formatarResposta(destino, texto) {
    destino.replaceChildren();
    let lista;
    for (const linha of String(texto ?? '').split(/\r?\n/)) {
      const item = linha.match(/^\s*(?:(\d+)[.)]|[-*•])\s+(.+)$/u);
      const tipo = item && (item[1] ? 'ol' : 'ul');
      if (!tipo) lista = null;
      if (!linha.trim()) continue;

      if (tipo && lista?.localName !== tipo) {
        lista = document.createElement(tipo);
        if (tipo === 'ol') lista.start = Number(item[1]);
        destino.append(lista);
      }

      const bloco = document.createElement(item ? 'li' : 'p');
      const partes = (item ? item[2] : linha.trim()).split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/);
      partes.forEach((parte, indice) => {
        if (indice % 2 === 0) {
          bloco.append(document.createTextNode(parte));
          return;
        }
        const destaque = document.createElement(parte.startsWith('**') ? 'strong' : 'code');
        const margem = destaque.localName === 'strong' ? 2 : 1;
        destaque.textContent = parte.slice(margem, -margem);
        bloco.append(destaque);
      });
      (lista || destino).append(bloco);
    }
  }

  const offer = document.getElementById('askbee-classification');
  if (offer) {
    const fields = [
      { key: 'tipo', label: 'Tipo sugerido', select: document.getElementById('tipo') },
      { key: 'categoria', label: 'Tema sugerido', select: document.getElementById('category_id') }
    ];
    const title = document.getElementById('titulo');
    const description = document.getElementById('descricao');
    const announcement = document.getElementById('askbee-classification-status');
    let timer;
    let request;
    let suggestions = {};
    const isChosen = field => field.key === 'categoria' ? Boolean(field.select.value) : field.select.dataset.escolhido === 'true';

    function showSuggestions() {
      const labels = [];
      for (const field of fields) {
        const suggestion = suggestions[field.key];
        const option = suggestion && [...field.select.options].find(item => item.value === String(suggestion.id));
        field.option = isChosen(field) ? null : option;
        field.row.hidden = !field.option;
        if (!field.option) continue;
        const label = `${field.label}: ${field.option.textContent.trim()}`;
        field.row.querySelector('p').textContent = label;
        field.button.hidden = field.select.value === field.option.value;
        labels.push(label);
      }
      offer.hidden = labels.length === 0;
      announcement.textContent = labels.join('. ');
    }

    function refresh() {
      clearTimeout(timer);
      request?.abort();
      suggestions = {};
      showSuggestions();
      if (fields.every(isChosen) || `${title.value} ${description.value}`.trim().length < 6) return;
      timer = setTimeout(async () => {
        const controller = new AbortController();
        request = controller;
        try {
          const response = await fetch('/api/askbee/classificacao', {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf },
            body: JSON.stringify({ titulo: title.value, descricao: description.value.slice(0, 800) }),
            signal: controller.signal
          });
          if (!response.ok) return;
          const result = await response.json();
          if (controller.signal.aborted) return;
          suggestions = result;
          showSuggestions();
        } catch { /* O formulário continua disponível para preenchimento manual. */ }
      }, 1000);
    }

    for (const field of fields) {
      field.row = offer.querySelector(`[data-suggestion="${field.key}"]`);
      field.button = field.row.querySelector('button');
      field.select.addEventListener('change', () => {
        field.select.dataset.escolhido = 'true';
        if (!isChosen(field)) refresh();
        else showSuggestions();
      });
      field.button.addEventListener('click', () => {
        if (!field.option) return;
        field.select.value = field.option.value;
        field.select.dataset.escolhido = 'true';
        field.select.focus();
        showSuggestions();
      });
    }
    title.addEventListener('input', refresh);
    description.addEventListener('input', refresh);
    refresh();
  }
  const ticket = document.getElementById('askbee-ticket');
  if (ticket) ticket.addEventListener('click', async () => {
    const result = document.getElementById('askbee-ticket-result');
    ticket.disabled = true;
    result.textContent = 'Gerando orientação…';
    try {
      const response = await fetch(`/api/askbee/chamados/${ticket.dataset.ticket}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf }, body: '{}'
      });
      const data = await response.json();
      if (response.ok) formatarResposta(result, data.texto);
      else result.textContent = data.erro || 'Não foi possível gerar a sugestão.';
    } catch {
      result.textContent = 'Não foi possível gerar a sugestão.';
    } finally { ticket.disabled = false; }
  });
  if (!form) return;
  const answer = document.getElementById('askbee-answer');
  const button = form.querySelector('button');
  const question = document.getElementById('askbee-question');
  const sent = document.getElementById('askbee-sent-question');
  const conversation = sent.closest('.askbee-conversation');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    sent.textContent = question.value.trim();
    conversation.hidden = false;
    button.disabled = true;
    status.textContent = 'Consultando a base de conhecimento…';
    answer.replaceChildren();
    try {
      const response = await fetch('/api/askbee/perguntar', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf },
        body: JSON.stringify({ pergunta: sent.textContent, permitirWeb: document.getElementById('askbee-web')?.checked === true })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.erro || 'Não foi possível consultar o AskBee.');
      status.textContent = data.origem ? `Fonte: ${data.origem}` : '';
      formatarResposta(answer, data.texto);
      if (data.fontes?.length) {
        const sources = document.createElement('ul');
        for (const source of data.fontes) {
          const link = document.createElement('a');
          link.href = source.url;
          link.textContent = source.titulo;
          const item = document.createElement('li');
          item.append(link);
          sources.append(item);
        }
        answer.append(sources);
      }
      if (data.searchSuggestions) {
        const frame = document.createElement('iframe');
        frame.title = 'Sugestões de pesquisa do Google';
        frame.className = 'askbee-search-suggestions';
        frame.setAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox');
        frame.srcdoc = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: https://www.google.com https://www.gstatic.com; base-uri 'none'; form-action 'none'"><base target="_blank">${data.searchSuggestions}`;
        answer.append(frame);
      }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
})();
