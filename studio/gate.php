<?php
declare(strict_types=1);
// Render the studio only after verifying membership and the requested role.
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
    define('FITNESS_STUDIO_AUTHORIZED', true);
    require __DIR__.'/studio-view.php';
} catch (Throwable $error) {
    if (!headers_sent()) {
        http_response_code(503);
        header('Content-Type: text/plain; charset=UTF-8');
        echo 'Fitness could not verify access. Return to the dashboard and try again.';
    }
}
