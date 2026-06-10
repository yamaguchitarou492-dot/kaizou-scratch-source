import {json} from '../../_lib/util.js';
import {readSession} from '../../_lib/session.js';

export async function onRequestGet({request, env}) {
    const s = await readSession(request, env);
    if (s && s.username) return json({loggedIn: true, username: s.username});
    return json({loggedIn: false});
}
