'use strict';
// Synthetic empty dataset for US03-AC3 only. Not a production region.
const http=require('node:http');
const {createApp}=require('../src/api/app');
const {REGION_DATASETS}=require('../src/planner/region-datasets');
process.env.PLANNER_API_BASE_URL='http://127.0.0.1:3008';
const {createFrontendServer}=require('../frontend/dev-server');
http.createServer(createApp({datasets:{...REGION_DATASETS,'test-fixture-empty':[]},allowedOrigins:['http://127.0.0.1:5178']})).listen(3008,'127.0.0.1');
createFrontendServer().listen(5178,'127.0.0.1',()=>console.log('Synthetic fixture only: http://127.0.0.1:5178'));
