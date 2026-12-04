# TaskBee no Power BI

Abra [TaskBee.pbix](TaskBee.pbix) no Power BI Desktop para apresentar com os dados de demonstração já carregados. O arquivo [TaskBee.pbip](TaskBee.pbip) é o projeto editável para acompanhamento no Git. Ao abrir o projeto sem cache, selecione **Atualizar agora** nos avisos sobre relações e dados das tabelas. O relatório tem duas páginas em formato 16:9, **Visão geral** e **SLA e prazos**. A origem aparece no próprio painel.

## Usar os dados do TaskBee

1. Entre no TaskBee como administrador ou gestor e baixe **Exportar chamados** e **Exportar SLA** no Dashboard. Exporte os dois arquivos da mesma empresa e na mesma sessão.
2. Guarde os dois na mesma pasta com os nomes `taskbee-chamados.csv` e `taskbee-sla.csv`.
3. No Power BI Desktop, abra **Transformar dados > Editar parâmetros** e preencha `PastaCSV` com o caminho da pasta. Aplique as alterações e atualize o relatório. Deixe `PastaCSV` vazio para voltar aos dados fictícios.
4. Em futuras atualizações, substitua os dois CSVs nessa pasta e selecione **Atualizar**. O formato esperado é o das exportações atuais do TaskBee, com datas em ISO 8601.

A atualização usa os arquivos locais. Uma conexão direta ao MySQL pelo Power BI Desktop requer o [MySQL Connector/NET](https://learn.microsoft.com/en-us/power-query/connectors/mysql-database).

## Apresentação

- Comece por **Visão geral**. Os filtros de prioridade e status permitem explorar a fila e o volume por mês de abertura.
- Em **SLA e prazos**, os totais de atraso incluem respostas e resoluções registradas depois do prazo, além de prazos vencidos enquanto o chamado está em andamento. O percentual considera somente os chamados concluídos com prazo de resolução registrado.
- O modelo usa o horário de Brasília (UTC−03:00) para mostrar as datas exportadas em UTC. A relação entre as duas tabelas usa o ID do chamado.
- Para apresentar em outra máquina, salve uma cópia em `.pbix` após atualizar os dados desejados. Use a exportação para PDF do Power BI Desktop se precisar de uma versão estática para os slides.
