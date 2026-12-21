// Opens Silo's sockets (events and Watch Party rooms). Silo accepts the null or file:// origin that Tizen sends.
export const openSiloSocket = async (url, protocols) => new WebSocket(url, protocols);
