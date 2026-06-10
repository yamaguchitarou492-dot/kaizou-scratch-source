import {json} from '../../_lib/util.js';
import {clearSessionCookie} from '../../_lib/session.js';

export async function onRequestPost({request}) {
    return json({ok: true}, 200, {'Set-Cookie': clearSessionCookie(request)});
}
