// Loads the Tizen version of a module. The bundler only splits out an import it can see, so
// every import is spelled out rather than built from a name.
const LOADERS = {
	storage: {
		tizen: () => import('@moonfin/platform-tizen/storage')
	},
	video: {
		tizen: () => import('@moonfin/platform-tizen/video')
	},
	deviceProfile: {
		tizen: () => import('@moonfin/platform-tizen/deviceProfile')
	},
	deviceInfo: {
		tizen: () => import('@moonfin/platform-tizen/deviceInfo')
	},
	volume: {
		tizen: () => import('@moonfin/platform-tizen/volume')
	},
	countryCode: {
		tizen: () => import('@moonfin/platform-tizen/countryCode')
	}
};

export const resolvePlatformModule = (name) => {
	const loaders = LOADERS[name];
	if (!loaders) return Promise.reject(new Error(`No platform module named ${name}`));
	return loaders.tizen();
};
