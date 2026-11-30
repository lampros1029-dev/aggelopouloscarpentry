// Τα εργαλεία του repo (workers/) δεν σερβίρονται δημόσια.
export const onRequest = () => new Response("Not found", { status: 404 });
