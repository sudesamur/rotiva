'use strict';
// Local-only demo; no live language-model credentials are needed.
const http = require('node:http');
process.env.PLANNER_API_BASE_URL='http://127.0.0.1:3007';
const {createApp}=require('../src/api/app');
const {createFrontendServer}=require('../frontend/dev-server');
const api=http.createServer(createApp({allowedOrigins:['http://127.0.0.1:5177']}));
const frontend=createFrontendServer();
api.listen(3007,'127.0.0.1',()=>console.log('API http://127.0.0.1:3007'));
frontend.listen(5177,'127.0.0.1',()=>console.log('Demo http://127.0.0.1:5177'));
