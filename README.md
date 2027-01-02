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

## ◇ Sobre o projeto

O ReaderFlow nasceu da vontade de guardar ideias encontradas em livros e reencontrá-las ao escrever e estudar. Uma passagem pode despertar uma pergunta ou se conectar a outra leitura. O projeto reúne esses registros em uma biblioteca pessoal para que eles continuem acessíveis depois que a leitura termina.

## ◇ Funcionalidades

| Área | Funcionalidades |
| --- | --- |
| **Conta** | Acesse sua biblioteca privada com uma conta Gmail verificada. |
| **Biblioteca** | Cadastre, consulte, edite e exclua seus livros. |
| **Progresso** | Ao informar a página em que parou, você vê a porcentagem lida, quantas páginas faltam e o status da leitura. |
| **Destaques** | Guarde páginas, anotações e citações para consultar durante ou depois da leitura. |
| **Mapas de conexões** | Crie e renomeie mapas para conectar destaques de um ou mais livros. Cada mapa tem suas próprias conexões. |

## → Acessar pela Vercel

[Acesse o ReaderFlow](https://readerflow.vercel.app/) no navegador com um Gmail verificado. Se aparecer **Iniciando servidor**, aguarde. A página tenta carregar a biblioteca automaticamente.

### Percurso de uso

1. Na página inicial, escolha **Começar** para criar uma conta. Leia os termos e o aviso de privacidade, marque a caixa de aceite e selecione **Criar conta com Google**. Se já tiver uma conta, escolha **Entrar** e depois **Entrar com Google**.
2. Na **Biblioteca**, clique em **Adicionar livro**. Informe o título e o total de páginas e clique em **Salvar**. O autor é opcional.
3. Clique no título do livro, escolha **Atualizar página**, informe a página em que parou e clique em **Salvar**. Por exemplo, na página 50 de um livro de 200 páginas, você verá 25% de progresso e 150 páginas restantes. O livro aparece em **Em leitura** da primeira à penúltima página.
4. Na página do livro, escolha **+ Novo destaque**. Registre uma página, uma anotação ou uma citação e clique em **Salvar destaque**. Você pode preencher a página, o texto ou ambos. Crie dois destaques para testar uma conexão.
5. Abra **Mapas** e escolha **+ Novo mapa**. Dê um nome ao mapa, selecione o livro principal e clique em **Criar mapa**.
6. Em **Lista**, selecione um dos destaques. Em **Conectar a outro destaque**, escolha o segundo e clique em **Conectar**. Na visualização **Mapa**, clique em uma ideia ligada para ver as conexões dela.

Na **Biblioteca**, use as ações do cartão para editar ou excluir um livro. A exclusão pede confirmação e também remove os destaques do livro. Para rever os destaques de um livro concluído, clique no título.

Use **Editar** para mudar o nome ou o livro principal de um mapa. Você pode conectar destaques de outros livros e usar o mesmo destaque em vários mapas. Ao excluir um mapa, você apaga o mapa e suas conexões. Ao excluir um destaque, você também apaga suas ligações. Se excluir o livro principal, o mapa continua disponível sem esse vínculo.

## ◇ Tecnologias e testes

O ReaderFlow foi desenvolvido com Java e Spring Boot no backend e React, TypeScript e Vite na interface. O PostgreSQL guarda os dados, e o Flyway organiza as mudanças na estrutura do banco. O acesso usa a conta Google, com uma biblioteca privada para cada leitor.

O projeto conta com testes no backend e testes de interface com Playwright, incluindo cenários em telas de computador e celular. O frontend está publicado na Vercel e se comunica com o backend hospedado no Render.

Os termos de uso e o aviso de privacidade apresentados no cadastro são rascunhos. Para criar uma conta, o servidor exige o aceite da versão atual e registra a versão e a data junto com a conta. O aceite vale por 15 minutos para a tentativa de cadastro iniciada pelo formulário. Quem já tem uma conta pode entrar normalmente.

Ao alterar os textos, atualize a versão em `Welcome.tsx` e `GoogleAuthorizationRequests.java` na mesma publicação.

<details>
<summary>Executar localmente</summary>

**Pré-requisitos** · Git, Java 25, Maven, Node.js 22.12 ou superior e um banco PostgreSQL dedicado. Use PowerShell 7 para os comandos abaixo.

Crie o banco `ReaderFlow` no PostgreSQL com um usuário que tenha permissão para criar e alterar tabelas.

No [Google Cloud](https://console.cloud.google.com/auth/clients), configure a tela de consentimento e crie um cliente OAuth do tipo **Aplicativo da Web**. Se o aplicativo estiver em modo de teste, adicione seu Gmail à lista de usuários de teste.

No cliente OAuth, cadastre `http://localhost:5173/api/login/oauth2/code/google` como URI de redirecionamento. Esse é o endereço de retorno após o login com o Google.

Em seguida, clone o repositório e inicie o backend.

```powershell
git clone https://github.com/RaiBrs/ReaderFlow.git
Set-Location ReaderFlow
$env:DB_URL = 'jdbc:postgresql://localhost:5432/ReaderFlow'
$env:DB_USERNAME = Read-Host 'Usuário do PostgreSQL'
$env:DB_PASSWORD = Read-Host -MaskInput 'Senha do PostgreSQL'
$env:GOOGLE_CLIENT_ID = Read-Host 'ID do cliente OAuth'
$env:GOOGLE_CLIENT_SECRET = Read-Host -MaskInput 'Segredo do cliente OAuth'
mvn.cmd spring-boot:run
```

Use na URL o nome exato do seu banco. No IntelliJ, as mesmas variáveis podem ser definidas na configuração de execução de `ReaderflowApplication`.

Na inicialização, o Flyway aplica as migrações e o Hibernate verifica a estrutura do banco. A API fica disponível em [localhost:8080](http://localhost:8080).

### Interface web

Com a API em execução e o Node.js instalado, abra um segundo terminal na raiz do repositório.

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Abra [localhost:5173](http://localhost:5173). Use esse endereço para que o navegador envie o mesmo cookie de sessão ao voltar do Google. O Vite encaminha as chamadas de `/api` para a porta 8080.

Para verificar os tipos e gerar a versão de produção, execute `npm.cmd run build` em `frontend/`.

</details>

<details>
<summary>Configuração do login e das edições em produção</summary>

Em cada ambiente, configure a mesma chave aleatória de 32 bytes em `READERFLOW_LOGIN_PROXY_KEY` no Render e na Vercel. Use uma chave exclusiva por ambiente e mantenha-a fora do bundle do Vite. O middleware da Vercel encaminha a chave e o IP do visitante apenas ao iniciar o login pelo Google. No perfil `prod`, a API recusa o início do login sem esses dados.

O middleware usa `VERCEL_ENV` para escolher a API. Em produção, usa `https://readerflow-api.onrender.com`. Para um preview, defina `READERFLOW_PREVIEW_API_ORIGIN` na Vercel só para o branch de teste. Informe a origem HTTPS do backend de homologação, sem o caminho `/api`. Sem uma origem válida, o preview responde com HTTP 503. O Vite local continua usando a porta 8080.

Para validar o cadastro e a entrada pelo Google em um preview:

1. Use um PostgreSQL de testes e o perfil `prod` no backend de homologação. Configure a mesma chave de teste no backend e no preview. Caso use um túnel HTTPS, exponha apenas a API de testes.
2. Cadastre a URL do preview seguida de `/api/login/oauth2/code/google` no cliente OAuth de teste e defina esse endereço completo em `GOOGLE_REDIRECT_URI` no backend. Use o mesmo domínio durante todo o fluxo.
3. Abra o preview pelo Wi-Fi e pelo celular com o Wi-Fi desligado. Inicie o login uma vez em cada rede. Confirme o retorno à biblioteca e confira os avisos de CSP no navegador.
4. Em um banco de testes inicialmente vazio, consulte os contadores em até 15 minutos. O resultado esperado é de dois endereços e duas tentativas.

```sql
SELECT count(*) AS enderecos, sum(attempts) AS tentativas
FROM auth_attempts
WHERE scope = 'login-address' AND window_expires_at > now();
```

Publique primeiro o frontend com a chave configurada. Depois, publique o backend com a mesma chave. O backend exige `expected` nos PATCH de livros, progresso, destaques e mapas. Para abas antigas, copie o rascunho antes de recarregar a página.

</details>

<details>
<summary>Executar os testes</summary>

Para os testes do backend, configure as variáveis de conexão para um banco PostgreSQL exclusivo de testes. A suíte aplica as migrações e grava dados nesse banco. Na raiz do projeto, execute `mvn.cmd verify`.

Para os testes da interface, execute os comandos abaixo em `frontend/`.

```powershell
npm.cmd ci
npx.cmd playwright install chromium
npm.cmd test
```

</details>
