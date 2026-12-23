# Mão de Vaca

Aplicativo de gestão financeira familiar, mobile-first.

## MVP de teste

- Dashboard mensal com receitas, despesas e saldo.
- Cadastro, edição e exclusão de lançamentos.
- Categorias personalizáveis.
- Filtro por mês, tipo e categoria.
- Cadastro de cartões de crédito (somente os quatro últimos dígitos) e vínculo das despesas no crédito ao cartão.
- Exportação e importação de backup em JSON.
- Aplicativo instalável (PWA): tela cheia, ícone na tela inicial, barra de abas inferior, modo escuro e funcionamento offline após a primeira visita.
- Armazenamento local no navegador (localStorage).

## Instalar no iPhone

1. Abra o endereço publicado no Safari.
2. Na Visão geral, exporte um backup dos dados atuais.
3. Toque em **Compartilhar** e depois em **Adicionar à Tela de Início**.
4. Abra o Mão de Vaca pelo ícone e importe o backup exportado no passo 2. Isso é necessário porque o iOS guarda os dados do aplicativo separados dos dados do Safari.

No Android/Chrome, use a opção **Instalar aplicativo** do navegador quando ela aparecer.

## Executar

Abra `index.html` em um navegador ou execute `python -m http.server 8000` e acesse http://localhost:8000.

## Limitações

Esta versão é um protótipo local. Não possui login, sincronização entre dispositivos ou conexão bancária/Open Finance. Os dados ficam no navegador do dispositivo e podem ser perdidos ao limpar os dados do site; exporte backups regularmente pela Visão geral. O total do cartão soma todas as despesas lançadas nele, sem fechamento de fatura ou pagamento — esse cálculo ainda será modelado.
