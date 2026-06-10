// Same idea as the project page, but for the clean embed view /projects/<id>/embed.
export async function onRequestGet({request}) {
    const res = await fetch(new URL('/embed', request.url).toString());
    return new Response(res.body, {
        status: 200,
        headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache'}
    });
}
