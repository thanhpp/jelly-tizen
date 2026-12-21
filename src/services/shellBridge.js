// Tizen runs the app as a plain page, so there is no native shell bridge.
export const loadShellBridge = () => Promise.resolve(null);
