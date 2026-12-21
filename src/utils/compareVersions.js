// -1, 0 or 1 as v1 is older than, the same as or newer than v2.
export const compareVersions = (v1, v2) => {
	const parts1 = v1.replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
	const parts2 = v2.replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
	const length = Math.max(parts1.length, parts2.length);
	for (let i = 0; i < length; i++) {
		const part1 = parts1[i] || 0;
		const part2 = parts2[i] || 0;
		if (part1 < part2) return -1;
		if (part1 > part2) return 1;
	}
	return 0;
};
