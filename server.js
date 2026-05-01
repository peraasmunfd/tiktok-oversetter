const express = require("express");
const multer = require("multer");
const { exec, spawnSync } = require("child_process");

const app = express();
const upload = multer({ dest: "uploads/" });

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, m => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[m]));
}

function cleanText(text) {
  return text
    .replace(/\[\d{2}:\d{2}:\d{2}\.\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}\.\d{3}\]/g, "")
    .replace(/whisper_[^\n]+/g, "")
    .replace(/ggml_[^\n]+/g, "")
    .replace(/main:[^\n]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function page(content) {
  return `
<!DOCTYPE html>
<html lang="no">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TikTok Oversetter</title>
<style>
body{font-family:Arial;background:#111827;color:white;padding:30px}
.box{max-width:850px;margin:auto;background:#020617;padding:30px;border-radius:24px}
button{background:#22c55e;color:white;padding:12px 18px;border:0;border-radius:10px;margin:6px;font-size:16px}
input{background:white;color:black;padding:12px;border-radius:10px}
.result{background:#111827;padding:22px;border-radius:16px;font-size:19px;line-height:1.6;white-space:pre-wrap}
a{color:#93c5fd}
</style>
</head>
<body><div class="box">${content}</div></body>
</html>`;
}

app.get("/", (req, res) => {
  res.send(page(`
    <h1>🎬 TikTok Oversetter 🇳🇴</h1>
    <p>Last opp en engelsk video. Appen lager norsk tekst automatisk.</p>
    <form action="/upload" method="POST" enctype="multipart/form-data">
      <input type="file" name="video" accept="video/*" required><br><br>
      <button type="submit">Oversett video</button>
    </form>
  `));
});

app.post("/upload", upload.single("video"), (req, res) => {
  const videoPath = req.file.path;
  const audioPath = req.file.path + ".wav";

  const command = `/opt/homebrew/bin/ffmpeg -y -i "${videoPath}" -ar 16000 -ac 1 -c:a pcm_s16le "${audioPath}" && /opt/homebrew/bin/whisper-cli -m models/ggml-base.bin -f "${audioPath}"`;

  exec(command, { maxBuffer: 1024 * 1024 * 30 }, (error, stdout, stderr) => {
    if (error) {
      console.error(stderr);
      return res.send(page(`<h1>Noe gikk galt ❌</h1><p>Sjekk Terminal.</p><a href="/">Tilbake</a>`));
    }

    const englishText = cleanText(stdout);

    const translated = spawnSync("/opt/homebrew/bin/python3.11", ["translate.py"], {
      input: englishText,
      encoding: "utf8",
      maxBuffer: 1024 * 1024 * 30
    });

    const norwegianText = cleanText(translated.stdout || englishText);
    const safeText = escapeHtml(norwegianText);

    res.send(page(`
      <h1>Ferdig oversatt ✅</h1>
      <h2>Norsk tekst:</h2>
      <button onclick="navigator.clipboard.writeText(document.getElementById('result').innerText); alert('Kopiert ✅')">Kopier tekst</button>
      <button onclick="downloadText()">Last ned tekst</button>
      <div id="result" class="result">${safeText}</div>
      <br><br>
      <a href="/">Oversett ny video</a>
      <script>
      function downloadText(){
        const text=document.getElementById('result').innerText;
        const blob=new Blob([text],{type:'text/plain'});
        const a=document.createElement('a');
        a.href=URL.createObjectURL(blob);
        a.download='norsk-oversettelse.txt';
        a.click();
      }
      </script>
    `));
  });
});

app.listen(3000, () => {
  console.log("Server kjører på http://localhost:3000");
});
