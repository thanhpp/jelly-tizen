// Loads the Tizen version of a module. The bundler only splits out an import it can see, so
// every import is spelled out rather than built from a name.
const LOADERS = {
	storage: () => import('@moonfin/platform-tizen/storage'),
	video: () => import('@moonfin/platform-tizen/video'),
	deviceProfile: () => import('@moonfin/platform-tizen/deviceProfile'),
	deviceInfo: () => import('@moonfin/platform-tizen/deviceInfo'),
	volume: () => import('@moonfin/platform-tizen/volume'),
	countryCode: () => import('@moonfin/platform-tizen/countryCode')
};

export const resolvePlatformModule = (name) => {
	const load = LOADERS[name];
	if (!load) return Promise.reject(new Error(`No platform module named ${name}`));
	return load();
};
