/**
 * Addresses the service worker must not answer with the game: files of 3D Broadcast, such as
 * license texts, and site maps or missing files (vercel.json has the same rule for the server).
 * It compares them with the path and the query together.
 */
export const NOT_PAGES = [/^\/broadcast\//, /^[^?]*\.(?:ico|json|txt|xml)(?:\?|$)/];
