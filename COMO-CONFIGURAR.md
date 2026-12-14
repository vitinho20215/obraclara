# ObraClara — como ligar o login, o banco de dados (Supabase) e a IA

O ObraClara é o **fiscal da obra do dono**: só quem está construindo ou reformando usa o site.
Não há acesso para construtor nem empreiteiro — eles aparecem apenas como "contratados", cadastrados pelo dono.

Enquanto o `config.js` estiver com os valores de exemplo, o site roda em **modo demonstração**:
tudo fica salvo só no navegador, com uma conta de teste (botão na tela de login) e a leitura de PDF pela IA é **simulada**.

## 1. Criar o projeto no Supabase

1. Acesse <https://supabase.com> e crie uma conta.
2. Clique em **New project**, dê um nome (ex.: `obraclara`), crie uma senha forte para o banco
   (guarde-a, mas ela **não** vai no site) e escolha a região **South America (São Paulo)**.
3. Aguarde o projeto ficar pronto (1–2 minutos).

## 2. Criar as tabelas e as regras de segurança

1. No menu lateral, abra **SQL Editor** → **New query**.
2. Copie todo o conteúdo do arquivo [`supabase/schema.sql`](supabase/schema.sql), cole e clique em **Run**.
3. Deve aparecer "Success". (Pode rodar de novo no futuro sem problemas.)

> ⚠️ **Se você já tinha rodado a versão antiga** (construtor + cliente), o script novo **apaga as tabelas
> antigas e os dados de teste** delas, porque a estrutura mudou. As contas de login continuam valendo.
> Fotos e PDFs antigos ficam no Storage sem uso; se quiser, apague a pasta em **Storage → obra-arquivos**.

Regras de acesso:

| Quem | Pode ver | Pode alterar |
|---|---|---|
| Dono da obra (conta logada) | só as obras que ele cadastrou | tudo nas suas obras |
| Qualquer outra conta | nada | nada |
| Visitante sem login | nada | nada |

Fotos, notas, boletos, documentos e PDFs ficam num armazenamento privado: só o dono da obra abre.

## 3. Ligar o site ao projeto

1. No Supabase, abra o seu projeto e clique no botão **Connect** no topo da página.
   (Outro caminho: **Project Settings ⚙** → **API Keys**; a URL fica em **Data API**.)
2. Copie a **Project URL** (`https://xxxx.supabase.co`) e a chave **publishable** (`sb_publishable_...`)
   ou, em projetos antigos, a **anon public** (começa com `eyJ...`). Nunca use a **secret** / **service_role**.
3. Abra o arquivo `config.js` e troque os valores de exemplo:

```js
window.OBRACLARA_CONFIG = {
  supabaseUrl: 'https://abcdefgh.supabase.co',
  supabaseAnonKey: 'sb_publishable_...',
};
```

> ⚠️ Nunca coloque no site a chave **service_role** / **secret** nem a chave da IA. A chave pública pode ficar
> no site porque quem protege os dados são as regras do passo 2.

## 4. Ajustar os e-mails de login

Em **Authentication → URL Configuration**:

- **Site URL**: o endereço onde o site está (ex.: o endereço do GitHub Pages).
  Para testar no computador, use `http://localhost:5173`.
- **Redirect URLs**: adicione os mesmos endereços.

Em **Authentication → Sign In / Providers → Email** você pode, durante os testes, desligar
**Confirm email**. Ligue de novo antes de usar com clientes reais.

> O envio de e-mails do plano grátis é limitado. Para uso real, configure um SMTP próprio em
> **Authentication → Emails → SMTP Settings** (ex.: Resend).

## 5. Ligar a IA (Assistente e leitura de PDFs)

O **Assistente de construção** (Módulo 09) e a leitura de PDFs (projeto e cotações) usam o **Claude**
(Anthropic), pela função do servidor `supabase/functions/ia`.
A chave da IA fica **só no servidor do Supabase** — nunca no site.

**5.1 Crie a chave da API**: em <https://console.anthropic.com> → **API Keys** → **Create Key**.
Coloque créditos em **Billing** (a API é cobrada por uso, separada do plano Claude Pro).
Custo aproximado: de R$ 0,30 a R$ 1,50 por PDF lido, conforme o número de páginas, e alguns centavos por pergunta ao Assistente.

**5.2 Publique a função** (precisa do [Node.js](https://nodejs.org) instalado). Na pasta do projeto:

```powershell
npx supabase login
```

```powershell
npx supabase link --project-ref SEU-PROJETO
```

```powershell
npx supabase secrets set ANTHROPIC_API_KEY=COLE-A-CHAVE-AQUI
```

```powershell
npx supabase functions deploy ia
```

`SEU-PROJETO` é o código que aparece no endereço do seu projeto (`https://SEU-PROJETO.supabase.co`).
Se o comando pedir, rode antes `npx supabase init`.

**5.3 Teste**:
- **09 Assistente**: pergunte, por exemplo, `O que é ART?` ou `Qual cotação é melhor?`.
- **01 Planejamento → Enviar projeto (PDF) → Ler medidas com a IA**: confira os cômodos e clique em **Salvar medidas**.
- **05 Compras e cotações → Cotações → + Cotação**: envie o PDF da proposta e clique em **Ler o PDF com a IA**.

> Se existir no Supabase a função antiga `ia-ler`, ela foi substituída pela `ia`: apague em **Edge Functions**.

> Se já existirem as funções antigas `asaas` e `asaas-webhook` no Supabase, elas não são mais usadas:
> apague em **Edge Functions** (e o segredo do Asaas, se houver).

## 6. Colocar o site no ar

O site é só um conjunto de arquivos (HTML, CSS e JS) e continua no GitHub Pages. Envie os arquivos
atualizados (sem a pasta `_apresentacao`) e confira a **Site URL** do passo 4.

Arquivos que **saíram** e podem ser apagados do repositório: `cliente.js`, `fiscal.js`, `orcamentos.js` e as pastas
`supabase/functions/ia-ler`, `supabase/functions/asaas`, `supabase/functions/asaas-webhook`, `supabase/functions/_shared`.
Arquivos **novos**: `modulos.js`, `forms.js` e `supabase/functions/ia`.

Fotos e vídeos do Diário: vídeos de até 50 MB (o limite de arquivo do plano grátis do Supabase é 50 MB).

## Testar no computador

Na pasta do projeto, rode:

```powershell
py -m http.server 5173
```

e abra <http://localhost:5173>.
