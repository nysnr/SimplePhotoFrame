import React from 'react';
import { registerRootComponent } from 'expo';

import App from './App.js';
import AttPromptHost from './components/AttPromptHost';
import UpdatePromptHost from './components/UpdatePromptHost';

// The ATT explanation screens and the update prompt live next to App (not inside it) so they can
// appear whichever screen App is currently rendering.
function Root() {
  return (
    <>
      <App />
      <AttPromptHost />
    </>
  );
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => Root);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(Root);
