// Where a log document goes and how it's sent, for the server `auth` describes.
export const clientLogRequest = (auth, logName, body) => ({
	url: `${auth.serverUrl}/ClientLog/Document?documentType=Log&name=${logName}`,
	init: {
		method: 'POST',
		headers: {
			'Content-Type': 'text/plain',
			'Authorization': `MediaBrowser Token="${auth.accessToken}"`
		},
		body
	}
});
