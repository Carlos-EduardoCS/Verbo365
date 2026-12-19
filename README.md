# Verbo365

[Abrir o aplicativo](https://verbo365.vercel.app)

Leitura em ordem canônica com 1.189 capítulos, cronograma por ano, PDF e feed. Ao abrir pelo navegador, use o ícone de instalação no topo. No iPhone, abra no Safari e escolha **Compartilhar → Adicionar à Tela de Início**.

## Ativar a conta Google

1. No [Google Cloud](https://console.cloud.google.com/auth/clients), selecione o cliente OAuth do tipo aplicativo da Web e inclua `https://gziuxgxtaxwrvfyprjlb.supabase.co/auth/v1/callback` nos URIs de redirecionamento autorizados. Para aceitar pessoas de fora da equipe de testes, verifique também o público permitido pelo Google.
2. Em [Provedores de autenticação](https://supabase.com/dashboard/project/gziuxgxtaxwrvfyprjlb/auth/providers), ative Google e grave ali o ID do cliente e o segredo. Não salve o segredo no aplicativo.
3. Em [URL Configuration](https://supabase.com/dashboard/project/gziuxgxtaxwrvfyprjlb/auth/url-configuration), configure `https://verbo365.vercel.app` como Site URL e inclua `https://verbo365.vercel.app/` em Redirect URLs.
4. Teste **Entrar com Google** no app publicado. Em **Conta**, o leitor pode importar as marcações locais do ano selecionado. Esse botão aparece quando há capítulos lidos neste navegador que ainda faltam na conta. As publicações do feed são visíveis a todas as contas confirmadas.

As leituras de visitante ficam no navegador de origem. Uma instalação separada ou um link diferente pode ter outro armazenamento local. Para usar em mais de um celular, entre com a mesma conta e aguarde a sincronização antes de trocar de aparelho.

## Executar e validar

Com Node.js 24 e npm, execute `npm ci` e `npm run dev`. Para testar, use `npm test`, `npm run build` e `npm run test:browser`. Os testes de interface utilizam Chrome. O teste de conta simula as respostas do serviço sem enviar publicações reais.

A migração em `supabase/migrations` já foi aplicada ao projeto Verbo365 em São Paulo. O navegador utiliza apenas a chave publicável. As políticas do banco restringem o progresso ao dono e exigem conta confirmada no feed.

## Publicação

Execute `npm run site`. A pasta `work/site` contém os seis arquivos que compõem o app. Publique somente essa pasta no projeto `verbo365` da Vercel. A pasta `outputs` também contém vídeos e áudios que ficam fora da publicação.

## Materiais da apresentação

A versão com a nova trilha e o logo da DNI está em `outputs/Verbo365-DNI-cinema.mp4`. A narração é a primeira interpretação de Ju Órus no ElevenLabs. A música instrumental é a faixa 9af929dac1274a2b9d2938897ad92145 do catálogo HeyGen. O material local em `work/vereda-video` e `work/verbo365-elevenlabs` contém as capturas, os roteiros, as vozes e as etapas de edição. A pasta de produção local não é enviada ao Git.
