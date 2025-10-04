const dns = require('dns').promises;

export default async function handler(req, res) {
    // Enable CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    const { domain, selector } = req.query;
    if (!domain || !selector) {
        return res.status(400).json({ error: 'Domain and selector are required' });
    }

    try {
        const dkimRecord = await dns.resolveTxt(`${selector}._domainkey.${domain}`);
        return res.status(200).json({ record: dkimRecord.map(r => r.join(' ')) });
    } catch (error) {
        // If lookup fails, it's a 404, not a server error
        return res.status(404).json({ error: 'DKIM record not found for that selector.' });
    }
}