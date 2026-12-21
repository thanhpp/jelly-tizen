import $L from '../../services/i18n.js';

// What a title that failed to load says: the server's own message, or a generic one.
const playbackErrorMessage = (err) => err?.message || $L('Failed to load media');

export default playbackErrorMessage;
