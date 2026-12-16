<?php
// 守るファイル（クエスト本文・ミッション・動画・スライド・図）を、入場券がある人にだけ出す。
// .htaccess が stages/<コース>/(data/quests|data/missions|video|slide|info)/… をここへ回す。
declare(strict_types=1);
require __DIR__ . '/lib.php';

$root = realpath(__DIR__ . '/..');                      // …/mcq-site
$f    = (string)($_GET['f'] ?? '');
$path = realpath($root . '/' . $f);
if ($f === '' || $path === false || strpos($path, $root . '/stages/') !== 0 || !is_file($path)) {
    http_response_code(404); exit;
}
$rel = substr($path, strlen($root) + 1);                // stages/chatgpt64/video/A1.mp4

// 2マス体験（ChatGPT編 Day1・Day2 = A1・A2）は誰でも。A.js はエリアAの本文をまとめて持つので一緒に出す
$public = [
    'stages/chatgpt64/data/quests/A.js', 'stages/chatgpt64/data/missions/A.js',
    'stages/chatgpt64/video/A1.mp4', 'stages/chatgpt64/video/A2.mp4',
    'stages/chatgpt64/slide/A1.pdf', 'stages/chatgpt64/slide/A2.pdf',
    'stages/chatgpt64/info/A1.jpg',  'stages/chatgpt64/info/A2.jpg',
];
$ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));

$tier = gate_tier();
if ($tier === 'tau' && !preg_match(
    '#\Astages/chatgpt64/(?:data/(?:quests|missions)/A\.js|video/A[1-8]\.mp4|slide/A[1-8]\.pdf|info/A[1-8]\.jpg)\z#',
    $rel
)) {
    header('Cache-Control: no-store');
    if ($ext === 'js') {
        header('Content-Type: application/javascript; charset=utf-8');
        echo "location.replace('" . GATE_BASE . "gate/tau-upgrade.html');";
        exit;
    }
    http_response_code(403);
    header('Content-Type: text/html; charset=utf-8');
    if ($_SERVER['REQUEST_METHOD'] !== 'HEAD') readfile(__DIR__ . '/tau-upgrade.html');
    exit;
}
// 無料（お試し）は各コースのエリアAだけ（A.js と A1〜A8 の動画・スライド・図）
if ($tier === 'free' && !in_array($rel, $public, true) && !preg_match('#/(A\.js|A[1-8]\.[a-z0-9]+)$#', $rel)) {
    header('Cache-Control: no-store');
    if ($ext === 'js') {
        http_response_code(200);
        header('Content-Type: application/javascript; charset=utf-8');
        echo "location.replace('" . GATE_BASE . "gate/upgrade.html');";
        exit;
    }
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    echo "このエリアは有料会員向けです";
    exit;
}
if (!in_array($rel, $public, true) && $tier === null) {
    header('Cache-Control: no-store');
    if ($ext === 'js') {
        // ブックマーク等で ?token= なしに来た会員：ブラウザが覚えている合言葉で入口へ回す
        http_response_code(200);
        header('Content-Type: application/javascript; charset=utf-8');
        echo "(function(){try{var t=localStorage.getItem('mcq_member_token')||localStorage.getItem('tau_token');"
           . "var n=location.pathname+location.search;"
           . "location.replace(t?'" . GATE_BASE . "gate/enter.php?token='+encodeURIComponent(t)+'&next='+encodeURIComponent(n)"
           . ":'" . GATE_BASE . "gate/enter.php');}catch(e){location.replace('" . GATE_BASE . "gate/enter.php');}})();";
        exit;
    }
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    echo "マイページから開いてください";
    exit;
}

if ($ext === 'mp4' || $ext === 'mp3') {
    // 動画・音声は隠しフォルダへ回してサーバーに直接配らせる（Range が効く）
    header('Cache-Control: no-store');
    header('Location: ' . GATE_BASE . gate_media_dir() . '/' . substr($rel, strlen('stages/')), true, 302);
    exit;
}

$types = ['js' => 'application/javascript; charset=utf-8', 'mp4' => 'video/mp4', 'pdf' => 'application/pdf',
          'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp',
          'json' => 'application/json; charset=utf-8', 'mp3' => 'audio/mpeg', 'gif' => 'image/gif'];
header('Content-Type: ' . ($types[$ext] ?? 'application/octet-stream'));
header('Cache-Control: private, max-age=3600');
header('X-Content-Type-Options: nosniff');
header('Accept-Ranges: bytes');

$size = filesize($path);
$mt = gmdate('D, d M Y H:i:s', filemtime($path)) . ' GMT';
header('Last-Modified: ' . $mt);
if (($_SERVER['HTTP_IF_MODIFIED_SINCE'] ?? '') === $mt) { http_response_code(304); exit; }

$start = 0; $end = $size - 1;
if (isset($_SERVER['HTTP_RANGE']) && preg_match('/bytes=(\d*)-(\d*)/', $_SERVER['HTTP_RANGE'], $m)) {
    if ($m[1] === '' && $m[2] !== '') { $start = max(0, $size - (int)$m[2]); }
    else { $start = (int)$m[1]; if ($m[2] !== '') $end = min((int)$m[2], $size - 1); }
    if ($start > $end || $start >= $size) { http_response_code(416); header("Content-Range: bytes */$size"); exit; }
    http_response_code(206);
    header("Content-Range: bytes $start-$end/$size");
}
header('Content-Length: ' . ($end - $start + 1));
if ($_SERVER['REQUEST_METHOD'] === 'HEAD') exit;

set_time_limit(0);
while (ob_get_level()) ob_end_clean();
$fp = fopen($path, 'rb');
fseek($fp, $start);
$left = $end - $start + 1;
while ($left > 0 && !feof($fp) && !connection_aborted()) {
    $buf = fread($fp, (int)min(1048576, $left));
    if ($buf === false) break;
    echo $buf; flush();
    $left -= strlen($buf);
}
fclose($fp);
