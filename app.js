require('./config/env');
var app = require('./config/express')();
app.locals.themeCatalog = [...require('./config/themes').defaults, ...require('./config/themes').themes];
const express = require('express');
const db = require('./db');
const bancoMiddleware = require('./config/bancoMiddleware');
const { validarSessao, autorizarRota } = require('./config/authMiddleware');
const themeProgress = require('./config/themeProgress');
const session = require('express-session');
const MySqlSessionStore = require('./config/mysqlSessionStore');
const { cabecalhosSeguranca, protegerRequisicoes } = require('./config/securityMiddleware');
const sessionSecret = process.env.SESSION_SECRET
  || (process.env.NODE_ENV === 'production' ? null : 'taskbee-local-development-secret');

if (!sessionSecret) {
  throw new Error('SESSION_SECRET precisa ser configurada em produção.');
}

if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

app.use(express.urlencoded({ extended: true, limit: '4mb' }));
app.use(express.json());
app.use(cabecalhosSeguranca);

app.use(session({
  store: new MySqlSessionStore(db),
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 1000 * 60 * 60,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production'
  }
}));
app.use(protegerRequisicoes);


app.use(bancoMiddleware);
app.use(validarSessao);


const fs = require('fs');
const path = require('path');

const routesPath = path.join(__dirname, 'app/routes');

const registrarRotas = Object.fromEntries(['get', 'post'].map(metodo => [
  metodo,
  (caminho, ...handlers) => app[metodo](caminho, autorizarRota, themeProgress, ...handlers)
]));

fs.readdirSync(routesPath)
  .filter(file => file.endsWith('.js') && file !== 'error.js')
  .sort()
  .forEach((file) => {
    const route = require(path.join(routesPath, file));

    if (typeof route === 'function' && route.name !== 'router') {
      route(registrarRotas);
    } else {
      console.warn(`[Aviso] O arquivo ${file} não exporta uma função de registro de rotas e foi ignorado.`);
    }
  });

require(path.join(routesPath, 'error.js'))(app);

const porta = Number(process.env.PORT || 3000);
const servidor = app.listen(porta, function () {
  console.log(`Servidor Rodando na porta ${porta}!`);
});

async function encerrarServidor() {
  servidor.close(async () => {
    await db.end();
    process.exit(0);
  });
}

process.on('SIGINT', encerrarServidor);
process.on('SIGTERM', encerrarServidor);
