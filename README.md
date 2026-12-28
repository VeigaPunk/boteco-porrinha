# Boteco Porrinha

A porrinha (purrinha, jogo dos palitinhos) numa mesa de boteco, para Android. Cada um esconde de zero a três palitos na mão fechada e todos tentam adivinhar quantos há na mesa inteira. Joga-se sozinho contra o computador, passando o celular entre amigos ou online com até seis pessoas, em português ou inglês. Irmão do Bluff Harbour e do Boteco Presidente: mesma estrutura, outro jogo.

**[Baixar e instalar o APK](https://github.com/VeigaPunk/boteco-porrinha/raw/downloads/boteco-porrinha.apk)** (Android 8 ou mais novo). Toque no link no celular, abra o arquivo baixado e permita instalar desta fonte. Todas as versões ficam em [Releases](https://github.com/VeigaPunk/boteco-porrinha/releases).

*Porrinha, the Brazilian bar game of hidden matchsticks, for Android: solo against the house regulars, pass-the-phone with friends, or online for up to six, in Portuguese and English. Tap the link above on your phone to install.*

**[Conheça o Open Design](https://go.open-design.ai/?utm_source=affiliate&utm_medium=creator&utm_campaign=affiliate_evergreen&utm_content=aff_043&ref=88c238593f8e430784a0777a6ea27868)** (link de afiliado: eu ganho uma comissão; *affiliate link, I earn a commission*). O jogo é grátis e sem anúncios; é assim que ele se paga.

## iPhone e iPad

O mesmo jogo, na mesma mesa online, em `ios/` (iOS 16 ou mais novo). Não está na App Store: o arquivo `.ipa` se instala com SideStore, AltStore ou Sideloadly, que o assinam com o seu Apple ID. Com um Apple ID gratuito a assinatura vale 7 dias e o SideStore e o AltStore a renovam.

O GitHub Actions (`.github/workflows/ios.yml`) compila num Mac, confere o `.ipa` e joga uma rodada inteira no simulador de iPhone; o arquivo sai no artefato `boteco-porrinha-ipa`. Ainda não foi testado num iPhone de verdade. A música é Ogg Vorbis: iPhones com iOS antigo, sem suporte a esse formato, ficam só com os efeitos. Em segundo plano o iOS mantém uma mesa online por cerca de 30 segundos.

## Regras

- De 2 a 6 jogadores, cada um com **3 palitos**.
- Em segredo, cada um esconde na mão fechada de zero até todos os palitos que tem. Mão vazia é **lona**.
- Com todas as mãos na mesa, cada um dá um palpite, em ordem: **quantos palitos há no total**, somando todas as mãos. Não vale repetir um número já dito.
- As mãos se abrem e os palitos são contados. **Quem acertou tira um palito do jogo.** Se ninguém acertou, nada muda.
- Na rodada seguinte abre o próximo da roda. Quem fica sem palitos escapa.
- **O último que sobrar com palitos paga a conta.** Na partida rápida, ganha o primeiro que zerar.
- Regras da casa em "Montar a mesa": primeira rodada sem lona (ligada), palpite honesto (só vale pedir um total que a sua mão permite), partida até sobrar um ou rápida, três níveis de mesa.

## Como se joga junto

| Modo | Como funciona |
| --- | --- |
| Sozinho | Você contra até cinco frequentadores do boteco, cada um com o seu jeito de esconder. |
| Passa o celular | De 2 a 6 pessoas num aparelho só. Uma cortina pede o celular para cada um esconder a mão; os palpites são dados com o celular na mesa. |
| Mesa online | Um aparelho cria a sala e manda o código ou o convite; os outros entram. O computador ocupa os lugares vazios. |

O garçom dá um conselho quando você pede: o total mais provável, contando a sua mão e o que os palpites anteriores entregam.

## Código

| Onde | O quê |
| --- | --- |
| `logic.js` | Regras, computador e conselho do garçom. Puro e determinístico, sem DOM. |
| `client.js` | Telas, entrada e sessões (sozinho, passa o celular, anfitrião, convidado). |
| `src/hands.js`, `src/ui.js`, `src/render.js`, `src/layout.js` | Mãos, palitos e tampinhas, placas dos jogadores, cenário em canvas, lugares à mesa. |
| `src/room.js`, `src/net.js` | Salas online: o anfitrião comanda; PeerJS só apresenta os aparelhos. Ninguém recebe a mão dos outros antes da contagem. |
| `src/i18n.js` | Todos os textos, PT e EN. |
| `android/` | O aplicativo: uma WebView com os arquivos deste repositório. |
| `ios/` | O aplicativo para iPhone e iPad: uma WKWebView com os mesmos arquivos. |
| `showcase/` | Vídeo de apresentação (corte largo e vertical), cartão, roteiros da narração e texto do post. |

```sh
node tests/rules.mjs && node tests/room.mjs   # testes
python3 -m http.server                        # jogar no navegador
tools/build-apk.sh                            # APK assinado (JDK 17+, Android SDK 36)
```

O APK leva só arquivos versionados no git. A chave de assinatura fica fora do repositório, em `~/.config/boteco-porrinha/`. Sem ela não dá para atualizar um aplicativo já instalado.

As fontes são SIL OFL 1.1 (`assets-src/fonts/`) e o PeerJS é MIT (`vendor/peerjs/LICENSE`).
