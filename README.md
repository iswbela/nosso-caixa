# Nosso Caixa

Finanças compartilhadas para casais, famílias e grupos (repúblicas, casa de praia…).
Cada pessoa tem seu login e participa de um ou mais **grupos**; as contas da casa são
divididas entre os membros e o sistema calcula quem devolve quanto para quem.

## Funcionalidades

- **Visão geral**: saldo previsto do mês, contas a pagar por dia de vencimento, divisão da casa
  com acerto via Pix, cartões com fatura/limite livre/próximas faturas, custo de moradia e
  destaques de valores estimados.
- **Cards personalizáveis**: os espaços de "Divisão da casa" e "Moradia" podem ser trocados, por pessoa,
  por Gastos por categoria, Próximos meses (sobra prevista), Assinaturas e parcelas ou Reserva — ou
  ocultados. Útil para quem mora sozinho(a) ou não tem gastos com a casa.
- **Login** com e-mail e senha (bcrypt) e sessão JWT em cookie `httpOnly`.
- **Grupos e convites**: links de convite de uso único (válidos por 7 dias), donos e membros,
  troca rápida entre grupos.
- **Divisão**: proporcional à renda, partes iguais ou percentuais definidos.
- **Contas** fixas, avulsas ou por N meses; da casa (divididas) ou pessoais; marcação de paga por mês.
- **Cartões**: compras à vista, parceladas (até 24x) e assinaturas; cada compra vai para um
  cartão e pode ser compartilhada com o grupo. A fatura tem filtro por texto e por pessoa
  ("Só Maria"), que mostra quanto ela deve e qual é a sua parte nessas compras.
- **Categorias**: as compras do cartão entram sozinhas em categorias amplas (Farmácia, Jogos, Roupas,
  Pets, Carro e gasolina, Assinaturas, Contas, Emergência…) por palavras-chave ("Araujo" é Farmácia,
  "PayPal" e "IOF" são Jogos, "Enjoei" é Roupas). Ao mudar a categoria de uma compra dá para levar as
  parecidas junto, criando uma palavra-chave do grupo. A tela mostra a sua parte ou a fatura inteira por
  categoria e o histórico dos últimos meses.
- **Subcategorias**: cada grupo detalha as categorias do seu jeito (ex.: Carro e gasolina › Estacionamento de
  shopping). A subcategoria é escolhida na gaveta da compra, onde também pode ser criada, e vale para as parecidas
  junto com a palavra-chave. A tela de Categorias e o card do painel mostram quanto foi em cada uma.
- **Lançar pelo chat**: botão flutuante em todas as telas. Frases livres, em qualquer ordem:
  `mcdonalds 47 hoje`, `ontem uber 23,90`, `tênis 600 em 3x terça`. Citar uma pessoa cadastrada
  divide o gasto com ela: `mcdonalds 47 hj maria clara` (use `100%` ou `metade` para mudar a divisão).
  Dividir é categorizar, não lançar de novo: se a compra já está na fatura (mesmo valor, data próxima),
  o chat só marca a divisão nela e o total da fatura não muda.
- **Pessoas**: cadastro de quem divide gastos com você sem fazer parte do grupo, com divisão padrão
  (meio a meio ou 100%) e o quanto cada uma deve no mês, com filtro por texto nos gastos.
- **Fora da fatura**: um gasto dividido com uma pessoa pode ser só de controle ("Não somar na fatura"),
  para quando o valor já está dentro de outra compra (ex.: fatura importada). Ele conta no que a pessoa
  deve, mas não entra no total da fatura nem no limite do cartão.
- **Alertas de gastos futuros**: lembretes com mensagem, valor e data limite opcional, que aparecem no
  sino de avisos até serem marcados como resolvidos. Não entram em nenhuma conta nem no saldo; passada a
  data limite, o alerta continua no sino como vencido.
- **Importar fatura** (CSV ou OFX, formato Nubank): prévia com renomear, divisão por gasto e aviso de
  duplicados. Cada importação entra em um cartão e fica no histórico, onde pode ser desfeita e refeita
  sem apagar nada.
- **Open Finance (Pluggy)**: cartões ligados ao banco recebem as compras novas sozinhos, uma vez por dia,
  como **provisórias**. Ao importar a fatura, cada provisória é conferida com a linha real (sem duplicar e
  mantendo a divisão já escolhida). Veja [Open Finance](#open-finance-pluggy).
- **Renda**, **dia a dia**, **reserva** (com meta) e **fluxo de caixa** de 12 meses.
- **Planejamento**: um wizard pergunta o objetivo, o gasto mensal previsto e o dinheiro extra que pode
  entrar, e projeta quanto haverá no mês-alvo com as faturas, salários e contas reais. O plano guarda só
  as respostas, então acompanha cada fatura importada. Pode ser ligado a uma **caixinha** da reserva.
  A projeção continua além do mês-alvo (até 3 anos) e mostra **a partir de quando o plano cabe**, quanto
  guardar a mais por mês para caber antes e os meses em que mais sobra; o alvo pode ser movido com um toque.
- **Intercâmbio e viagem**: num plano de intercâmbio ficam salvas várias opções (destino, agência, semanas e
  preço na moeda cotada) mais os outros custos (passagem, visto, custo de vida por semana); o plano compara
  todas e diz em que mês cada uma cabe. Numa viagem, o orçamento pode ser montado item por item (hotel,
  comida, transporte, passeios), por dia, por semana ou uma vez.
- **Câmbio do dia**: euro, libra e dólares (US, CA, AU) convertidos para real pela cotação do dia, com margem
  opcional para IOF e spread. A cotação vem de APIs públicas (AwesomeAPI, com a Frankfurter de reserva), fica
  guardada por uma hora e, se a busca falhar, vale a última guardada. Há um conversor na tela de planejamento.
- Tema claro/escuro e layout responsivo.

## Stack

Next.js 15 (App Router) · React 19 · TypeScript · Prisma 6 · PostgreSQL · Zod · jose · bcryptjs.

Valores monetários são guardados em **centavos (inteiros)** e meses como índice
`ano * 12 + (mês - 1)`. As regras de negócio ficam em [src/lib/finance.ts](src/lib/finance.ts),
sem dependência do banco, com testes em [src/lib/finance.test.ts](src/lib/finance.test.ts).

## Rodando localmente

Pré-requisitos: Node 20+ e Docker.

```bash
cp .env.example .env          # ajuste AUTH_SECRET
docker compose up -d db       # sobe só o PostgreSQL
npm install
npm run db:deploy             # aplica as migrações
npm run db:seed               # (opcional) dados de demonstração
npm run db:seed:homolog       # (opcional) usuário de homologação com todas as telas preenchidas
npm run dev
```

Acesse http://localhost:3000. Com o seed, entre com `demo@nossocaixa.app` / `demo12345`
(ou `esposa@nossocaixa.app`, mesma senha) e navegue até **Dezembro 2026**.

O seed de homologação cria `homolog@nossocaixa.app` / `homolog123` (parceiro: `homolog2@nossocaixa.app`)
com renda, contas, cartões, pessoas, importações, reserva, caixinhas, planos e alertas — gastos
compartilhados e individuais, em meses relativos ao mês atual. `npm run db:seed:homolog -- --reset` recria.

Tudo em containers (banco + app, com seed demo):

```bash
docker compose up --build
```

Testes e checagem de tipos:

```bash
npm test
npm run typecheck
```

## Publicação (Vercel + Neon)

Site: **https://nosso-caixa-phi.vercel.app**

O site oficial roda na **Vercel**, com o banco **Neon** (PostgreSQL serverless). Nenhum dos
dois "dorme" como o plano grátis do Render: as funções sobem em milissegundos e o Neon
acorda em menos de 1 segundo.

Cada push na `main` gera uma nova publicação automaticamente. No plano Hobby, a Vercel
bloqueia commits cujo e-mail de autor não está vinculado à conta do GitHub; por isso este
repositório usa um `user.email` local (`git config user.email`) igual ao da conta. O build da Vercel roda o
script `vercel-build`, que aplica as migrações (`prisma migrate deploy`) antes do `next build`.

Configuração (uma vez só):

1. Na Vercel, **Add New → Project** e importe o repositório `nosso-caixa` do GitHub.
2. No projeto, aba **Storage → Create Database → Neon** e conecte ao projeto. Isso cria
   `DATABASE_URL` (com pool) e `DATABASE_URL_UNPOOLED` (direta) nos três ambientes.
3. Em **Settings → Environment Variables**, crie `AUTH_SECRET` com um valor aleatório de
   pelo menos 32 caracteres (`openssl rand -base64 48`). `APP_URL` é opcional: sem ela, os
   links de convite usam o próprio domínio do site.
4. **Deployments → Redeploy**. O primeiro deploy cria as tabelas.

Para criar os usuários demo no banco da Vercel, rode localmente apontando para o Neon:
`DATABASE_URL="<url do neon>" npm run db:seed`.

## Open Finance (Pluggy)

Opcional. Usa o **Meu Pluggy**, gratuito para uso pessoal (até 5 conexões, sem uso comercial).
O acesso é só de leitura, o login é feito no próprio banco, e o app guarda apenas o id do item da Pluggy.

1. Crie a conta em **dashboard.pluggy.ai** e conecte seus bancos em **meu.pluggy.ai**.
2. No dashboard, ative o conector **MeuPluggy** (Customization → Connectors) e crie o item em
   Applications → Demo → Connect Account → MeuPluggy. Copie o **id do item**, o **Client ID** e o **Client Secret**.
3. Defina no servidor (Vercel → Environment Variables, ou `.env` local):

| Variável | Descrição |
| --- | --- |
| `PLUGGY_CLIENT_ID` / `PLUGGY_CLIENT_SECRET` | Credenciais da Pluggy. Só no servidor, nunca no navegador |
| `CRON_SECRET` | Segredo da tarefa diária (`vercel.json` agenda `GET /api/cron/bank-sync` às 8h de Brasília; a Vercel envia `Authorization: Bearer $CRON_SECRET`) |
| `PLUGGY_WEBHOOK_SECRET` | Opcional. Para receber avisos da Pluggy em `POST /api/webhooks/pluggy`: cadastre o webhook com o cabeçalho `X-Webhook-Secret` |

4. No app, em **Importar**, cole o id do item, ligue cada cartão do app ao cartão do banco e escolha
   a partir de que dia trazer as compras (as anteriores entram pela fatura importada).

Limites: a Pluggy atualiza os dados do banco uma vez por dia (não é tempo real), e a autorização do
Meu Pluggy vale 1 ano. Depois disso é preciso entrar de novo em meu.pluggy.ai (o app avisa).

## Subindo em outra nuvem (Docker)

O app é **stateless** (sessão em JWT, nada em disco), então escala horizontalmente atrás
de um load balancer. A imagem Docker usa o build `standalone` do Next.js e aplica as
migrações na subida (`prisma migrate deploy`, que usa lock no banco e é seguro com várias réplicas).

1. Crie um PostgreSQL gerenciado (Azure Database for PostgreSQL, AWS RDS, Google Cloud SQL,
   Neon, Supabase…), com encoding **UTF-8**.
2. Gere a imagem: `docker build -t nosso-caixa .` e envie para o registry do provedor.
3. Rode o container (Azure Container Apps, AWS ECS/App Runner, Cloud Run, Fly.io, Render…)
   expondo a porta **3000** com as variáveis:

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `DATABASE_URL` | sim | String de conexão do PostgreSQL (use `?sslmode=require` em bancos gerenciados) |
| `AUTH_SECRET` | sim | Segredo das sessões, mínimo 32 caracteres (`openssl rand -base64 48`). Guarde no cofre de segredos do provedor |
| `APP_URL` | sim | URL pública (ex.: `https://nossocaixa.seudominio.com`), usada nos links de convite |
| `SEED_DEMO` | não | `true` cria os usuários demo na subida. Deixe desligado em produção |
| `SKIP_MIGRATIONS` | não | `true` para não migrar na subida (se você migrar via pipeline) |

4. Health check: `GET /api/health` (retorna 503 se o banco estiver fora).
5. Sirva por HTTPS. O cookie de sessão é `Secure` em produção.

### Para escalar mais

- Use um pool de conexões (PgBouncer, ou `connection_limit` na `DATABASE_URL`) quando houver muitas réplicas.
- O rate limit de login/cadastro ([src/lib/rate-limit.ts](src/lib/rate-limit.ts)) fica em memória, por
  instância. Com várias réplicas, troque por Redis/Upstash ou pelo rate limit do gateway/WAF.
- Todas as consultas são filtradas por `groupId`, com índices nas tabelas.

## Versões

A versão fica no `package.json` e aparece no rodapé do menu. Formato `1.MINOR.PATCH`, e
**todo commit sobe a versão**:

- funcionalidade nova: sobe o número do meio e zera o último (`1.4.0` -> `1.5.0`);
- correção de bug: sobe o último (`1.4.0` -> `1.4.1`).

Atualize `package.json` e os dois campos `version` do topo do `package-lock.json` no mesmo commit.

## Estrutura

```
prisma/              schema, migrações e seed demo
src/app/(app)/       páginas autenticadas (visão geral, fluxo, cartões, planejamento, casa, reserva, renda, contas)
src/app/api/         API REST (auth, grupos, convites, contas, cartões, compras, pagamentos…)
src/app/login|cadastro|convite/   telas públicas
src/components/      UI (painel, formulários, sidebar, ilustrações)
src/lib/             regras de negócio, autenticação, validação, acesso ao banco
```
