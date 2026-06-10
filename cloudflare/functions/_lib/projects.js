// Shared project helpers.

export const serializeMeta = p => ({
    id: p.id,
    title: p.title,
    owner: p.owner,
    shared: !!p.shared,
    hasThumbnail: !!p.has_thumbnail,
    createdAt: p.created_at,
    updatedAt: p.updated_at
});

export const MAX_SB3 = 25 * 1024 * 1024; // 25 MB (KV value limit)

export const getProject = (env, id) =>
    env.DB.prepare('SELECT * FROM projects WHERE id=?').bind(id).first();
