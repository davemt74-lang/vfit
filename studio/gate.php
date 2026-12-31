<?php
declare(strict_types=1);
// Send the studio only to a current, enabled member. The payload below the
// compiler boundary is data. Never include it as executable PHP.
ini_set('display_errors','0');
header('Cache-Control: no-store, private, max-age=0');
header('Pragma: no-cache');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('Referrer-Policy: no-referrer');
header('Cross-Origin-Resource-Policy: same-origin');
if (!in_array($_SERVER['REQUEST_METHOD']??'', ['GET','HEAD'],true)) {
    header('Allow: GET, HEAD');http_response_code(405);exit;
}
if (PHP_VERSION_ID<80100) { http_response_code(503);exit; }
define('FITNESS_API',true);
require_once __DIR__.'/fitness-auth.php';
try {
    fit_boot();
    $member=fit_current();
    session_write_close();
    header("Content-Security-Policy: frame-ancestors 'self'; object-src 'none'; base-uri 'none'; form-action 'self'");
    header('Content-Type: text/html; charset=UTF-8');
    if (!$member) {
        if (($_SERVER['HTTP_SEC_FETCH_DEST']??'')==='iframe') {
            http_response_code(401);
            echo '<!doctype html><meta charset=utf-8><title>Sign in</title><a href="./#login" target="_top">Sign in</a>';
            echo '<script>if(parent!==window&&parent.location.origin===location.origin)parent.dispatchEvent(new parent.Event("fitness-expired"))</script>';
        } else {
            header('Location: ./#login',true,303);
        }
        exit;
    }
    // Resolve exactly one mode consistently with the browser's URLSearchParams.
    // A missing or ambiguous mode must never select the studio's original default.
    $modes=[];
    foreach (explode('&',$_SERVER['QUERY_STRING']??'') as $part) {
        [$name,$value]=array_pad(explode('=',$part,2),2,'');
        if (urldecode($name)==='mode') $modes[]=urldecode($value);
    }
    $mode=($modes===[]&&!isset($_GET['mode']))?'workout':($modes[0]??null);
    $allowed=count($modes)<=1 && $mode===($_GET['mode']??'workout') &&
        in_array($mode,fit_role_modes(fit_role($member)),true);
    $dest=$_SERVER['HTTP_SEC_FETCH_DEST']??'';
    if ($dest==='document') {
        header('Location: ./#'.($allowed?$mode:'home'),true,303);
        exit;
    }
    if (!$allowed || (!$modes && ($_SERVER['REQUEST_METHOD']??'')!=='HEAD')) {
        http_response_code(403);
        echo '<!doctype html><meta charset=utf-8><title>Access unavailable</title><a href="./" target="_top">Return to Fitness</a>';
        exit;
    }
    if ($_SERVER['REQUEST_METHOD']==='HEAD')exit;
    // Release the session lock before streaming. Base64 keeps a copy opened
    // outside PHP from becoming a second runnable standalone studio.
    $source=fopen(__FILE__,'rb');
    if (!$source || fseek($source,__COMPILER_HALT_OFFSET__)!==0 ||
        !stream_filter_append($source,'convert.base64-decode',STREAM_FILTER_READ)) {
        throw new RuntimeException('Studio data unavailable.');
    }
    fpassthru($source);
    fclose($source);
} catch (Throwable $error) {
    if (!headers_sent()) {
        http_response_code(503);
        header('Content-Type: text/plain; charset=UTF-8');
        echo 'Fitness could not verify access. Return to the dashboard and try again.';
    }
}
__halt_compiler();
