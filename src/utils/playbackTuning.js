
const TICKS_PER_SECOND = 10000000;

// The resume rewind is stored as a string count of seconds, the same shape the
// other clients sync, and only applies when a playback actually resumes.
export const applyResumeRewind = (startTicks, settings) => {
	if (!startTicks || startTicks <= 0) return startTicks;
	const seconds = parseInt(settings?.resumeSubtractDuration, 10) || 0;
	if (seconds <= 0) return startTicks;
	return Math.max(0, startTicks - seconds * TICKS_PER_SECOND);
};

// Skip lengths are stored in milliseconds. The D-pad seek step is a separate TV
// setting in seconds, and stands in when a length was never stored.
export const skipBackSeconds = (settings) => {
	const ms = settings?.skipBackLength;
	if (typeof ms === 'number' && ms > 0) return ms / 1000;
	return settings?.seekStep || 10;
};

export const skipForwardSeconds = (settings) => {
	const ms = settings?.skipForwardLength;
	if (typeof ms === 'number' && ms > 0) return ms / 1000;
	return settings?.seekStep || 10;
};

// Only fit and stretch exist. Any other stored or synced value reads as fit.
export const zoomInternalFromSetting = (value) => (value === 'stretch' ? 'stretch' : 'fit');

export const zoomSettingFromInternal = zoomInternalFromSetting;
