# i-beer 2.0

Distribuidora de bebidas com catálogo responsivo, sacola, pedidos, estoque e painel administrativo. Implementação independente em JavaScript. A branch master preserva o projeto Ionic inicial.

## Demonstração

[▶ Assistir ao vídeo de demonstração (MP4 · 25 segundos)](docs/media/demonstracao.mp4)

O vídeo mostra um pedido real no ambiente de demonstração: seleção de produtos, sacola, confirmação do pedido, gestão pelo painel, acompanhamento da entrega e consulta ao estoque. Todos os dados são fictícios.

## Telas do sistema

### Catálogo web

![Catálogo da distribuidora](docs/media/catalogo.jpg)

| Sacola e finalização | Acompanhamento do pedido |
| --- | --- |
| ![Sacola e finalização](docs/media/sacola.jpg) | ![Acompanhamento do pedido](docs/media/acompanhamento.jpg) |

| Painel de pedidos | Controle de estoque |
| --- | --- |
| ![Painel de pedidos](docs/media/painel-pedidos.jpg) | ![Controle de estoque](docs/media/estoque.jpg) |

### Catálogo web responsivo

<img src="docs/media/catalogo-mobile.jpg" alt="Catálogo web em largura de celular" width="280">

Capturas feitas no navegador com produtos de exemplo. A versão mobile acima representa o site responsivo. O aplicativo Expo ainda não foi testado em dispositivo físico.

## Stack

- Web: React 19 + Vite 8, CSS próprio.
- Backend: Node.js 24, Express 5, MySQL 8 (SQLite local), Socket.IO.
- Mobile opcional: Expo 58 + React Native 0.88 + React Navigation 7.
- Sem Docker, TypeScript, TailwindCSS ou Expo Router.

## Executar localmente

Use Node.js 24 e npm. Em três terminais, a partir da raiz:

```sh
cd backend
npm ci
npm test
npm run dev
```

A API responde em http://localhost:3000/catalog. O banco SQLite local é criado automaticamente. A chave de acesso temporária é exibida no terminal e muda quando o servidor é reiniciado. Para manter a chave, copie .env.example para .env e defina ADMIN_KEY.

```sh
cd web
npm ci
npm run dev
```

Acesse http://localhost:5173 para o catálogo e http://localhost:5173/admin para a gestão. A URL da API pode ser definida em web/.env (VITE_API_URL).

Para testar o app em um celular, configure mobile/.env, substitua o IP de exemplo pelo IPv4 do computador na mesma rede Wi-Fi e permita acesso à porta 3000. Use Expo Go compatível com SDK 58.

```sh
cd mobile
npm ci
npm run dev
```

## Fluxo

1. No painel, cadastre produtos com nome, categoria, volume, preço em reais, estoque, URL HTTPS da foto, indicador de álcool e publicação.
2. O cliente seleciona produtos, informa contato/endereço e escolhe como pagar no recebimento. Taxa inicial de R$ 6,00 (backend/domain.js).
3. A API recalcula valores, valida quantidade e reserva estoque em transação. O SQLite serializa escritas e o MySQL usa bloqueio por linha.
4. O painel recebe o pedido e avança Recebido → Separando → Saiu para entrega → Entregue. Antes do despacho, cancelar devolve o estoque automaticamente. Em caso de devolução após despacho, é necessário tratamento operacional e ajuste manual de estoque (não há fluxo de devolução ainda).
5. O cliente acompanha o último pedido por identificador privado. O endpoint público exibe etapas e itens, sem nome, telefone ou endereço.
6. Venda de bebidas alcoólicas requer confirmação de maioridade no checkout e confirmação do operador de que o documento foi verificado na entrega. A confirmação não é prova de identidade.

## Hospedagem cPanel + MySQL

Crie banco MySQL e usuário dedicado, configure a aplicação Node 24 em subdomínio HTTPS na raiz, instale dependências com npm ci --omit=dev na pasta backend e use server.js ou npm start. Configure NODE_ENV=production, MYSQL_URL=mysql://usuario:senha@localhost:3306/banco, ADMIN_KEY (24+ caracteres aleatórios), WEB_ORIGINS=https://seu-dominio e PORT fornecida pelo provedor. Use uma instância de backend para os eventos em tempo real. O proxy deve encaminhar /socket.io/ e a API. Não publique credenciais no GitHub ou front-end.

Configure VITE_API_URL com o domínio da API e execute npm ci && npm run build em web; publique o conteúdo de web/dist no document root. O .htaccess incluído redireciona rotas como /admin para index.html quando mod_rewrite estiver disponível. O segredo ADMIN_KEY é utilizado somente no painel após login, em memória. Proteja o painel e a API com HTTPS.

As tabelas ibeer_products, ibeer_orders e ibeer_settings são criadas na inicialização. O catálogo de exemplo é carregado apenas no modo local em banco novo. Não migra dados antigos (o projeto anterior não tem banco).

## Validação e limites

- Backend: npm test valida autenticação, adulteração de preços, confirmação de maioridade, reserva e restauração de estoque, concorrência e transições de pedido.
- Web: npm run build.
- Mobile: npx expo export --platform android --platform ios.

Este é um MVP de uma única distribuidora. Antes de atender clientes reais, configure região de entrega, horários, proteção contra pedidos repetidos em falhas de rede, contas individuais dos operadores, auditoria e retenção de dados, backups, impostos/regras de venda e validação real de idade. Não inclui gateway financeiro, GPS, emissão fiscal ou app de entregador. O painel exibe os últimos 250 pedidos, priorizando os ativos; o indicador de receita representa os entregues carregados, não faturamento contábil. O modo local SQLite é para demonstração. Valide o MySQL no seu servidor e o aplicativo em celulares físicos. Fotos devem ser cadastradas pela própria distribuidora; os produtos locais de exemplo usam marcadores neutros.
