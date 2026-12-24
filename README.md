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
| **Conta** | Cadastro, login e logout por sessão. |
| **Biblioteca** | Cadastro, consulta, edição e exclusão com confirmação. A grade usa duas colunas quando há espaço e uma em telas estreitas. |
| **Progresso** | Atualização da página atual, com percentual, páginas restantes e status calculados pela API. |
| **Destaques** | Cadastro, consulta, edição e exclusão de páginas marcadas, anotações e citações, inclusive em livros concluídos. |
| **Mapas de conexões** | Galeria horizontal de mapas que podem ser criados e renomeados. Cada mapa tem suas próprias ligações entre destaques da conta. |

## → Executar localmente

**Pré-requisitos** · Java 25, Maven e um banco PostgreSQL dedicado.

No PowerShell, configure a conexão e inicie o backend.

```powershell
$env:DB_URL = 'jdbc:postgresql://localhost:5432/ReaderFlow'
$env:DB_USERNAME = Read-Host 'Usuário do PostgreSQL'
$env:DB_PASSWORD = Read-Host -MaskInput 'Senha do PostgreSQL'
mvn spring-boot:run
```

Use na URL o nome exato do seu banco. No IntelliJ, as mesmas variáveis podem ser definidas na configuração de execução de `ReaderflowApplication`.

Na inicialização, o Flyway aplica as migrações e o Hibernate valida o esquema. A API fica disponível em [localhost:8080](http://localhost:8080).

### Interface web

Com a API em execução e o Node.js instalado, abra um segundo terminal na raiz do repositório.

```powershell
cd frontend
npm ci
npm run dev
```

Abra o endereço local exibido pelo Vite. O servidor de desenvolvimento encaminha as chamadas de `/api` para a porta 8080. Para verificar os tipos e gerar a versão de produção, execute `npm run build` em `frontend/`.

### Percurso de uso

1. Use **Criar conta** e adicione um livro na **Biblioteca**. Clique no título para abrir os detalhes e atualizar a página. O livro aparece em **Em leitura** enquanto a página atual estiver entre a primeira e a penúltima.
2. Em **Em leitura**, use **Atualizar página** ou **Destaques** no cartão do livro. Para editar ou excluir o livro, use as ações disponíveis na **Biblioteca**.
3. Em **+ Novo destaque**, informe a página, escreva uma anotação ou citação, ou preencha os dois campos.
4. Nos detalhes do livro, abra **Mapa de conexões**. Selecione um cartão na galeria ou use **+ Novo mapa** para criar um. Use **Renomear** para editar o nome de um mapa existente.
5. Use **Lista** para buscar destaques da sua biblioteca e selecionar uma ideia. Escolha **Conectar a outro destaque** para criar uma ligação no mapa aberto. Em **Mapa**, clique numa ideia ligada para mudar o foco. É possível usar o mesmo destaque em vários mapas.

Os mapas e as ligações são privados e ficam no PostgreSQL. Excluir um destaque remove também suas ligações. Se o banco já tinha ligações antes da introdução dos mapas nomeados, a migração as reúne no mapa **Conexões existentes**, que pode ser renomeado.

## Sessão e CSRF

1. **Obtenha um token.** Chame `GET /api/auth/csrf` e guarde o cookie de sessão. A resposta JSON traz `headerName` e `token`.
2. **Cadastre-se e entre.** Envie o cookie e o cabeçalho CSRF em `POST /api/auth/register` e `POST /api/auth/login`. Use `email` e `password`. O cadastro aceita também `name`.
3. **Use a sessão autenticada.** Após o login, use o cookie atualizado e busque um novo token. Envie o cookie nas rotas privadas e o cabeçalho CSRF nas operações de escrita, inclusive `POST /api/auth/logout`.

Em ambiente publicado por HTTPS, configure `READERFLOW_SECURE_COOKIE=true`. A arquitetura prevê frontend e API na mesma origem.

## ✓ Testes

Aponte as variáveis de conexão para um PostgreSQL de teste. A suíte aplica as migrações e grava contas e livros de teste.

```powershell
mvn verify
```

A cobertura inclui autenticação, isolamento entre contas, cálculo de progresso, limites dos destaques, exclusão em cascata, renomeação e separação de ligações por mapa.

Os testes unitários de serviço executam as regras com repositórios simulados. Para rodá-los sem banco, use `mvn "-Dtest=*ServiceTests" test`. Para a suíte completa, configure `DB_URL`, `DB_USERNAME` e `DB_PASSWORD` para um banco exclusivo de testes antes de executar `mvn verify`.

Os testes de frontend usam Playwright com respostas HTTP controladas, em larguras desktop e mobile. O Playwright inicia e encerra um Vite exclusivo na porta 5179.

```powershell
cd frontend
npm ci
npx playwright install chromium
npm test
npm run build
```

Os cenários incluem login, sessão expirada, edição e exclusão de livros, acompanhamento de progresso, alinhamento da grade com títulos longos, registro de destaques e navegação, renomeação e isolamento de ligações na galeria de mapas. `npm run test:ui` abre o executor visual. A integração da API com PostgreSQL é exercitada pela suíte Java.
