# Avisos Telegram — Resumo diário CTO (8h e 20h)

Repositório **separado** do AIOS: só o necessário para enviar avisos diários no Telegram (o que fazer hoje às 8h, resumo do dia + amanhã às 20h). Sem arquivos sensíveis do projeto principal.

## Estrutura

```
avisos-telegram/
├── .github/workflows/telegram-avisos.yml
├── data/
│   ├── cto-dobro-context.md   # Contexto (tarefas por dia)
│   └── daily-log.md           # Resumo do dia (opcional; usado às 20h)
├── scripts/telegram-daily.js
├── .env.example
├── .gitignore
└── README.md
```

## Uso local

1. Copie `.env.example` para `.env` e preencha `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID`.
2. Atualize `data/cto-dobro-context.md` com o planejamento da semana.
3. Rode: `node scripts/telegram-daily.js --morning` ou `--evening`.

## Chat ID

Envie uma mensagem ao bot, depois abra:  
`https://api.telegram.org/botSEU_TOKEN/getUpdates`  
Use o número em `message.chat.id`.

## GitHub Actions

O workflow roda às **8h** e **20h** BRT (segunda a sexta). Em **Settings → Secrets and variables → Actions** crie:

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHAT_ID`

## Sincronizar contexto com o AIOS

Se o contexto fica no AIOS, copie para cá quando atualizar:

```bash
cp /caminho/aios-pessoal-cadu/squads/jarvis-secretaries/data/cto-dobro-context.md data/
```
