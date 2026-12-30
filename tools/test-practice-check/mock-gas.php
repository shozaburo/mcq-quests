<?php
/* テスト用の偽GAS。本番へは送らない。 */
$log = getenv('MCQ_MOCK_GAS_LOG');
if (!$log) $log = sys_get_temp_dir().'/mcq-mock-gas.log';
$raw = file_get_contents('php://input');
$fields = $_POST;
if ($raw !== '' && isset($raw[0]) && $raw[0] === '{') {
  $json = json_decode($raw, true);
  if (is_array($json)) $fields = array_merge($fields, $json);
}
$action = isset($fields['action']) ? $fields['action'] : (isset($_GET['action']) ? $_GET['action'] : '');
file_put_contents($log, json_encode(array(
  'action' => $action,
  'goalId' => isset($fields['goalId']) ? $fields['goalId'] : '',
  'qid' => isset($fields['qid']) ? $fields['qid'] : '',
  'pct' => isset($fields['pct']) ? $fields['pct'] : '',
  'step' => isset($fields['step']) ? $fields['step'] : '',
  'note' => isset($fields['note']) ? $fields['note'] : '',
  'evidenceUrl' => isset($fields['evidenceUrl']) ? $fields['evidenceUrl'] : '',
  'hasImage' => isset($fields['imageBase64']) ? 1 : 0
), JSON_UNESCAPED_UNICODE)."\n", FILE_APPEND);

header('Content-Type: application/json; charset=utf-8');
$token = isset($fields['token']) ? $fields['token'] : (isset($_GET['token']) ? $_GET['token'] : '');
if ($action === 'me') {
  if ($token === 'token-a') {
    echo json_encode(array('ok'=>true, 'member'=>array('memberId'=>'M001', 'nick'=>'テスト太郎')));
    exit;
  }
  if ($token === 'token-b') {
    echo json_encode(array('ok'=>true, 'member'=>array('memberId'=>'M002', 'nick'=>'テスト花子')));
    exit;
  }
  echo json_encode(array('ok'=>false, 'error'=>'bad token'));
  exit;
}
if ($action === 'report') {
  echo json_encode(array('ok'=>true, 'promoted'=>false, 'expGained'=>0));
  exit;
}
if ($action === 'saveEvidence') {
  echo json_encode(array('ok'=>false, 'error'=>'saveEvidence must not be called'));
  exit;
}
echo json_encode(array('ok'=>false, 'error'=>'unknown'));
