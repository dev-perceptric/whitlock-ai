/** How many files a guest can send in one go. Shared by the page and the server. */
export const GUEST_UPLOAD_MAX = 10;

export const tooManyFiles = (n: number) => `You picked ${n} files, and up to ${GUEST_UPLOAD_MAX} can go at once. Nothing was sent. Pick ${GUEST_UPLOAD_MAX} or fewer, then send the rest after.`;
