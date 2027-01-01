// What the upload list makes of each file. Safe in the browser.

type Row = { id: string; status: string; inside: boolean };

/**
 * A file the browser never finished sending and no longer has, because the page was closed or reloaded.
 * Files inside a zip also wait, but for the server.
 */
export const isLost = (item: Row, hasFile: (id: string) => boolean): boolean => item.status === "waiting" && !item.inside && !hasFile(item.id);
