// Where the Jellyfin server's plugin routes start (append /Moonfin/...), and the header that signs a request to them.
export const pluginEndpoint = (serverUrl, token) => {
	if (!serverUrl || !token) return null;
	return {base: String(serverUrl).replace(/\/+$/, ''), headers: {Authorization: `MediaBrowser Token="${token}"`}};
};

// A plugin address loaded by URL (an icon or a picture); the caller adds its own credential.
export const pluginAssetUrl = (serverUrl, path) => `${String(serverUrl || '').replace(/\/+$/, '')}${path}`;
