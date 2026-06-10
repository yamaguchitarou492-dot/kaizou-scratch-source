// Serve the project viewer page for /projects/<id> WITHOUT a redirect, so the
// URL (and therefore the id) is preserved. _redirects rewriting to /project.html
// triggered Cloudflare's clean-URL canonicalisation (/project.html -> /project),
// which dropped the id. Fetching the static page from within the function keeps
// the address bar on /projects/<id>, which project.html reads via the path.
export async function onRequestGet({request}) {
    const res = await fetch(new URL('/project', request.url).toString());
    return new Response(res.body, {
        status: 200,
        headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache'}
    });
}
