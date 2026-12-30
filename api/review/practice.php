<?php
require dirname(__DIR__).'/practice_check_lib.php';
pc_require_review_user();
session_start();
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
function h($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
if (empty($_SESSION['pc_csrf'])) $_SESSION['pc_csrf'] = bin2hex(openssl_random_pseudo_bytes(16));

$notice = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  $csrf = isset($_POST['csrf']) ? (string)$_POST['csrf'] : '';
  if (!hash_equals($_SESSION['pc_csrf'], $csrf)) pc_error('確認画面を開き直してください。', 403);
  $id = isset($_POST['id']) ? (string)$_POST['id'] : '';
  $decision = isset($_POST['decision']) ? (string)$_POST['decision'] : '';
  $record = pc_load_record($id);
  if ($record['status'] !== 'lecturer_review' && $record['status'] !== 'resubmit') {
    pc_error('この提出は確認済みです。', 409);
  }
  $token = pc_decrypt_token(isset($record['tokenCipher']) ? $record['tokenCipher'] : '');
  if (!$token) pc_error('会員情報を読み取れません。', 503);
  if ($decision === 'verified') {
    $record['status'] = 'verified';
    $record['statusLabel'] = '確認済み';
    $record['reason'] = '講師が画面の説明を確認しました。';
    list($pct, $step) = pc_verified_pct_step();
    $logged = pc_report_progress($token, $record, $pct, $step);
    if (!$logged || empty($logged['ok'])) pc_error('達成記録を更新できませんでした。再試行してください。', 503);
    $notice = '確認済みとして記録しました。経験値は、設定を変えるまで加算しません。';
    if ($pct === '125') $notice = '確認済みとして125%を反映しました。';
  } elseif ($decision === 'resubmit') {
    $reason = trim((string)(isset($_POST['reason']) ? $_POST['reason'] : ''));
    if ($reason === '') pc_error('再提出の理由を入力してください。', 400);
    $record['status'] = 'resubmit';
    $record['statusLabel'] = '要再提出';
    $record['reason'] = pc_clip($reason, 300);
    $logged = pc_report_progress($token, $record, '0', 'practice_retry');
    if (!$logged || empty($logged['ok'])) pc_error('再提出の記録を更新できませんでした。再試行してください。', 503);
    $notice = '要再提出として記録しました。';
  } else {
    pc_error('判定を選んでください。', 400);
  }
  $record['reviewedAt'] = pc_format_jst(pc_now_jst());
  $record['reviewer'] = pc_review_user();
  unset($record['tokenCipher']);
  pc_save_record($record);
}

$rows = pc_list_review_records();
?><!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>実践スクショの文章確認</title>
<style>
body{font:16px/1.65 system-ui,sans-serif;background:#f4f7fb;color:#172033;margin:0}
main{max-width:980px;margin:auto;padding:20px}
h1{font-size:1.5rem}
.card{background:#fff;border:1px solid #dce3ed;border-radius:12px;padding:18px;margin:16px 0}
button{padding:9px 16px;margin:4px;border:0;border-radius:8px;background:#1769aa;color:#fff;font-size:1rem;cursor:pointer}
.reject{background:#a43939}
input[type=text]{width:min(100%,500px);padding:9px}
small,dt{color:#59677a}
dl{margin:8px 0}
dd{margin:0 0 8px}
pre{white-space:pre-wrap;background:#f7f9fc;border:1px solid #e3eaf3;border-radius:8px;padding:10px}
</style></head><body><main>
<h1>エージェント編64・PCスキル64　実践確認</h1>
<p>画像は残していません。AIが書いた画面の説明と判定を見て、確認済みにするか、再提出をお願いするかを選んでください。迷った提出は自動で確認済みになるため、ここには「課題と関係ない画面」など、はっきり違うものだけが並びます。</p>
<p><a href="index.php">Google編の証跡確認へ</a></p>
<?php if ($notice !== '') echo '<p class="card">'.h($notice).'</p>'; ?>
<?php if (!count($rows)) echo '<p class="card">いま確認待ちの提出はありません。</p>'; ?>
<?php foreach ($rows as $r): ?>
<section class="card">
<strong><?php echo h($r['courseName']); ?> ／ <?php echo h($r['qid']); ?> <?php echo h($r['title']); ?></strong>
<br><small><?php echo h($r['submittedAt']); ?> ｜ <?php echo h($r['nickname']); ?> ｜ 点数 <?php echo h($r['score']); ?> ｜ <?php echo h(pc_verdict_label(isset($r['verdict']) ? $r['verdict'] : '')); ?></small>
<dl>
<dt>このマスで実践すること</dt><dd><?php echo h($r['goal']); ?></dd>
<dt>確認項目</dt><dd><?php echo h(is_array($r['items']) ? implode(' / ', $r['items']) : ''); ?></dd>
<dt>満たした確認</dt><dd><?php echo h(pc_join_list($r['criteriaMet'])); ?></dd>
<dt>満たさなかった確認</dt><dd><?php echo h(pc_join_list($r['criteriaUnmet'])); ?></dd>
<dt>AIの理由</dt><dd><?php echo h($r['reason']); ?></dd>
<dt>撮影時刻</dt><dd><?php echo h($r['captureLabel']); ?><?php if (!empty($r['screenClock'])) echo ' ／ 画面上の時計: '.h($r['screenClock']); ?></dd>
<dt>撮影から提出まで</dt><dd><?php echo h($r['elapsed']); ?></dd>
</dl>
<p><b>画面の説明</b></p>
<pre><?php echo h($r['description']); ?></pre>
<form method="post">
<input type="hidden" name="csrf" value="<?php echo h($_SESSION['pc_csrf']); ?>">
<input type="hidden" name="id" value="<?php echo h($r['id']); ?>">
<button name="decision" value="verified" onclick="return confirm('画面の説明を確認し、確認済みにしますか？')">確認済みにする</button>
<br><input type="text" name="reason" maxlength="300" placeholder="再提出の理由（例：課題の画面が写っていない）">
<button class="reject" name="decision" value="resubmit">要再提出</button>
</form>
</section>
<?php endforeach; ?>
</main></body></html>
