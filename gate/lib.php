<?php
// ============================================================
// mcq-site 入場券（2026-09-30）
// マイページ／192日の旅の入口から来た人の合言葉（token）を GAS の action=me で確かめ、
// 30日有効の入場券（署名つきクッキー）を渡す。クエストの中身・動画・スライドは
// 入場券がある人にだけ出す（serve.php）。2マス体験（ChatGPT編 A1・A2）だけは誰でも。
// 鍵とキャッシュは公開領域の外（~/mcq_gate/）に置く。
// ============================================================
declare(strict_types=1);

define('GATE_API', (string) getenv('MCQ_GATE_API'));
const GATE_COOKIE = 'mcq_pass';
const GATE_DAYS   = 30;
const GATE_BASE   = '/mcq-site/';
// 192日の旅（3,300円）は別の仕組みで合言葉を持つ（tau_token）。status=active でプラン別の入場券
define('GATE_TAU_API', (string) getenv('MCQ_GATE_TAU_API'));
const GATE_FREE_DAYS = 1;   // 無料（お試し）の入場券は1日。有料になったら翌日から全部開く

function gate_home(): string {
    $h = getenv('HOME') ?: dirname(__DIR__, 4);
    return rtrim($h, '/') . '/mcq_gate';
}

function gate_key(): string {
    $dir = gate_home();
    if (!is_dir($dir)) mkdir($dir, 0700, true);
    $f = $dir . '/key';
    if (!is_file($f)) file_put_contents($f, bin2hex(random_bytes(32)), LOCK_EX);
    return trim((string)file_get_contents($f));
}

function gate_sign(string $body): string {
    return hash_hmac('sha256', $body, gate_key());
}

// 入場券の中身: memberId.段.期限(unix).署名   段 = full（全部）／ free（各コースのエリアAだけ）
function gate_days(string $tier): int { return $tier === 'free' ? GATE_FREE_DAYS : GATE_DAYS; }
function gate_make(string $memberId, string $tier): string {
    $body = preg_replace('/[^0-9A-Za-z_-]/', '', $memberId) . '.' . $tier . '.' . (time() + gate_days($tier) * 86400);
    return $body . '.' . gate_sign($body);
}

// 署名を検証し、既発行の tau- の full も tau の範囲で扱う
function gate_tier(): ?string {
    $c = (string)($_COOKIE[GATE_COOKIE] ?? '');
    $p = explode('.', $c);
    if (count($p) !== 4) return null;
    [$mid, $tier, $exp, $sig] = $p;
    if ((int)$exp < time() || !in_array($tier, ['full', 'free', 'tau', 'tau6600'], true)) return null;
    if (!hash_equals(gate_sign($mid . '.' . $tier . '.' . $exp), $sig)) return null;
    if (strpos($mid, 'tau-') === 0) return $tier === 'tau6600' ? 'full' : 'tau';
    return in_array($tier, ['full', 'free'], true) ? $tier : null;
}

function gate_fetch(string $url, ?string $post = null): ?array {
    $ch = curl_init($url);
    $o = [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => 40];
    if ($post !== null) { $o[CURLOPT_POSTFIELDS] = $post; $o[CURLOPT_POSTREDIR] = 0; }
    curl_setopt_array($ch, $o);
    $raw = curl_exec($ch); $st = curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    if ($st !== 200 || !is_string($raw)) return null;
    $r = json_decode($raw, true);
    return is_array($r) ? $r : null;
}

// token を確かめて [memberId, 段] を返す。10分だけ結果を覚える（同じ人が何枚も開くたびに GAS を呼ばない）
//   ① 塾生（MCQ110）… 退会は拒否。会員ステータスが「お試し」（無料・手帳ユーザー・お試し）は free、それ以外は full
//   ② 192日の旅 … status=active でプラン別の段
function gate_check_token(string $token): ?array {
    if (GATE_API === '' || GATE_TAU_API === '') return null;
    if (!preg_match('/\A[A-Za-z0-9_-]{16,200}\z/', $token)) return null;
    $dir = gate_home() . '/cache';
    if (!is_dir($dir)) mkdir($dir, 0700, true);
    $cf = $dir . '/' . hash('sha256', $token) . '.json';
    if (is_file($cf) && filemtime($cf) > time() - 600) {
        $d = json_decode((string)file_get_contents($cf), true);
        if (is_array($d) && isset($d['mid'])) return $d['mid'] !== '' ? [$d['mid'], (string)$d['tier']] : null;
    }
    $mid = ''; $tier = '';
    $r = gate_fetch(GATE_API . '?action=me&token=' . rawurlencode($token));
    if ($r === null) return null;                                   // 通信失敗は覚えない
    if (!empty($r['ok']) && !empty($r['member']['memberId'])) {
        $ms = (string)($r['member']['mstatus'] ?? '');
        if (strpos($ms, '退会') === false) {
            $mid = (string)$r['member']['memberId'];
            $tier = ($ms === 'お試し') ? 'free' : 'full';
        }
    } else {
        $t = gate_fetch(GATE_TAU_API, http_build_query(['action' => 'state', 'token' => $token]));
        if ($t === null) return null;
        if (!empty($t['ok']) && ($t['status'] ?? '') === 'active' && !empty($t['memberId'])) {
            $mid = 'tau-' . (string)$t['memberId'];
            $tier = (string)($t['plan'] ?? '') === '6600' ? 'tau6600' : 'tau';
        }
    }
    file_put_contents($cf, json_encode(['mid' => $mid, 'tier' => $tier]), LOCK_EX);
    return $mid !== '' ? [$mid, $tier] : null;
}

function gate_set_cookie(string $memberId, string $tier): void {
    setcookie(GATE_COOKIE, gate_make($memberId, $tier), [
        'expires' => time() + gate_days($tier) * 86400, 'path' => GATE_BASE,
        'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
}

// 動画は PHP から流すと、前段の nginx が Range（途中から再生）を落とし、iPhone で再生・シークできない。
// そこで入場券を確かめたあと、推測できない名前の隠しフォルダ（stages への実体リンク）へ 302 で回し、
// サーバーにそのまま配らせる。名前は ~/mcq_gate/media_dir に1回だけ作る。漏れたら消せば作り直される。
function gate_media_dir(): string {
    $f = gate_home() . '/media_dir';
    $root = dirname(__DIR__);
    $name = is_file($f) ? trim((string)file_get_contents($f)) : '';
    if (!preg_match('/\A_m[0-9a-f]{32}\z/', $name) || !is_link($root . '/' . $name)) {
        foreach (glob($root . '/_m*') ?: [] as $old) if (is_link($old)) unlink($old);
        $name = '_m' . bin2hex(random_bytes(16));
        symlink('stages', $root . '/' . $name);
        file_put_contents($f, $name, LOCK_EX);
    }
    return $name;
}

// 戻り先は mcq-site の中だけ
function gate_safe_next(string $next): string {
    if ($next === '' || $next[0] !== '/' || strpos($next, '//') === 0 || strpos($next, GATE_BASE) !== 0) return GATE_BASE;
    return $next;
}
