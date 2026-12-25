// api/save-data.js
export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Método no permitido' });
    }

    const { content } = req.body;
    if (!content) {
        return res.status(400).json({ error: 'Falta el contenido de data.js' });
    }

    const token = process.env.GITHUB_TOKEN;
    const repo = process.env.GITHUB_REPO || 'KineHFRZ/Dashboard-Lista';
    const path = 'data.js';

    if (!token) {
        return res.status(500).json({ error: 'GITHUB_TOKEN no configurado' });
    }

    try {
        // 1. Obtener el SHA actual de data.js (necesario para actualizar)
        const getRes = await fetch(
            `https://api.github.com/repos/${repo}/contents/${path}`,
            {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/vnd.github+json'
                }
            }
        );

        let sha = null;
        if (getRes.ok) {
            const fileInfo = await getRes.json();
            sha = fileInfo.sha;
        }

        // 2. Codificar el contenido en base64
        const encoded = Buffer.from(content, 'utf-8').toString('base64');

        // 3. PUT a GitHub Contents API
        const putBody = {
            message: `data.js actualizado desde admin (${new Date().toISOString()})`,
            content: encoded
        };
        if (sha) putBody.sha = sha;

        const putRes = await fetch(
            `https://api.github.com/repos/${repo}/contents/${path}`,
            {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/vnd.github+json',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(putBody)
            }
        );

        if (!putRes.ok) {
            const err = await putRes.text();
            return res.status(500).json({ error: 'GitHub API error', detail: err });
        }

        // 4. (Opcional) Disparar Deploy Hook de Vercel
        const hookUrl = process.env.VERCEL_DEPLOY_HOOK;
        if (hookUrl) {
            await fetch(hookUrl, { method: 'POST' }).catch(() => {});
        }

        return res.status(200).json({ ok: true, sha });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
}
