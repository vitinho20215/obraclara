# ObraClara — como ligar o login e o banco de dados (Supabase)

Enquanto o `config.js` estiver com os valores de exemplo, o site roda em **modo demonstração**:
tudo fica salvo só no navegador, com duas contas de teste (botões na tela de login).

Seguindo os passos abaixo (uns 10 minutos), o site passa a ter **login real** e **banco de dados online**,
e o cliente acompanha a obra de qualquer computador ou celular — com atualização em tempo real.

## 1. Criar o projeto no Supabase (grátis)

1. Acesse <https://supabase.com> e crie uma conta.
2. Clique em **New project**, dê um nome (ex.: `obraclara`), crie uma senha forte para o banco
   (guarde-a, mas ela **não** vai no site) e escolha a região **South America (São Paulo)**.
3. Aguarde o projeto ficar pronto (1–2 minutos).

## 2. Criar as tabelas e as regras de segurança

1. No menu lateral, abra **SQL Editor** → **New query**.
2. Copie todo o conteúdo do arquivo [`supabase/schema.sql`](supabase/schema.sql), cole e clique em **Run**.
3. Deve aparecer "Success". (Pode rodar de novo no futuro sem problemas.)

> Sempre que o site ganhar funções novas (ex.: orçamentos e dados bancários), rode o `schema.sql`
> atualizado de novo — ele só cria o que estiver faltando e não apaga nenhum dado.

Isso cria as tabelas (obras, etapas, ambientes, gastos, pagamentos, diário, histórico e perfis) e as regras:

| Quem | Pode ver | Pode alterar |
|---|---|---|
| Construtor | só as obras que ele criou | tudo nas suas obras |
| Cliente | só as obras em que se vinculou com o código | nada (somente leitura) |
| Visitante sem login | nada | nada |

Orçamentos e dados bancários: só o próprio construtor vê e altera. O cliente vê apenas os dados de
pagamento (PIX e conta) do construtor da obra em que está vinculado.

## 3. Ligar o site ao projeto

1. No Supabase, abra o seu projeto e clique no botão **Connect** no topo da página.
   (Outro caminho: ícone de **engrenagem ⚙ "Project Settings"**, no fim da barra lateral esquerda → **API Keys**;
   a URL fica em **Data API**.)
2. Copie a **Project URL** (`https://xxxx.supabase.co`) e a chave **publishable** (`sb_publishable_...`)
   ou, em projetos antigos, a **anon public** (começa com `eyJ...`). Nunca use a **secret** / **service_role**.
3. Abra o arquivo `config.js` e troque os valores de exemplo:

```js
window.OBRACLARA_CONFIG = {
  supabaseUrl: 'https://abcdefgh.supabase.co',
  supabaseAnonKey: 'eyJhbGciOi...',
};
```

> ⚠️ Nunca coloque no site a chave **service_role** / **secret**. A chave pública pode ficar no site
> porque quem protege os dados são as regras do passo 2.

## 4. Ajustar os e-mails de login

Em **Authentication → URL Configuration**:

- **Site URL**: o endereço onde o site vai ficar (ex.: `https://obraclara.netlify.app`).
  Para testar no computador, use `http://localhost:5173`.
- **Redirect URLs**: adicione os mesmos endereços.

Esses endereços são usados nos links de **confirmação de cadastro** e de **recuperação de senha**.

Em **Authentication → Sign In / Providers → Email** você pode, durante os testes, desligar
**Confirm email** para entrar sem precisar confirmar o e-mail. Ligue de novo antes de usar com clientes reais.

> O envio de e-mails do plano grátis é limitado (poucos por hora). Para uso real, configure um
> SMTP próprio em **Authentication → Emails → SMTP Settings** (ex.: Resend, Brevo, Amazon SES).

## 5. Como funciona o acesso

1. O **construtor** cria a conta escolhendo "Sou construtor" e cadastra a obra.
2. Na aba **Configurações** da obra aparece o **código de acesso** (ex.: `CASA-7K2M9Q`). Ele envia esse código ao cliente.
3. O **cliente** cria a conta escolhendo "Sou cliente" e informa o código (no cadastro ou depois).
4. Pronto: o cliente vê a obra e recebe as atualizações em tempo real. Cada código só pode ser usado por um cliente;
   o construtor pode remover o acesso na aba Configurações, se precisar.

Dica: no painel do construtor, o botão **"Criar obra de exemplo"** cria uma obra completa para testar.

## 6. Colocar o site no ar

O site é só um conjunto de arquivos (HTML, CSS e JS), então pode ser hospedado de graça:

- **Netlify**: <https://app.netlify.com/drop> → arraste a pasta do projeto.
- **Vercel** ou **GitHub Pages** também funcionam.

Depois, atualize a **Site URL** do passo 4 com o endereço final.

## Testar no computador

Na pasta do projeto, rode:

```powershell
py -m http.server 5173
```

e abra <http://localhost:5173>.

## 7. Boleto automático com o Asaas

Com o Asaas conectado, o construtor gera boletos registrados direto pelo ObraClara: o cliente vê na hora
(código para copiar + PDF) e, quando paga, o Asaas avisa o site e o pagamento entra sozinho no registro.

Cada construtor conecta **a própria conta Asaas** (o dinheiro cai na conta dele). A chave de API fica guardada
só no servidor do Supabase: ela não aparece no site, não vai para o navegador e o cliente nunca a vê.

**7.1 Atualize o banco** — rode de novo o `supabase/schema.sql` no SQL Editor (pode rodar quantas vezes quiser).

**7.2 Publique as duas funções do servidor** (precisa do [Node.js](https://nodejs.org) instalado). Na pasta do projeto:

```powershell
npx supabase login
```

```powershell
npx supabase link --project-ref SEU-PROJETO
```

```powershell
npx supabase functions deploy asaas
```

```powershell
npx supabase functions deploy asaas-webhook --no-verify-jwt
```

`SEU-PROJETO` é o código que aparece no endereço do seu projeto (`https://SEU-PROJETO.supabase.co`).
O `--no-verify-jwt` é obrigatório na segunda: é por ela que o Asaas avisa os pagamentos (ela é protegida
por um token secreto de cada construtor). Se o comando pedir, rode antes `npx supabase init`.

**7.3 Teste primeiro no ambiente de teste (sandbox)**

1. Crie uma conta de teste em <https://sandbox.asaas.com> → Integrações → Chaves de API → gere uma chave.
2. No ObraClara, entre como construtor → **Meus dados e PIX** → **Boleto automático (Asaas)** →
   escolha "Teste (sandbox)", cole a chave e clique em **Conectar**. O aviso automático de pagamento é criado sozinho.
3. Vá em **Boletos → + Novo boleto**, escolha a obra, informe valor, vencimento e CPF/CNPJ do cliente → **Gerar boleto pelo Asaas**.
4. No painel do sandbox do Asaas, abra a cobrança e use **"Confirmar pagamento"**: em segundos o boleto fica
   "Pago" no ObraClara e o valor entra nos pagamentos do cliente.

**7.4 Usar de verdade** — gere uma chave na conta Asaas de produção, clique em **Desconectar** e conecte de novo
escolhendo "Produção". Confira as tarifas por boleto no seu plano do Asaas.

> Nunca coloque a chave do Asaas no `config.js` nem em nenhum arquivo do site.
