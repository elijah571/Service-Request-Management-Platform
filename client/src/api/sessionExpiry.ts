// Lets the data layer signal an unrecoverable 401 (refresh failed) to the app,
// which clears the cache and redirects to /login without the client importing
// the router or query cache directly.
type Handler = () => void;

let handler: Handler | null = null;

export function onSessionExpired(cb: Handler) {
  handler = cb;
}

export function notifySessionExpired() {
  handler?.();
}
