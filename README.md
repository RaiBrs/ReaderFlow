<h1 align="center">ReaderFlow</h1>

<p align="center">Uma biblioteca privada para organizar livros, acompanhar leituras e conectar ideias.</p>

<p align="center">
  <img src="https://img.shields.io/badge/Java-25-30363D?style=flat-square&amp;labelColor=21262D&amp;logo=openjdk&amp;logoColor=F0F6FC" alt="Java 25">
  <img src="https://img.shields.io/badge/Spring%20Boot-21262D?style=flat-square&amp;logo=springboot&amp;logoColor=6DB33F" alt="Spring Boot">
  <img src="https://img.shields.io/badge/PostgreSQL-21262D?style=flat-square&amp;logo=postgresql&amp;logoColor=79C0FF" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/Flyway-21262D?style=flat-square&amp;logo=flyway&amp;logoColor=FF7B72" alt="Flyway">
  <img src="https://img.shields.io/badge/React-21262D?style=flat-square&amp;logo=react&amp;logoColor=61DAFB" alt="React">
  <img src="https://img.shields.io/badge/Vite-21262D?style=flat-square&amp;logo=vite&amp;logoColor=B69BFF" alt="Vite">
  <img src="https://img.shields.io/badge/TypeScript-21262D?style=flat-square&amp;logo=typescript&amp;logoColor=58A6FF" alt="TypeScript">
</p>

## ◇ Funcionalidades

| Área | Funcionalidades |
| --- | --- |
| **Conta** | Cadastro em desenvolvimento, login e logout por sessão. O cadastro público fica fechado em produção. |
| **Biblioteca** | Cadastro, consulta, edição e exclusão com confirmação. A grade usa duas colunas quando há espaço e uma em telas estreitas. |
| **Progresso** | Atualização da página atual, com percentual, páginas restantes e status calculados pela API. |
| **Destaques** | Cadastro, consulta, edição e exclusão de páginas marcadas, anotações e citações, inclusive em livros concluídos. |
| **Mapas de conexões** | Galeria horizontal de mapas que podem ser criados e renomeados. Cada mapa tem suas próprias ligações entre destaques da conta. |

## → Executar localmente

**Pré-requisitos** · Git, Java 25, Maven, Node.js 22.12 ou superior e um banco PostgreSQL dedicado. Use PowerShell 7 para os comandos abaixo.

Crie o banco `ReaderFlow` no PostgreSQL com um usuário que possa aplicar as migrações. Em seguida, clone o repositório e inicie o backend.

```powershell
git clone https://github.com/RaiBrs/ReaderFlow.git
Set-Location ReaderFlow
$env:DB_URL = 'jdbc:postgresql://localhost:5432/ReaderFlow'
$env:DB_USERNAME = Read-Host 'Usuário do PostgreSQL'
$env:DB_PASSWORD = Read-Host -MaskInput 'Senha do PostgreSQL'
mvn.cmd spring-boot:run
```

Use na URL o nome exato do seu banco. No IntelliJ, as mesmas variáveis podem ser definidas na configuração de execução de `ReaderflowApplication`.

Na inicialização, o Flyway aplica as migrações e o Hibernate valida o esquema. A API fica disponível em [localhost:8080](http://localhost:8080).

### Interface web

Com a API em execução e o Node.js instalado, abra um segundo terminal na raiz do repositório.

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Abra o endereço local exibido pelo Vite, normalmente [localhost:5173](http://localhost:5173). O servidor de desenvolvimento encaminha as chamadas de `/api` para a porta 8080. Para verificar os tipos e gerar a versão de produção, execute `npm.cmd run build` em `frontend/`.

### Percurso de uso

1. Em desenvolvimento, use **Criar conta** e informe seu endereço e uma senha de 15 a 128 caracteres. Em produção, entre com uma conta existente. Na **Biblioteca**, adicione um livro e clique no título para atualizar a página. O livro aparece em **Em leitura** enquanto a página atual estiver entre a primeira e a penúltima.
2. Em **Em leitura**, use **Atualizar página** ou **Destaques** no cartão do livro. Para editar ou excluir o livro, use as ações disponíveis na **Biblioteca**.
3. Em **+ Novo destaque**, informe a página, escreva uma anotação ou citação, ou preencha os dois campos.
4. Abra **Mapas** na navegação ou **Mapa de conexões** nos detalhes do livro. Selecione um cartão ou use **+ Novo mapa**. Use **Editar** para alterar o nome ou o livro principal.
5. Use **Lista** para buscar destaques da sua biblioteca e selecionar uma ideia. Escolha **Conectar a outro destaque** para criar uma ligação no mapa aberto. Em **Mapa**, clique numa ideia ligada para mudar o foco. É possível usar o mesmo destaque em vários mapas.

Na galeria, os mapas aparecem em três colunas no desktop, duas em telas médias e uma no celular. Ao criar um mapa, escolha o livro principal. Você pode conectar destaques de outros livros da sua biblioteca. Os mapas anteriores à migração V6 aparecem como **Sem livro vinculado** até você escolher um livro em **Editar**.

Os mapas e as ligações são privados e ficam no PostgreSQL. **Excluir** pede confirmação e remove apenas o mapa e suas conexões. Excluir um destaque remove suas ligações. Se você excluir o livro principal, o mapa continua disponível sem esse vínculo. A migração V3 reuniu as ligações anteriores aos mapas nomeados em **Conexões existentes**.

## Sessão e CSRF

1. **Obtenha um token.** Chame `GET /api/auth/csrf` e guarde o cookie de sessão. A resposta JSON traz `headerName` e `token`.
2. **Cadastre-se em desenvolvimento.** Envie `email` e `password` em `POST /api/auth/register` com o cookie e o cabeçalho CSRF. O cadastro retorna `201`. Em produção, a mesma operação é rejeitada com `403` para uma requisição com CSRF válido.
3. **Entre.** Envie `email` e `password` em `POST /api/auth/login`, com o cookie e o cabeçalho CSRF.
4. **Use a sessão autenticada.** Após o login, use o cookie atualizado e busque um novo token. Envie o cookie nas rotas privadas e o cabeçalho CSRF nas operações de escrita, inclusive `POST /api/auth/logout`.

Os limites usam janelas de 15 minutos. O login permite 8 tentativas por e-mail e 50 por endereço IP. O cadastro em desenvolvimento permite 3 tentativas por e-mail e 10 por endereço IP. Ao exceder um limite, a API retorna `429`. Em deploy atrás de proxy, configure o servidor para aceitar a origem do cliente apenas de proxies confiáveis. Sem essa configuração, o limite usa o endereço da conexão direta.

## Preparação para produção

Título aceita até 300 caracteres, autor até 200 e anotação/citação até 10.000. O nome do mapa mantém o limite de 100. A API rejeita excessos com `400`, sem truncar o conteúdo ou aplicar a edição. O frontend também limita o preenchimento dos campos.

As chamadas à API têm prazo de 30 segundos, incluindo a leitura do JSON. Na consulta inicial à biblioteca, após 3 segundos a tela mostra **Iniciando servidor**. Em falhas de conexão, timeout ou HTTP 502/503/504, essa consulta GET é repetida 5 segundos após encerrar a tentativa anterior, até o servidor responder ou o leitor selecionar **Cancelar espera**. Uma resposta 401 abre o login; outros erros e respostas inválidas apresentam uma mensagem e opção de tentar novamente. Sair da espera cancela a consulta pendente e os temporizadores.

Login, cadastro, logout e gravações não são repetidos automaticamente. Uma gravação que exceda o prazo pode ter sido concluída no servidor: atualize os dados antes de repetir a ação.

O [Dockerfile](Dockerfile) gera a imagem do backend com Java 25. Construa a imagem na raiz do repositório.

```powershell
docker build --tag readerflow-api:local .
```

No host do backend, configure `DB_URL`, `DB_USERNAME` e `DB_PASSWORD` para um PostgreSQL dedicado. Use a URL JDBC com TLS conforme o provedor. O Flyway aplica as migrações na inicialização. O container usa o perfil `prod` por padrão e escuta em `PORT`, com 8080 como padrão.

Na Vercel, configure a raiz do projeto como `frontend`. O [rewrite](frontend/vercel.json) encaminha `/api` para `https://readerflow-api.onrender.com`, preservando o caminho e a origem do site no navegador. O endereço é público; as credenciais do PostgreSQL ficam somente no host do backend. Se o endereço do backend mudar, atualize o destino nesse arquivo.

O mesmo arquivo define `Content-Security-Policy: frame-ancestors 'none'` e `X-Frame-Options: DENY` para impedir que o site seja incorporado em frames. Esses cabeçalhos entram em vigor após publicar uma nova versão na Vercel; o servidor local do Vite não aplica essa configuração.

O perfil `prod` mantém o cookie de sessão com `Secure`, `HttpOnly` e `SameSite=Lax`. Uma instalação com banco vazio precisa de uma conta provisionada administrativamente antes do primeiro login. O cadastro público permanece fechado.

## ✓ Testes

Aponte as variáveis de conexão para um PostgreSQL de teste. A suíte aplica as migrações e grava contas e livros de teste.

```powershell
mvn.cmd verify
```

A cobertura inclui autenticação, isolamento entre contas, cálculo de progresso, limites dos destaques, exclusão em cascata, renomeação e separação de ligações por mapa.

Os testes unitários de serviço executam as regras com repositórios simulados. Para rodá-los sem banco, use `mvn.cmd "-Dtest=*ServiceTests" test`. Para a suíte completa, configure `DB_URL`, `DB_USERNAME` e `DB_PASSWORD` para um banco exclusivo de testes antes de executar `mvn.cmd verify`.

Os testes de frontend usam Playwright com respostas HTTP controladas, em larguras desktop e mobile. O Playwright inicia e encerra um Vite exclusivo na porta 5179.

```powershell
cd frontend
npm.cmd ci
npx.cmd playwright install chromium
npm.cmd test
npm.cmd run build
```

Os cenários incluem login, sessão expirada, edição e exclusão de livros, acompanhamento de progresso, alinhamento da grade com títulos longos, registro de destaques e navegação, renomeação e isolamento de ligações na galeria de mapas. `npm run test:ui` abre o executor visual. A integração da API com PostgreSQL é exercitada pela suíte Java.
