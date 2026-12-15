<?php
// 入口：?token=…&next=/mcq-site/… を受けて、合言葉を確かめ、入場券を渡して戻す
declare(strict_types=1);
require __DIR__ . '/lib.php';
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

$token = (string)($_GET['token'] ?? '');
// .htaccess から内部で回されたとき（ページを ?token= つきで開いた）は、元のURLへそのまま戻す
$uri   = (string)($_SERVER['REQUEST_URI'] ?? '');
$next  = strpos($uri, GATE_BASE . 'gate/') === 0 ? (string)($_GET['next'] ?? '') : $uri;
$next  = gate_safe_next($next);

$who = gate_check_token($token);
if ($who !== null) {
    gate_set_cookie($who[0], $who[1]);
    header('Location: ' . $next, true, 302);
    exit;
}
http_response_code(403);
header('Content-Type: text/html; charset=utf-8');
?><!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>マイページから開いてください｜マンダラチャート®クエスト</title>
<style>body{font-family:system-ui,sans-serif;background:#f6f4fb;color:#222;margin:0;padding:48px 16px;text-align:center}
.b{max-width:460px;margin:0 auto;background:#fff;border-radius:14px;padding:28px 22px;box-shadow:0 2px 10px rgba(0,0,0,.06)}
h1{font-size:19px;margin:0 0 12px}p{font-size:14px;line-height:1.8;margin:0 0 14px}
a.btn{display:inline-block;background:#4b2a8a;color:#fff;text-decoration:none;padding:11px 18px;border-radius:9px;font-weight:700}</style></head>
<body><div class="b">
<h1>マイページから開いてください</h1>
<p>クエストは会員の方向けのページです。<br>マイページ、または毎朝届く「今日のマス」のメールのリンクから開いてください。</p>
<p><a class="btn" href="https://re-gi.jp/my/">マイページを開く</a></p>
<p style="font-size:12px;color:#777">まずは無料で試したい方は <a href="https://re-gi.jp/lp/192days/">2マス体験</a> からどうぞ。</p>
</div></body></html>
