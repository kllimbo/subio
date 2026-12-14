import { loadLegacy } from './storage/legacy.js';
import { bindUI } from './ui/bindings.js';
import { bindPush } from './services/push.js';
import { startApp } from './core/initialization.js';
import { initOffline } from './services/offline.js';
import { initConnections } from './services/connection.js';

import { connectRoutes } from './ui/connect.js';
import { connectPersistence } from './core/connect.js';
import './styles/index.css';
connectRoutes();
connectPersistence();
loadLegacy();
bindUI();
bindPush();
window.subioReady = startApp();
initOffline();
initConnections();
document.querySelector('#release-version').textContent = 'v' + __VERSION__ + ' · ' + __BUILD_ID__;
