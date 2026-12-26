
  
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // 1. قائمة القنوات المخفية (ضع روابطك النظيفة هنا)
  const channels = {
    "19780214": "https%3A%2F%2Fgeil.to%2Flive%2Fresolve%3Flanguage%3Den%26url%3Dhttps://geil.to/live/play/2155997443",
    "19780215": "https%3A%2F%2Fgeil.to%2Flive%2Fresolve%3Flanguage%3Den%26url%3Dhttps://geil.to/live/play/235859680",
    "19780216": "https%3A%2F%2Fgeil.to%2Flive%2Fresolve%3Flanguage%3Den%26url%3Dhttps://geil.to/live/play/1789195916"
    "19780217": "https%3A%2F%2Fgeil.to%2Flive%2Fresolve%3Flanguage%3Den%26url%3Dhttps://geil.to/live/play/1555669023",
    "19780218": "https%3A%2F%2Fgeil.to%2Flive%2Fresolve%3Flanguage%3Den%26url%3Dhttps://geil.to/live/play/1271051356",
    "19780219": "https%3A%2F%2Fgeil.to%2Flive%2Fresolve%3Flanguage%3Den%26url%3Dhttps://geil.to/live/play/2319769626"
    "197802204": "https%3A%2F%2Fgeil.to%2Flive%2Fresolve%3Flanguage%3Den%26url%3Dhttps://geil.to/live/play/1190060164",
    "19780221": "https%3A%2F%2Fgeil.to%2Flive%2Fresolve%3Flanguage%3Den%26url%3Dhttps://geil.to/live/play/2681139752",
    "19780222": "https%3A%2F%2Fgeil.to%2Flive%2Fresolve%3Flanguage%3Den%26url%3Dhttps://geil.to/live/play/1399124662" 
};

  // يقبل إما ?id=19780214 أو ?url=... (للمقاطع الفرعية .ts)
  let targetUrl = req.query.url;
  if (!targetUrl && req.query.id) {
    targetUrl = channels[req.query.id];
    if (!targetUrl) {
      return res.status(404).send("Error: Channel ID not found.");
    }
  }

  if (!targetUrl) {
    return res.status(400).send("Error: Missing 'id' or 'url' parameter.");
  }

  const fetchStream = async (urlToFetch) => {
    const urlObjReq = new URL(urlToFetch);
    return await fetch(urlToFetch, {
      headers: {
        'User-Agent': 'VAVOO/2.6',
        'Referer': `${urlObjReq.protocol}//${urlObjReq.host}/`,
        'Accept': '*/*'
      },
      redirect: 'follow'
    });
  };

  try {
    let response = await fetchStream(targetUrl);

    if (!response.ok) {
      return res.status(response.status).send(`Error fetching stream: ${response.status}`);
    }

    let buffer = Buffer.from(await response.arrayBuffer());
    let textCheck = buffer.toString('utf8').trim();

    // التحقق من النص: إذا كان JSON ويحتوي على حقل "url"، نستخرجه ونطلبه تلقائياً
    if (textCheck.startsWith('{') && textCheck.includes('"url"')) {
      try {
        const jsonData = JSON.parse(textCheck);
        if (jsonData && jsonData.url) {
          targetUrl = jsonData.url;
          response = await fetchStream(targetUrl);
          if (!response.ok) {
            return res.status(response.status).send(`Error fetching resolved stream: ${response.status}`);
          }
          buffer = Buffer.from(await response.arrayBuffer());
          textCheck = buffer.toString('utf8').trim();
        }
      } catch (e) {
        return res.status(500).send("JSON Parse Error: " + e.message);
      }
    }

    const effectiveUrl = response.url;
    const contentType = response.headers.get('content-type') || '';

    // إذا كان الملف عبارة عن قائمة تشغيل M3U8، نعيد كتابة روابط مقاطع الفيديو .ts
    if (
      textCheck.startsWith('#EXTM3U') ||
      contentType.includes('mpegurl') ||
      effectiveUrl.includes('.m3u8')
    ) {
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');

      const baseUrl = effectiveUrl.substring(0, effectiveUrl.lastIndexOf('/') + 1);
      const urlObj = new URL(effectiveUrl);
      const parsedHost = `${urlObj.protocol}//${urlObj.host}`;

      const protocol = req.headers['x-forwarded-proto'] || 'https';
      const host = req.headers.host;
      const proxyBase = `${protocol}://${host}/api/proxy?url=`;

      const resolveUrl = (rel) => {
        if (/^https?:\/\//i.test(rel)) return rel;
        if (rel.startsWith('//')) return 'https:' + rel;
        if (rel.startsWith('/')) return parsedHost + rel;
        return baseUrl + rel;
      };

      const lines = textCheck.split('\n');
      const output = lines.map((line) => {
        const trimmed = line.trim();
        if (!trimmed || (trimmed.startsWith('#') && !trimmed.includes('URI="'))) {
          return line;
        }
        if (trimmed.startsWith('#') && trimmed.includes('URI="')) {
          return line.replace(/URI="([^"]+)"/i, (_, uri) => {
            return `URI="${proxyBase}${encodeURIComponent(resolveUrl(uri))}"`;
          });
        }
        return `${proxyBase}${encodeURIComponent(resolveUrl(trimmed))}`;
      });

      return res.status(200).send(output.join('\n'));
    } else {
      // تمرير مقاطع الفيديو .ts أو أي بيانات ثنائية أخرى مباشرة
      res.setHeader('Content-Type', contentType || 'video/mp2t');
      return res.status(200).send(buffer);
    }
  } catch (error) {
    return res.status(502).send("Proxy error: " + error.message);
  }
}
