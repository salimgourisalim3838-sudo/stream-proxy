const CHANNELS = {
  "19780214": "http://foryou1.ddns.net/live/N48488484884095/747477474774095/420.m3u8",
};
const CHANNELS = {
  "19780215": "http://foryou1.ddns.net/live/N48488484884095/747477474774095/421.m3u8",
};
const CHANNELS = {
  "19780216": "http://foryou1.ddns.net/live/N48488484884095/747477474774095/423.m3u8",
};
const CHANNELS = {
  "19780217": "http://foryou1.ddns.net/live/N48488484884095/747477474774095/440.m3u8",
};
const CHANNELS = {
  "19780218": "http://foryou1.ddns.net/live/N48488484884095/747477474774095/65390.m3u8",
};
 const CHANNELS = {
  "19780219": "http://foryou1.ddns.net/live/N48488484884095/747477474774095/65391.m3u8",
};
const CHANNELS = {
  "19780220": "http://foryou1.ddns.net/live/N48488484884095/747477474774095/65392.m3u8",
};
const CHANNELS = {
  "19780221": "http://foryou1.ddns.net/live/N48488484884095/747477474774095/65393.m3u8",
};
const CHANNELS = {
  "19780222": "http://foryou1.ddns.net/live/N48488484884095/747477474774095/65394.m3u8",
};
const CHANNELS = {
  "19780223": "http://dana8kone.com:8080/lionelxsumbu/hd20786/275074",
};
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const { ch, seg } = req.query;
  let target = "";

  if (ch && CHANNELS[ch]) {
    target = CHANNELS[ch];
  } else if (seg) {
    try {
      target = Buffer.from(seg, "base64").toString("utf-8");
    } catch {
      return res.status(400).send("Invalid segment");
    }
  } else {
    return res.status(404).send("Channel not found");
  }

  try {
    const response = await fetch(target, {
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/109.0.0.0 Safari/537.36",
      },
    });

    const finalUrl = new URL(response.url);
    const contentType = response.headers.get("content-type") || "";

    if (finalUrl.pathname.endsWith(".m3u8") || contentType.includes("mpegurl")) {
      const text = await response.text();
      const protocol = req.headers["x-forwarded-proto"] || "https";
      const proxyOrigin = `${protocol}://${req.headers.host}/api`;

      const rewritten = text
        .split("\n")
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith("#")) return line;
          const fullSegUrl = new URL(trimmed, finalUrl.origin).href;
          const encodedSeg = Buffer.from(fullSegUrl).toString("base64");
          return `${proxyOrigin}?seg=${encodeURIComponent(encodedSeg)}`;
        })
        .join("\n");

      res.setHeader("Content-Type", "application/vnd.apple.mpegurl");
      res.setHeader("Cache-Control", "no-cache");
      return res.status(200).send(rewritten);
    }

    const arrayBuffer = await response.arrayBuffer();
    res.setHeader("Content-Type", "video/mp2t");
    return res.status(200).send(Buffer.from(arrayBuffer));
  } catch (err) {
    return res.status(502).send("Proxy Error: " + err.message);
  }
}
