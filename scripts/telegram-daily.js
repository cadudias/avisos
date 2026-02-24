#!/usr/bin/env node
/**
 * Avisos diários no Telegram — resumo CTO (8h e 20h).
 *
 * Uso:
 *   node scripts/telegram-daily.js --morning   # 8h: o que fazer hoje
 *   node scripts/telegram-daily.js --evening   # 20h: resumo do dia + amanhã
 *
 * Variáveis de ambiente: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (ou .env na raiz desta pasta)
 */

const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = path.resolve(__dirname, '..');
const envPath = path.join(ROOT, '.env');
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf8').split('\n').forEach((line) => {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
}

const DATA_DIR = path.join(ROOT, 'data');
const CONTEXT_PATH = path.join(DATA_DIR, 'cto-dobro-context.md');
const DAILY_LOG_PATH = path.join(DATA_DIR, 'daily-log.md');

const WEEKDAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

function getBrazilWeekday() {
  const now = new Date();
  const br = new Date(now.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
  return br.getDay();
}

function parseDaySections(md) {
  const sections = {};
  const regex = /### (Segunda|Terça|Quarta|Quinta|Sexta)[^\n]*\n([\s\S]*?)(?=\n### |\n## |$)/gi;
  let m;
  while ((m = regex.exec(md)) !== null) {
    const day = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
    const body = m[2].replace(/\n---\s*\n?/, '').trim();
    sections[day] = body;
  }
  return sections;
}

function parseCronograma(md, weekday) {
  const name = WEEKDAY_NAMES[weekday];
  if (name === 'Sábado' || name === 'Domingo') return null;
  const cronMatch = md.match(/## Cronograma Semanal\s*\n([\s\S]*?)(?=\n## |$)/i);
  if (!cronMatch) return null;
  const block = cronMatch[1];
  const dayRegex = new RegExp(`### ${name}[^\\n]*\\n([\\s\\S]*?)(?=\\n### |$)`, 'i');
  const dayMatch = block.match(dayRegex);
  return dayMatch ? dayMatch[1].trim() : null;
}

function parsePlanejamentoSemanal(md) {
  const match = md.match(/## Planejamento Semanal[^\n]*\n([\s\S]*?)(?=\n## |$)/i);
  if (!match) return null;
  return match[1].replace(/\n---\s*\n?/g, '\n').trim();
}

function getSectionForWeekday(sections, weekday) {
  const name = WEEKDAY_NAMES[weekday];
  if (name === 'Sábado' || name === 'Domingo') return null;
  return sections[name] || null;
}

function readContext() {
  if (!fs.existsSync(CONTEXT_PATH)) {
    throw new Error('Arquivo não encontrado: ' + CONTEXT_PATH);
  }
  return fs.readFileSync(CONTEXT_PATH, 'utf8');
}

function readDailyLogIfToday() {
  if (!fs.existsSync(DAILY_LOG_PATH)) return null;
  const stat = fs.statSync(DAILY_LOG_PATH);
  const now = new Date();
  const br = new Date(now.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
  const logDate = new Date(stat.mtime);
  const logBr = new Date(logDate.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
  if (br.getDate() !== logBr.getDate() || br.getMonth() !== logBr.getMonth() || br.getFullYear() !== logBr.getFullYear()) {
    return null;
  }
  return fs.readFileSync(DAILY_LOG_PATH, 'utf8').trim();
}

function buildMorningMessage(md, sections, weekday) {
  const dayName = WEEKDAY_NAMES[weekday];
  if (dayName === 'Sábado' || dayName === 'Domingo') {
    return `Bom dia! Hoje é ${dayName} — sem lista do CTO no contexto. Aproveite o descanso.`;
  }
  const parts = [];
  parts.push(`Bom dia! Hoje é ${dayName}.`);
  const ritmo = parseCronograma(md, weekday);
  if (ritmo) parts.push('\n📌 Ritmo do dia:\n' + ritmo);
  const planejamento = parsePlanejamentoSemanal(md);
  if (planejamento) parts.push('\n📋 Contexto da semana (Hoje / Próximos dias):\n' + planejamento);
  const body = getSectionForWeekday(sections, weekday);
  if (body) parts.push('\n✅ O que fazer hoje (em ordem):\n' + body);
  else parts.push('\n(Nenhuma seção "' + dayName + '" na lista dia a dia do contexto.)');
  return parts.join('\n');
}

function buildEveningMessage(md, sections, weekday, dailyLogContent) {
  const dayName = WEEKDAY_NAMES[weekday];
  const tomorrowWeekday = (weekday + 1) % 7;
  const tomorrowName = WEEKDAY_NAMES[tomorrowWeekday];
  const parts = [];
  parts.push('Boa noite!');
  parts.push('');
  parts.push('📋 Resumo do dia:');
  parts.push(dailyLogContent || '(Atualize data/daily-log.md para registrar o que fez hoje.)');
  parts.push('');
  if (dayName !== 'Sábado' && dayName !== 'Domingo') {
    const hojeBody = getSectionForWeekday(sections, weekday);
    if (hojeBody) {
      parts.push('📌 O que era pra hoje (' + dayName + '):');
      parts.push(hojeBody);
      parts.push('');
    }
  }
  const planejamento = parsePlanejamentoSemanal(md);
  if (planejamento) {
    parts.push('📋 Contexto da semana (Hoje / Próximos dias):');
    parts.push(planejamento);
    parts.push('');
  }
  parts.push('———');
  parts.push('🌅 Amanhã (' + tomorrowName + ')');
  parts.push('');
  if (tomorrowName === 'Sábado' || tomorrowName === 'Domingo') {
    parts.push('Bom descanso!');
  } else {
    const ritmoAmanha = parseCronograma(md, tomorrowWeekday);
    if (ritmoAmanha) {
      parts.push('Ritmo do dia:');
      parts.push(ritmoAmanha);
      parts.push('');
    }
    const body = getSectionForWeekday(sections, tomorrowWeekday);
    if (body) {
      parts.push('O que fazer (em ordem):');
      parts.push(body);
    } else parts.push('(Nenhuma seção no contexto.)');
    parts.push('');
    parts.push('Até amanhã.');
  }
  return parts.join('\n');
}

function sendTelegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    console.error('Defina TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID (ou .env).');
    process.exit(1);
  }
  const payload = JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true });
  const url = new URL(`https://api.telegram.org/bot${token}/sendMessage`);
  const options = {
    hostname: url.hostname,
    path: url.pathname + url.search,
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) },
  };
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (ch) => (data += ch));
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(data);
        else reject(new Error(`Telegram API ${res.statusCode}: ${data}`));
      });
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

function main() {
  const isMorning = process.argv.includes('--morning');
  const isEvening = process.argv.includes('--evening');
  if (!isMorning && !isEvening) {
    console.log('Uso: node scripts/telegram-daily.js --morning | --evening');
    process.exit(1);
  }
  const md = readContext();
  const sections = parseDaySections(md);
  const weekday = getBrazilWeekday();
  let text = isMorning
    ? buildMorningMessage(md, sections, weekday)
    : buildEveningMessage(md, sections, weekday, readDailyLogIfToday());
  if (text.length > 4096) text = text.slice(0, 4076) + '\n\n...(truncado)';
  sendTelegram(text)
    .then(() => console.log('Enviado para o Telegram.'))
    .catch((err) => { console.error(err); process.exit(1); });
}

main();
