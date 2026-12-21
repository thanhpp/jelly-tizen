import {fetchWithTimeout} from '../utils/fetchTimeout';

export const platformFetch = (url, options = {}, timeoutMs) => fetchWithTimeout(url, options, timeoutMs);

export const originFreeFetch = (url, options = {}) => fetch(url, options);
