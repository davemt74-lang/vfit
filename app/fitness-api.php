<?php
declare(strict_types=1);
if (PHP_VERSION_ID<80100) {
    header('Content-Type: application/json');
    header('Cache-Control: no-store');
    echo '{"ok":true,"installer":true}'; exit;
}
define('FITNESS_API',true);
require __DIR__.'/fitness-auth.php';
try {
    fit_boot();
    $action=fit_text($_GET['action']??'');
    $method=$_SERVER['REQUEST_METHOD']??'';
    if ($method==='GET' && $action==='session') fit_session();
    if ($method!=='POST') fit_fail(405,'Use POST for this operation.');
    if (!hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']??'')) {
        fit_fail(403,'Session changed. Refresh Fitness and try again.');
    }
    $contentType=strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]));
    $chunk=$action==='cloud-chunk';
    $max=match(true) {
        $action==='schedule-save' => 358400,
        $chunk => 524288,
        in_array($action,['body-add','food-save','food-stage','ai-food','admin-pwa-save'],true) => 2228224,
        str_starts_with($action,'journal-')||str_starts_with($action,'learning32-') => 2097152,
        default => 98304
    };
    if ((int)($_SERVER['CONTENT_LENGTH']??0)>$max) fit_fail(413,'Request exceeds the size limit.');
    if ($contentType!==($chunk?'application/octet-stream':'application/json')) {
        fit_fail(415,'Unsupported request format.');
    }
    $data=[];
    if (!$chunk) {
        $body=file_get_contents('php://input',false,null,0,$max+1);
        if ($body===false || strlen($body)>$max) fit_fail(413,'Request exceeds the size limit.');
        $data=json_decode($body,true,48);
        if (!is_array($data) || !str_starts_with(ltrim($body),'{')) fit_fail(400,'Expected a JSON object.');
    }
    if (in_array($action,['admin-pwa','admin-pwa-save'],true)) {
        fit_admin();
        require_once __DIR__.'/fitness-pwa.php';
        fitness_pwa($action,$data);
    }
    if (str_starts_with($action,'push-')) {
        fit_user();
        require_once __DIR__.'/fitness-pwa.php';
        require_once __DIR__.'/fitness-push.php';
        fitness_push($action,$data);
    }
    if (str_starts_with($action,'schedule-') || str_starts_with($action,'clients-')) {
        require_once __DIR__.'/fitness-schedule.php';
        if (str_starts_with($action,'clients-')) {
            require_once __DIR__.'/fitness-clients.php';
            fitness_clients($action,$data);
        } else {
            fitness_schedule($action,$data);
        }
    }
    if (str_starts_with($action,'shop-')) {
        require_once __DIR__.'/fitness-shop.php';
        fitness_shop($action,$data);
    }
    if (str_starts_with($action,'phone-')) {
        // Phone guests can respond to an invitation, but cannot host.
        if (in_array($action,['phone-new','phone-accept','phone-receive','phone-close','phone-poll'],true)) fit_user();
        require __DIR__.'/fitness-phone.php';
        fitness_phone($action,$data);
    }
    foreach (['ai','body','food','cloud','journal','admin','reports','partners30','learning32'] as $prefix) {
        if (!str_starts_with($action,$prefix.'-')) continue;
        if ($prefix==='admin') fit_admin(); else fit_user();
        session_write_close();
        require __DIR__.'/fitness-'.$prefix.'.php';
        ('fitness_'.$prefix)($action,$data);
        fit_fail(404,'Unknown operation.');
    }
    if ($action==='vp3-start' || $action==='vp3-config') {
        require __DIR__.'/fitness-vp3.php';
        fit_vp3_action($action,$data);
    }
    fit_account_action($action,$data);
} catch (Throwable $e) {
    if (headers_sent()) exit;
    fit_fail(500,'Fitness could not complete the request. Check private storage and server configuration.');
}
