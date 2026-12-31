<?php
/* 実践スクショAI確認の自動テスト。偽AI・偽GASのみ。本番GASは呼ばない。 */
$root = dirname(dirname(__DIR__));
$work = sys_get_temp_dir().'/mcq-practice-test-'.getmypid();
$private = $work.'/private';
$gasLog = $work.'/gas.log';
$aiLog = $work.'/ai.log';
$modeFile = $work.'/ai-mode.txt';
@mkdir($private, 0700, true);
file_put_contents($private.'/gemini.key', "test-key-not-real\n");
file_put_contents($gasLog, '');
file_put_contents($aiLog, '');
file_put_contents($modeFile, "match\n");

$googleHashes = array(
  'api/evidence.php' => 'fbe2904038394736aafa5d9ac35c430796be408dadf308678c28ea7d5b6e65ce',
  'api/evidence_lib.php' => 'a1f98d7ed0287f0d1bf2e444b8e810b36cc80daccab0a03a93bf160ec677516f',
  'api/review/index.php' => '78cf460f93469c43d2d11cf5ae5bf3e8ccda68d4846ae6cb54d1a35278209c38',
  'api/review/.htaccess' => '1545b5e379f69e5327b6c5d982efd5627678b069954c89818a32f96bbf7ab93d'
);

$pass = 0;
$fail = 0;
function ok($cond, $name) {
  global $pass, $fail;
  if ($cond) { echo "OK  $name\n"; $pass++; }
  else { echo "NG  $name\n"; $fail++; }
}

function jpeg_data_url($w, $h, $r, $g, $b) {
  $im = imagecreatetruecolor($w, $h);
  $col = imagecolorallocate($im, $r, $g, $b);
  imagefilledrectangle($im, 0, 0, $w, $h, $col);
  $fg = imagecolorallocate($im, 20, 20, 20);
  imagestring($im, 5, 20, 20, 'practice screenshot', $fg);
  ob_start();
  imagejpeg($im, null, 85);
  $raw = ob_get_clean();
  imagedestroy($im);
  return 'data:image/jpeg;base64,'.base64_encode($raw);
}

function http_json($url, $payload) {
  $ch = curl_init($url);
  curl_setopt($ch, CURLOPT_POST, true);
  curl_setopt($ch, CURLOPT_HTTPHEADER, array('Content-Type: application/json'));
  curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
  curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
  $body = curl_exec($ch);
  $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
  curl_close($ch);
  return array($code, json_decode($body, true), $body);
}

function http_get($url, $cookie, $userpwd) {
  $ch = curl_init($url);
  curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
  curl_setopt($ch, CURLOPT_HEADER, true);
  if ($cookie) curl_setopt($ch, CURLOPT_COOKIE, $cookie);
  if ($userpwd) curl_setopt($ch, CURLOPT_USERPWD, $userpwd);
  $raw = curl_exec($ch);
  $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
  curl_close($ch);
  return array($code, $raw);
}

function record_by_qid($goalId, $qid) {
  global $private;
  foreach (glob($private.'/records/*.json') as $path) {
    $row = json_decode((string)file_get_contents($path), true);
    if (is_array($row) && $row['goalId'] === $goalId && $row['qid'] === $qid) return $row;
  }
  return null;
}

function start_server($cmd, $log) {
  $full = $cmd.' > '.escapeshellarg($log).' 2>&1 & echo $!';
  $pid = trim(shell_exec($full));
  return (int)$pid;
}

function wait_port($url) {
  for ($i = 0; $i < 40; $i++) {
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 1);
    curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($code > 0) return true;
    usleep(150000);
  }
  return false;
}

$gasPort = 18091;
$aiPort = 18092;
$sitePort = 18090;
$env = 'MCQ_PRACTICE_ROOT='.escapeshellarg($private)
  .' MCQ_QUEST_API='.escapeshellarg('http://127.0.0.1:'.$gasPort.'/mock-gas')
  .' MCQ_GEMINI_ENDPOINT='.escapeshellarg('http://127.0.0.1:'.$aiPort.'/mock-gemini')
  .' MCQ_GEMINI_API_KEY=test-key-not-real';

$pids = array();
$pids[] = start_server('php -S 127.0.0.1:'.$gasPort.' '.$root.'/tools/test-practice-check/mock-gas.php', $work.'/gas-server.log');
putenv('MCQ_MOCK_GAS_LOG='.$gasLog);
/* mock servers inherit env from this process */
putenv('MCQ_MOCK_AI_MODE='.$modeFile);
putenv('MCQ_MOCK_AI_LOG='.$aiLog);

/* Restart mocks with env. php -S children need env in the command. */
foreach ($pids as $pid) if ($pid) posix_kill($pid, 9);
$pids = array();
$pids[] = start_server('MCQ_MOCK_GAS_LOG='.escapeshellarg($gasLog).' php -S 127.0.0.1:'.$gasPort.' '.$root.'/tools/test-practice-check/mock-gas.php', $work.'/gas-server.log');
$pids[] = start_server('MCQ_MOCK_AI_MODE='.escapeshellarg($modeFile).' MCQ_MOCK_AI_LOG='.escapeshellarg($aiLog).' php -S 127.0.0.1:'.$aiPort.' '.$root.'/tools/test-practice-check/mock-gemini.php', $work.'/ai-server.log');
$pids[] = start_server($env.' php -S 127.0.0.1:'.$sitePort.' -t '.$root.' '.$root.'/tools/test-practice-check/router.php', $work.'/site-server.log');

$okWait = wait_port('http://127.0.0.1:'.$sitePort.'/api/practice-check.php')
  && wait_port('http://127.0.0.1:'.$gasPort.'/')
  && wait_port('http://127.0.0.1:'.$aiPort.'/');
ok($okWait, 'テスト用サーバーが起動する');

$checkUrl = 'http://127.0.0.1:'.$sitePort.'/api/practice-check.php';
$img = jpeg_data_url(800, 450, 240, 248, 255);

function set_mode($mode) {
  global $modeFile;
  file_put_contents($modeFile, $mode."\n");
}

function gas_actions() {
  global $gasLog;
  $lines = array_filter(explode("\n", (string)file_get_contents($gasLog)));
  $out = array();
  foreach ($lines as $line) {
    $row = json_decode($line, true);
    if (is_array($row)) $out[] = $row;
  }
  return $out;
}

function last_report() {
  $rows = gas_actions();
  for ($i = count($rows) - 1; $i >= 0; $i--) {
    if ($rows[$i]['action'] === 'report') return $rows[$i];
  }
  return null;
}

function scan_images($dir) {
  $found = array();
  if (!is_dir($dir)) return $found;
  $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS));
  foreach ($it as $file) {
    $path = $file->getPathname();
    $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
    if (in_array($ext, array('jpg','jpeg','png','webp','gif'), true)) $found[] = $path;
    $raw = @file_get_contents($path);
    if ($raw !== false && (strpos($raw, "\xFF\xD8\xFF") !== false || strpos($raw, "\x89PNG") !== false)) $found[] = $path;
    if ($raw !== false && strpos($raw, 'data:image/') !== false) $found[] = $path;
  }
  return $found;
}

/* Google編ファイルは未変更 */
foreach ($googleHashes as $rel => $hash) {
  ok(hash_file('sha256', $root.'/'.$rel) === $hash, 'Google編ファイル未変更: '.$rel);
}

/* 一致 → 確認済み */
set_mode('match');
list($code, $res) = http_json($checkUrl, array(
  'action'=>'check', 'token'=>'token-a', 'goalId'=>'agent64', 'qid'=>'A2',
  'imageBase64'=>$img, 'captureTime'=>'2026-12-30 21:00:00', 'captureTimeSource'=>'filename'
));
ok($code === 200 && !empty($res['ok']) && $res['status'] === 'verified', '一致は確認済み');
$rep = last_report();
ok($rep && $rep['pct'] === '0' && $rep['step'] === 'practice_verified' && $rep['evidenceUrl'] === '', '確認済みは pct=0 / practice_verified / evidenceUrl空');
$verifiedRow = record_by_qid('agent64', 'A2');
ok($verifiedRow && empty($verifiedRow['tokenCipher']), '確認済み記録に tokenCipher を残さない');
ok($rep && strpos($rep['note'], '画面の説明:') !== false && strpos($rep['note'], '撮影時刻:') !== false, 'noteに説明と撮影時刻がある');
ok($rep && strpos($rep['note'], 'test@example.com') === false && strpos($rep['note'], '090-1234-5678') === false, 'noteからメールと電話を伏せる');
ok($rep && strpos($rep['note'], 'M001') === false && strpos($rep['note'], 'token-a') === false, 'noteに会員IDとトークンを入れない');

/* 一部一致・不明は通す */
set_mode('partial');
list($code, $res) = http_json($checkUrl, array(
  'action'=>'check', 'token'=>'token-a', 'goalId'=>'agent64', 'qid'=>'A4',
  'imageBase64'=>$img, 'captureTimeSource'=>'paste'
));
ok(!empty($res['ok']) && $res['status'] === 'verified', '一部一致は確認済み');
list($code, $res) = http_json($checkUrl, array(
  'action'=>'check', 'token'=>'token-a', 'goalId'=>'pc64', 'qid'=>'A1',
  'imageBase64'=>$img
));
ok($code === 400, 'PCスキル64のAI確認はいま受け付けない');
$rep = last_report();
ok($rep && strpos($rep['note'], '撮影時刻: 不明') !== false, '貼り付け画像の撮影時刻は不明');

set_mode('uncertain');
list($code, $res) = http_json($checkUrl, array(
  'action'=>'check', 'token'=>'token-a', 'goalId'=>'agent64', 'qid'=>'B1',
  'imageBase64'=>$img, 'captureTime'=>'not-a-time', 'captureTimeSource'=>'exif'
));
ok(!empty($res['ok']) && $res['status'] === 'verified', '不確かな判定も確認済み');

set_mode('mismatch-high');
list($code, $res) = http_json($checkUrl, array(
  'action'=>'check', 'token'=>'token-a', 'goalId'=>'agent64', 'qid'=>'B2',
  'imageBase64'=>$img
));
ok(!empty($res['ok']) && $res['status'] === 'verified', '点数が高い mismatch は迷って通す');

/* はっきり不一致 → 講師確認 */
set_mode('mismatch');
list($code, $res) = http_json($checkUrl, array(
  'action'=>'check', 'token'=>'token-a', 'goalId'=>'agent64', 'qid'=>'C1',
  'imageBase64'=>$img, 'captureTime'=>'2026-12-30 20:00:00', 'captureTimeSource'=>'lastModified'
));
ok(!empty($res['ok']) && $res['status'] === 'lecturer_review', 'はっきり不一致は講師確認待ち');
$rep = last_report();
ok($rep && $rep['step'] === 'practice_review' && $rep['pct'] === '0', '講師確認待ちは practice_review');
$reviewRow = record_by_qid('agent64', 'C1');
ok($reviewRow && !empty($reviewRow['tokenCipher']), '講師確認待ちだけ tokenCipher を持つ');

/* AIエラー・鍵なしは合格にしない */
set_mode('error');
list($code, $res) = http_json($checkUrl, array(
  'action'=>'check', 'token'=>'token-a', 'goalId'=>'agent64', 'qid'=>'C2',
  'imageBase64'=>$img
));
ok(!empty($res['retryLater']) && empty($res['verified']), 'AIエラーはあとで再試行');
list($code, $st) = http_json($checkUrl, array('action'=>'status', 'token'=>'token-a', 'goalId'=>'agent64', 'qid'=>'C2'));
ok(empty($st['status']), 'AIエラーでは合格記録を残さない');

set_mode('bad');
list($code, $res) = http_json($checkUrl, array(
  'action'=>'check', 'token'=>'token-a', 'goalId'=>'agent64', 'qid'=>'C3',
  'imageBase64'=>$img
));
ok(!empty($res['retryLater']), '壊れたAI応答はあとで再試行');

/* URL提出は拒否 */
set_mode('match');
list($code, $res) = http_json($checkUrl, array(
  'action'=>'check', 'token'=>'token-a', 'goalId'=>'agent64', 'qid'=>'C4',
  'url'=>'https://example.com/shot.png'
));
ok($code === 400, 'URLだけの提出は受け付けない');

/* 権限のない status */
list($code, $res) = http_json($checkUrl, array('action'=>'status', 'token'=>'token-b', 'goalId'=>'agent64', 'qid'=>'A2'));
ok(!empty($res['ok']) && empty($res['status']), '他人の確認済みは見えない');
list($code, $res) = http_json($checkUrl, array('action'=>'status', 'goalId'=>'agent64', 'qid'=>'A2'));
ok($code === 401, 'トークンなしの status は拒否');

/* 本人は再読込用に確認済みを取れる */
list($code, $res) = http_json($checkUrl, array('action'=>'status', 'token'=>'token-a', 'goalId'=>'agent64', 'qid'=>'A2'));
ok(!empty($res['verified']) && $res['status'] === 'verified', '本人は確認済みを再取得できる');

/* 講師画面 */
list($code, $raw) = http_get('http://127.0.0.1:'.$sitePort.'/api/review/practice.php', '', '');
ok($code === 401, '認証なしの講師画面は拒否');
list($code, $raw) = http_get('http://127.0.0.1:'.$sitePort.'/api/review/practice.php', '', 'teacher:secret');
ok($code === 200 && strpos($raw, '講師確認待ち') === false, '講師画面が開く');
ok(strpos($raw, 'C1') !== false && strpos($raw, '画面の説明') !== false, '講師画面にマスと説明が出る');
ok(strpos($raw, 'はっきり違う') !== false && strpos($raw, 'mismatch') === false, '講師画面の判定は日本語');
ok(strpos($raw, 'このマスが案内している関連手順') === false, '講師画面に関連手順の編集メモは出ない');
ok(strpos($raw, '撮影時刻') !== false, '講師画面に撮影時刻が出る');
preg_match('/PHPSESSID=([^;]+)/', $raw, $cm);
$cookie = isset($cm[1]) ? 'PHPSESSID='.$cm[1] : '';
preg_match('/name="csrf" value="([^"]+)"/', $raw, $cs);
$csrf = isset($cs[1]) ? $cs[1] : '';
preg_match('/name="id" value="([a-f0-9]{32})"/', $raw, $idm);
$rid = isset($idm[1]) ? $idm[1] : '';
ok($csrf !== '' && $rid !== '', '講師画面にCSRFと記録IDがある');

$ch = curl_init('http://127.0.0.1:'.$sitePort.'/api/review/practice.php');
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query(array('csrf'=>'bad', 'id'=>$rid, 'decision'=>'verified')));
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_COOKIE, $cookie);
curl_setopt($ch, CURLOPT_USERPWD, 'teacher:secret');
$bad = curl_exec($ch);
$badCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);
ok($badCode === 403, 'CSRF不一致は拒否');

$ch = curl_init('http://127.0.0.1:'.$sitePort.'/api/review/practice.php');
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query(array('csrf'=>$csrf, 'id'=>$rid, 'decision'=>'verified')));
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_COOKIE, $cookie);
curl_setopt($ch, CURLOPT_USERPWD, 'teacher:secret');
$approved = curl_exec($ch);
curl_close($ch);
ok(strpos($approved, '確認済みとして記録しました') !== false, '講師が確認済みにできる');
$rep = last_report();
ok($rep && $rep['step'] === 'practice_verified' && $rep['qid'] === 'C1', '講師承認は practice_verified');
$approvedRow = record_by_qid('agent64', 'C1');
ok($approvedRow && empty($approvedRow['tokenCipher']), '講師判定後は tokenCipher を消す');

/* 再提出用にもう一件 mismatch */
set_mode('mismatch');
http_json($checkUrl, array(
  'action'=>'check', 'token'=>'token-a', 'goalId'=>'agent64', 'qid'=>'B3',
  'imageBase64'=>$img
));
list($code, $raw) = http_get('http://127.0.0.1:'.$sitePort.'/api/review/practice.php', $cookie, 'teacher:secret');
preg_match('/name="csrf" value="([^"]+)"/', $raw, $cs);
$csrf = isset($cs[1]) ? $cs[1] : '';
preg_match('/name="id" value="([a-f0-9]{32})"/', $raw, $idm);
$rid = isset($idm[1]) ? $idm[1] : '';
$ch = curl_init('http://127.0.0.1:'.$sitePort.'/api/review/practice.php');
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query(array('csrf'=>$csrf, 'id'=>$rid, 'decision'=>'resubmit', 'reason'=>'課題の画面が写っていません')));
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_COOKIE, $cookie);
curl_setopt($ch, CURLOPT_USERPWD, 'teacher:secret');
$rej = curl_exec($ch);
curl_close($ch);
ok(strpos($rej, '要再提出として記録しました') !== false, '講師が再提出を求められる');
$retryRow = record_by_qid('agent64', 'B3');
ok($retryRow && empty($retryRow['tokenCipher']), '再提出判定後も tokenCipher を消す');
list($code, $st) = http_json($checkUrl, array('action'=>'status', 'token'=>'token-a', 'goalId'=>'agent64', 'qid'=>'B3'));
ok($st && $st['status'] === 'resubmit', '学習者は要再提出を再取得できる');

/* saveEvidence を一度も呼ばない */
$calledSave = false;
foreach (gas_actions() as $row) {
  if ($row['action'] === 'saveEvidence' || !empty($row['hasImage'])) $calledSave = true;
}
ok(!$calledSave, 'saveEvidence は呼ばれない');

/* 画像が残っていない */
$imgs = array_merge(scan_images($private), scan_images($work), scan_images(sys_get_temp_dir().'/mcq-practice-none'));
$siteTmp = glob($root.'/api/*.jpg');
ok(count($imgs) === 0 && !$siteTmp, '画像ファイルも data URL も残っていない');

$aiDump = (string)file_get_contents($aiLog);
ok(strpos($aiDump, 'token-a') === false && strpos($aiDump, 'M001') === false && strpos($aiDump, 'テスト太郎') === false, 'AIへ名前・会員ID・トークンを送らない');
ok(strpos($aiDump, 'inlineData') !== false, 'AIへは画像本体をメモリから渡す');
ok(strpos($aiDump, 'x-goog-api-key') === false && strpos($aiDump, '"hasKeyHeader":1') !== false, '鍵はヘッダーで送りURLに載せない');
ok(strpos($aiDump, 'key=') === false && strpos($aiDump, 'responseMimeType') !== false, 'JSON出力の指定があり鍵はクエリに無い');
$libSrc = (string)file_get_contents($root.'/api/practice_check_lib.php');
ok(strpos($libSrc, 'gemini-3.5-flash-lite') !== false && strpos($libSrc, 'gemini-2.0-flash') === false, '既定モデルは gemini-3.5-flash-lite');

/* 鍵なしは合格にしない */
foreach ($pids as $pid) if ($pid) posix_kill($pid, 9);
$pids = array();
@unlink($private.'/gemini.key');
$pids[] = start_server('MCQ_MOCK_GAS_LOG='.escapeshellarg($gasLog).' php -S 127.0.0.1:'.$gasPort.' '.$root.'/tools/test-practice-check/mock-gas.php', $work.'/gas-server2.log');
$noKeyPort = 18093;
$pids[] = start_server('MCQ_PRACTICE_ROOT='.escapeshellarg($private)
  .' MCQ_QUEST_API='.escapeshellarg('http://127.0.0.1:'.$gasPort.'/mock-gas')
  .' MCQ_GEMINI_ENDPOINT='.escapeshellarg('http://127.0.0.1:'.$aiPort.'/mock-gemini')
  .' php -S 127.0.0.1:'.$noKeyPort.' -t '.$root.' '.$root.'/tools/test-practice-check/router.php', $work.'/site-nokey.log');
ok(wait_port('http://127.0.0.1:'.$noKeyPort.'/api/practice-check.php'), '鍵なし用サーバーが起動する');
list($code, $res) = http_json('http://127.0.0.1:'.$noKeyPort.'/api/practice-check.php', array(
  'action'=>'check', 'token'=>'token-a', 'goalId'=>'agent64', 'qid'=>'D1',
  'imageBase64'=>$img
));
ok(!empty($res['retryLater']) && empty($res['verified']), '鍵がないときはあとで再試行');
list($code, $st) = http_json('http://127.0.0.1:'.$noKeyPort.'/api/practice-check.php', array(
  'action'=>'status', 'token'=>'token-a', 'goalId'=>'agent64', 'qid'=>'D1'
));
ok(empty($st['status']), '鍵なしでは合格記録を残さない');

/* 基準は128マス */
require $root.'/api/practice-criteria.php';
$all = pc_criteria_all();
ok(count($all['agent64']) === 64 && count($all['pc64']) === 64, '基準データは128マス');

foreach ($pids as $pid) if ($pid) posix_kill($pid, 9);

echo "\n$pass passed, $fail failed\n";
echo "work dir: $work\n";
exit($fail ? 1 : 0);
