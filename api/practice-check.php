<?php
require dirname(__FILE__).'/practice_check_lib.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') pc_error('POSTで送信してください。', 405);
if ((int)(isset($_SERVER['CONTENT_LENGTH']) ? $_SERVER['CONTENT_LENGTH'] : 0) > 7 * 1024 * 1024) {
  pc_error('画像は4MB以下にしてください。', 413);
}

$rawBody = file_get_contents('php://input');
$input = json_decode($rawBody, true);
$rawBody = null;
if (!is_array($input)) pc_error('提出内容を読めません。', 400);

$action = isset($input['action']) ? (string)$input['action'] : '';
$token = isset($input['token']) ? trim((string)$input['token']) : '';
if ($token === '' || strlen($token) > 256) pc_error('受講者用リンクからログインしてください。', 401);

$goalId = isset($input['goalId']) ? (string)$input['goalId'] : '';
if (!pc_allowed_goal($goalId)) pc_error('この講座の提出先ではありません。', 400);

if ($action === 'status') {
  $me = pc_quest_request(array('action'=>'me', 'token'=>$token));
  if (!$me || empty($me['ok']) || empty($me['member']['memberId'])) {
    pc_error('会員情報を確認できません。受講者用リンクから入り直してください。', 401);
  }
  $memberId = (string)$me['member']['memberId'];
  $qid = strtoupper((string)(isset($input['qid']) ? $input['qid'] : ''));
  if ($qid !== '') {
    if (!pc_allowed_qid($qid)) pc_error('教材番号が不正です。', 400);
    $record = pc_load_latest($memberId, $goalId, $qid);
    if (!$record) pc_json(array('ok'=>true, 'goalId'=>$goalId, 'qid'=>$qid, 'status'=>'', 'statusLabel'=>'', 'reason'=>'', 'verified'=>false));
    if ((string)$record['memberId'] !== $memberId) pc_error('確認する権限がありません。', 403);
    pc_json(pc_public_status($record));
  }
  $squares = array();
  foreach (array('A','B','C','D','E','F','G','H') as $area) {
    for ($n = 1; $n <= 8; $n++) {
      $id = $area.$n;
      $record = pc_load_latest($memberId, $goalId, $id);
      if ($record && (string)$record['memberId'] === $memberId) {
        $squares[$id] = array(
          'status' => $record['status'],
          'statusLabel' => pc_status_label($record['status']),
          'reason' => $record['reason']
        );
      }
    }
  }
  pc_json(array('ok'=>true, 'goalId'=>$goalId, 'squares'=>$squares));
}

if ($action !== 'check') pc_error('操作を確認してください。', 400);

$qid = strtoupper((string)(isset($input['qid']) ? $input['qid'] : ''));
if (!pc_allowed_qid($qid)) pc_error('教材番号が不正です。', 400);
$criteria = pc_criteria($goalId, $qid);
if (!$criteria) pc_error('このマスの確認基準がありません。', 400);

if (!empty($input['url']) || !empty($input['evidenceUrl'])) {
  pc_error('この講座はスクリーンショットだけで提出してください。', 400);
}

$data = (string)(isset($input['imageBase64']) ? $input['imageBase64'] : '');
if (!preg_match('#^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$#D', $data, $parts)) {
  pc_error('JPEG・PNG・WebP画像を選んでください。', 400);
}
$raw = base64_decode($parts[2], true);
$data = null;
$input['imageBase64'] = null;
if ($raw === false || strlen($raw) < 100 || strlen($raw) > 4 * 1024 * 1024) {
  pc_error('画像は4MB以下にしてください。', 400);
}
$info = @getimagesizefromstring($raw);
if (!$info || $info[0] < 320 || $info[1] < 240) {
  $raw = null;
  pc_error('画面の様子が分かる画像で、もう一度送ってください。', 400);
}
$mime = $parts[1] === 'jpeg' ? 'image/jpeg' : 'image/'.$parts[1];

$me = pc_quest_request(array('action'=>'me', 'token'=>$token));
if (!$me || empty($me['ok']) || empty($me['member']['memberId'])) {
  $raw = null;
  pc_error('会員情報を確認できません。受講者用リンクから入り直してください。', 401);
}
$memberId = (string)$me['member']['memberId'];
pc_rate_limit($memberId);

$ai = pc_call_gemini($raw, $mime, $criteria);
$raw = null;
if (empty($ai['ok'])) {
  pc_json(array(
    'ok' => false,
    'retryLater' => true,
    'error' => 'いまは自動確認ができません。時間をおいて、もう一度送ってください。提出はまだ受け付けていません。',
    'status' => '',
    'verified' => false
  ));
}

$capture = pc_sanitize_capture($input);
if ($capture['screenClock'] === '' && !empty($ai['screenClock'])) {
  $capture['screenClock'] = $ai['screenClock'];
}
$submitted = pc_now_jst();
$captureDt = isset($capture['captureDt']) ? $capture['captureDt'] : null;
$elapsed = pc_elapsed_text($captureDt, $submitted);

$clearMismatch = pc_is_clear_mismatch($ai);
$status = $clearMismatch ? 'lecturer_review' : 'verified';
$reason = $ai['reason'];
if ($clearMismatch) {
  $reason = $reason !== '' ? $reason : '課題の画面とは違うように見えます。講師が文章の記録を見て確認します。';
}

$id = bin2hex(openssl_random_pseudo_bytes(16));
$record = array(
  'id' => $id,
  'memberId' => $memberId,
  'nickname' => (string)(isset($me['member']['nick']) ? $me['member']['nick'] : ''),
  'tokenHash' => hash('sha256', $token),
  'goalId' => $goalId,
  'courseName' => $criteria['courseName'],
  'qid' => $qid,
  'title' => $criteria['title'],
  'goal' => $criteria['goal'],
  'items' => isset($criteria['items']) ? $criteria['items'] : array(),
  'status' => $status,
  'statusLabel' => pc_status_label($status),
  'score' => $ai['score'],
  'verdict' => $ai['verdict'],
  'reason' => $reason,
  'description' => $ai['description'],
  'criteriaMet' => $ai['criteriaMet'],
  'criteriaUnmet' => $ai['criteriaUnmet'],
  'captureTime' => $capture['captureTime'],
  'captureTimeSource' => $capture['captureTimeSource'],
  'captureLabel' => $capture['captureLabel'],
  'screenClock' => $capture['screenClock'],
  'submittedAt' => pc_format_jst($submitted),
  'elapsed' => $elapsed,
  'width' => $info[0],
  'height' => $info[1]
);
if ($status === 'lecturer_review') $record['tokenCipher'] = pc_encrypt_token($token);

if ($status === 'verified') {
  list($pct, $step) = pc_verified_pct_step();
} else {
  $pct = '0';
  $step = 'practice_review';
}

$logged = pc_report_progress($token, $record, $pct, $step);
if (!$logged || empty($logged['ok'])) {
  pc_error('進捗記録へ反映できませんでした。時間をおいて、もう一度送ってください。', 503);
}
pc_save_record($record);

pc_json(array(
  'ok' => true,
  'status' => $status,
  'statusLabel' => pc_status_label($status),
  'reason' => $reason,
  'verified' => $status === 'verified',
  'retryLater' => false
));
