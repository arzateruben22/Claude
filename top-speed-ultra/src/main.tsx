import { startWallet } from './ultra/wallet';
import { createRoot } from 'react-dom/client';
import {startCloud} from "./ultra/cloud";
import { watchOwned } from './store/entitlements';
import { App } from './ui/App';
import './ui/styles.css';
import { installCrew } from './ultra/crew';
// the HUD: its layout (2026-11-23) and its look, Neon (2026-12-22), every rule under .app[data-skin]; after styles.css, so they win
import './ui/hud-layout.css';
import './ui/hud-neon.css';
// the neon menu (2026-12-22, look B): the kit, then the skin over every older page
import './ui/menu/kit.css';
import './ui/menu/skin.css';
import './ui/menu/pages.css';
import { IOS_APP, routeExternalLinks } from './platform';

startCloud();
watchOwned();

// the iPhone app: links to other sites open in the phone's browser (src/platform.ts); folded away in a web build
if (IOS_APP) routeExternalLinks();
installCrew();

startWallet();
createRoot(document.getElementById('root')!).render(<App />);
