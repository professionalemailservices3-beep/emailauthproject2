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

    const { domain } = req.query;
    if (!domain) {
        return res.status(400).json({ error: 'Domain is required' });
    }

    try {
        const [txtRecords, cnameRecords, dmarcRecords, mxRecords] = await Promise.all([
            dns.resolveTxt(domain).catch(() => []),
            dns.resolveCname(domain).catch(() => []),
            dns.resolveTxt(`_dmarc.${domain}`).catch(() => []),
            dns.resolveMx(domain).catch(() => [])
        ]);

        return res.status(200).json({
            txt: txtRecords.map(r => r.join(' ')),
            cname: cnameRecords,
            dmarc: dmarcRecords.map(r => r.join(' ')),
            mx: mxRecords,
        });
    } catch (error) {
        return res.status(500).json({ error: 'Failed to query DNS records.' });
    }
}