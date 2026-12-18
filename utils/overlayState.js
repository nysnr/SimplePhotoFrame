// Which full-screen prompts of our own are open (the ATT screens, the update
// prompt). The interstitial must never open on top of them.

const open = new Set();

export const setOverlayOpen = (name, isOpen) => {
  if (isOpen) open.add(name);
  else open.delete(name);
};

export const isAnyOverlayOpen = () => open.size > 0;
