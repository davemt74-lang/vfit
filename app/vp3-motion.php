<?php
// VP3 Fitness R9 • same-origin, latest-packet-only relay.
// A coach or administrator hosts a room. The invited device receives only the short-lived guest credential.
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store, no-cache, must-revalidate');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('Cross-Origin-Resource-Policy: same-origin');
function reply(array $v,int $code=200): void{
    http_response_code($code);
    echo json_encode($v,JSON_UNESCAPED_SLASHES);
    exit;
}
function failRequest(int $code): void{reply(['error'=>$code],$code);}
function token(int $n=24): string{return bin2hex(random_bytes($n));}
function valid($v,int $n=48): bool{return is_string($v)&&strlen($v)===$n&&preg_match('/^[a-f0-9]+$/D',$v)===1;}
function digest(string $v): string{return hash('sha256',$v);}
function same($h,$key): bool{return valid($key)&&is_string($h)&&hash_equals($h,digest($key));}
function readSlot(string $path): array{
    if(!is_file($path)||is_link($path))return [];
    $b=file_get_contents($path,false,null,0,8192);
    return $b?(json_decode($b,true)?:[]):[];
}
set_exception_handler(function($e){failRequest(503);});
if(($_SERVER['REQUEST_METHOD']??'')!=='POST')failRequest(405);
if(($_SERVER['HTTP_X_VP3_FITNESS']??'')!=='9'||strpos(strtolower($_SERVER['CONTENT_TYPE']??''),'application/json')!==0)failRequest(403);
if(isset($_SERVER['HTTP_SEC_FETCH_SITE'])&&$_SERVER['HTTP_SEC_FETCH_SITE']!=='same-origin')failRequest(403);
if(isset($_SERVER['HTTP_ORIGIN'])){
    $origin=strtolower($_SERVER['HTTP_ORIGIN']);
    $host=strtolower($_SERVER['HTTP_HOST']??'');
    if($origin!=='https://'.$host&&!($origin==='http://'.$host&&preg_match('/^(localhost|127\.0\.0\.1)(:\d+)?$/D',$host)))failRequest(403);
}
$raw=file_get_contents('php://input',false,null,0,6001);
if(!$raw||strlen($raw)>6000)failRequest(413);
$in=json_decode($raw,true);
if(!is_array($in))failRequest(400);
$op=$in['op']??'';
if(!in_array($op,['create','read','join','post','leave','close'],true))failRequest(400);
$hostSession=null;
if(in_array($op,['create','read','close'],true)){
    define('FITNESS_API',true);
    require_once __DIR__.'/fitness-auth.php';
    fit_boot();
    $member=fit_user();
    if (!in_array('coach',$member['allowedModes'],true)) failRequest(403);
    $hostSession=hash_hmac('sha256','coach-host:'.$member['id'].':'.session_id(),fit_key());
    session_write_close();
}
umask(0077);
$base=realpath(sys_get_temp_dir());
$doc=realpath($_SERVER['DOCUMENT_ROOT']??__DIR__);
if(!$base||($doc&&strpos($base.'/',rtrim($doc,'/').'/')===0))failRequest(503);
$dir=$base.'/vp3-motion-r9-'.substr(digest(__DIR__.'|'.getmyuid()),0,26);
if(is_link($dir)||(!is_dir($dir)&&!@mkdir($dir,0700)&&!is_dir($dir)))failRequest(503);
if(!is_writable($dir)||(fileperms($dir)&0077)!==0)failRequest(503);
$lock=fopen($dir.'/.lock','c+');
if(!$lock||!flock($lock,LOCK_EX))failRequest(503);
$time=microtime(true);
function expired(array $s,float $time): bool{
    return !$s||($s['until']??0)<$time||($s['hostSeen']??0)<$time-150;
}
if($op==='create'){
    $count=0;
    foreach(glob($dir.'/*.room')?:[] as $p){
        if(expired(readSlot($p),$time))@unlink($p);
        else $count++;
    }
    if($count>=24)failRequest(429);
    $id=token(16);$owner=token();$guest=token();
    $s=['hostSession'=>$hostSession,'owner'=>digest($owner),'guest'=>digest($guest),'until'=>$time+7200,'hostSeen'=>$time,
        'seq'=>0,'joined'=>false,'stamp'=>0,'frame'=>''];
    $out=['id'=>$id,'owner'=>$owner,'guest'=>$guest,'seconds'=>7200];
    $path=$dir.'/'.$id.'.room';
}else{
    $id=$in['id']??null;
    if(!valid($id,32))failRequest(400);
    $path=$dir.'/'.$id.'.room';
    $s=readSlot($path);
    if(expired($s,$time)){if($s)@unlink($path);failRequest(410);}
    $host=$op==='read'||$op==='close';
    if($host&&!hash_equals((string)($s['hostSession']??''),$hostSession))failRequest(403);
    if(!same($s[$host?'owner':'guest'],$in['key']??''))failRequest(403);
    if($op==='close'){@unlink($path);reply(['closed'=>true]);}
    if($host){
        $send=$s['joined']&&$s['stamp']>$time-1.3;
        $out=['seq'=>$s['seq'],'state'=>$send?'active':($s['joined']?'waiting':'open')];
        if($send&&$s['seq']!==($in['after']??-1))$out['frame']=$s['frame'];
        if(!$send)$s['frame']='';
        if($s['hostSeen']>$time-8&&$send)reply($out);
        $s['hostSeen']=$time;
    }else{
        $client=$in['client']??'';
        if(!valid($client))failRequest(400);
        if(isset($s['client'])&&!same($s['client'],$client))failRequest(409);
        if($op==='join'){
            $s['client']=digest($client);$s['joined']=true;$s['frame']='';$s['stamp']=0;
        }elseif(!isset($s['client'])||!$s['joined'])failRequest(403);
        elseif($op==='leave'){
            $s['frame']='';$s['stamp']=0;$s['joined']=false;
        }else{
            $payload=$in['frame']??'';
            if(!is_string($payload)||strlen($payload)<40||strlen($payload)>4800||!preg_match('~^[a-zA-Z0-9+/]+=*$~D',$payload))failRequest(400);
            if($s['stamp']>$time-.06)failRequest(429);
            $s['frame']=$payload;$s['stamp']=$time;$s['seq']++;
        }
        $out=['ok'=>true];
    }
}
if(file_put_contents($path,json_encode($s),LOCK_EX)===false)failRequest(503);
reply($out);
