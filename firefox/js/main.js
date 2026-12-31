// Hamyar: entry point: loads the state and starts the OS shell, dashboard and engines

import { state, load } from './store.js';
import { loadBookmarkData } from './engines/bookmarks/data.js';
import { initLanguage } from './i18n/index.js';
import { initTheme } from './theme.js';
import { initOsWall } from './os-wall.js';
import { initAutoTitle } from './link-meta.js';
import { initFx } from './fx.js';
import { initMenu } from './menu.js';
import { initWorkspaceTabs } from './workspace-tabs.js';
import { initExtras, initCollapse, initFirstScreen, initLogos } from './extras.js';
import { initSpotlight } from './spotlight.js';
import { initApps } from './apps.js';
import { initResize } from './resize.js';
import { initSupport } from './support.js';
import { initIsland } from './island.js';
import { initWallpaper } from './wallpaper.js';
import { initClock } from './clock.js';
import { initSearch } from './search.js';
import { initShortcuts } from './shortcuts.js';
import { initPanel, closePanel } from './panel.js';
import { initWorkspaces } from './workspaces-ui.js';
import { initBookmarks } from './bookmarks-ui.js';
import { initBookmarksPanel } from './bookmarks-panel.js';
import { initDesktop } from './os/desktop.js';
import { initDock } from './os/dock.js';
import { initWindowManager } from './os/window-manager.js';
import { initLauncher } from './os/launcher.js';
import { initActivity, closeActivity } from './os/activity.js';
import { $, syncScrim } from './ui.js';

async function start() {
  await Promise.all([load(), loadBookmarkData()]);

  initLanguage(state.global.language);
  initTheme();
  initWallpaper();
  $('widgetArea').before($('bookmarks'));
  initClock();
  initSearch();
  initShortcuts();
  initWindowManager();
  initDesktop();
  initDock();
  initLauncher();
  initOsWall();
  initIsland();
  initResize();
  initExtras();
  initCollapse();
  initFirstScreen();
  initLogos();
  initSpotlight();
  initApps();
  initMenu();
  initWorkspaceTabs();
  initAutoTitle();
  initFx();
  initSupport();
  initActivity();
  initPanel();
  initWorkspaces();
  initBookmarks();
  initBookmarksPanel();

  $('scrim').addEventListener('click', () => {
    closePanel();
    closeActivity();
    syncScrim();
  });

  window.addEventListener('resize', syncScrim);
}

start();
