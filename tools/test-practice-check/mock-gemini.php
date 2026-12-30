<?php
/* テスト用の偽Gemini。本番APIは呼ばない。 */
$modeFile = getenv('MCQ_MOCK_AI_MODE');
if (!$modeFile) $modeFile = sys_get_temp_dir().'/mcq-mock-ai-mode.txt';
$mode = is_file($modeFile) ? trim(file_get_contents($modeFile)) : 'match';
$delay = getenv('MCQ_MOCK_AI_DELAY');
if ($delay) usleep(((int)$delay) * 1000);
$raw = file_get_contents('php://input');
$log = getenv('MCQ_MOCK_AI_LOG');
$keyHeader = '';
if (function_exists('getallheaders')) {
  $headers = getallheaders();
  if (is_array($headers)) {
    foreach ($headers as $name => $value) {
      if (strtolower($name) === 'x-goog-api-key') $keyHeader = (string)$value;
    }
  }
}
if ($keyHeader === '' && isset($_SERVER['HTTP_X_GOOG_API_KEY'])) {
  $keyHeader = (string)$_SERVER['HTTP_X_GOOG_API_KEY'];
}
if ($log) {
  file_put_contents($log, json_encode(array(
    'uri' => isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '',
    'hasKeyHeader' => $keyHeader !== '' ? 1 : 0,
    'query' => isset($_SERVER['QUERY_STRING']) ? $_SERVER['QUERY_STRING'] : '',
    'body' => $raw
  ), JSON_UNESCAPED_UNICODE)."\n", FILE_APPEND);
}

header('Content-Type: application/json; charset=utf-8');
if ($keyHeader === '') {
  http_response_code(401);
  echo json_encode(array('error'=>'missing api key header'));
  exit;
}
if ($mode === 'error') {
  http_response_code(500);
  echo json_encode(array('error'=>'mock failure'));
  exit;
}
if ($mode === 'bad') {
  echo json_encode(array('candidates'=>array(array('content'=>array('parts'=>array(array('text'=>'not-json')))))));
  exit;
}

$payload = array(
  'score' => 88,
  'verdict' => 'match',
  'reason' => 'このマスの設定画面が写っています。',
  'description' => '設定アプリの画面です。学習の設定がオフで、考える深さの項目が見えます。連絡先 test@example.com と 090-1234-5678 は説明に含めません。',
  'criteriaMet' => array('学習の設定を確かめた'),
  'criteriaUnmet' => array(),
  'screenClock' => '22:15'
);
if ($mode === 'partial') {
  $payload['score'] = 62;
  $payload['verdict'] = 'partial';
  $payload['reason'] = '一部の設定だけ写っていますが、このマスの画面です。';
}
if ($mode === 'uncertain') {
  $payload['score'] = 51;
  $payload['verdict'] = 'uncertain';
  $payload['reason'] = '少し分かりにくいですが、関係する画面に見えます。';
}
if ($mode === 'mismatch') {
  $payload['score'] = 12;
  $payload['verdict'] = 'mismatch';
  $payload['reason'] = '課題と関係ない真っ白な画面です。';
  $payload['description'] = 'ほぼ真っ白な画像で、課題の操作は見えません。';
  $payload['criteriaMet'] = array();
  $payload['criteriaUnmet'] = array('学習の設定を確かめた');
}
if ($mode === 'mismatch-high') {
  $payload['score'] = 70;
  $payload['verdict'] = 'mismatch';
  $payload['reason'] = '自信はありませんが、違うかもしれません。';
}

$text = json_encode($payload, JSON_UNESCAPED_UNICODE);
echo json_encode(array(
  'candidates' => array(
    array('content' => array('parts' => array(
      array('text' => 'これは思考の途中です。判定には使いません。', 'thought' => true),
      array('text' => $text)
    )))
  )
), JSON_UNESCAPED_UNICODE);
