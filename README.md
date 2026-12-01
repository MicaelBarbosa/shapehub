# ShapeHub

Site acadêmico de treinos personalizados, com frontend responsivo, simulador de sugestão de treino e backend em Node.js com banco JSON simples.

## Estrutura

- `index.html`: estrutura principal da página.
- `login.html`: tela de login e cadastro.
- `perfil.html`: perfil do usuário.
- `meu-treino.html`: treino salvo.
- `css/style.css`: estilos, responsividade e identidade visual.
- `js/script.js`: interações, botões e gerador de treino.
- `server.js`: backend Node.js e servidor dos arquivos do site.
- `database.js`: leitura e gravação dos usuários no arquivo JSON local.
- `data/db.json`: arquivo criado automaticamente para guardar os usuários cadastrados.
- `render.yaml`: configuração para deploy gratuito no Render.

## Como abrir

Instale as dependências e execute:

```bash
npm install
npm start
```

Depois acesse:

```text
http://localhost:4173/login.html
```

## Acesso pessoal sem internet

Com o Node.js já instalado, execute `node server.js` na pasta do projeto e abra
`http://localhost:4173/login.html`. Em **Criar conta**, informe seu nome, e-mail
e uma senha própria. Depois, use o mesmo e-mail e a mesma senha em **Entrar**.
Use sempre o mesmo endereço local para manter os dados do navegador associados
ao site. O cadastro local fica em `data/db.json`, separado dos cadastros do
Render. Mantenha esse arquivo para preservar o acesso entre reinícios e nunca o
adicione ao Git. A senha é armazenada como hash, não em texto.

Perfil, metas, fichas e andamento dos treinos ficam no navegador, separados
por conta. Eles não são sincronizados com outros dispositivos ou com o Render.

## Verificações

Execute `node --test` para verificar o cadastro, login e armazenamento usando
um banco temporário. Os testes não usam o seu cadastro.

## Como publicar grátis

Opção recomendada: Render.

1. Suba esta pasta para um repositório no GitHub.
2. Acesse `https://render.com`.
3. Crie um Blueprint usando o `render.yaml` do repositório.
4. O Render criará o Web Service e publicará o site.
5. O Render vai gerar um link grátis parecido com:

```text
https://shapehub.onrender.com
```

Esse link pode ser enviado para outras pessoas acessarem o site.

## Segurança

- Senhas protegidas com `scrypt` e salt aleatório.
- Banco JSON simples, ideal para apresentação acadêmica e protótipo.
- Limite de tentativas nas rotas de autenticação.
- Validação de nome, e-mail e senha.
- Cabeçalhos HTTP contra carregamento indevido e enquadramento por terceiros.

> Observação: por ser um arquivo JSON simples, os cadastros podem ser apagados em redeploys ou reinícios no Render gratuito. Para produção real, o ideal é usar PostgreSQL ou outro banco persistente.
